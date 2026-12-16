#!/usr/bin/env bash
# Run only after explicit production authorization. Does not deploy or reboot.
set -euo pipefail
[[ $(id -u) -eq 0 ]]
command -v sshd >/dev/null
command -v ufw >/dev/null
command -v systemctl >/dev/null
sshd -t
test -s /root/.ssh/authorized_keys
test -d /opt/atlasops
[[ $(sshd -T | awk '$1 == "port" {print $2}') == 22 ]]
LC_ALL=C ufw status | grep -qx 'Status: inactive'

backup_dir=$(mktemp -d /root/atlasops-ssh-security.XXXXXXXX)
chmod 700 "$backup_dir"
target=/etc/ssh/sshd_config.d/00-atlasops-security.conf
if test -f "$target"; then cp -p "$target" "$backup_dir/original.conf"; fi
firewall_changed=false
rollback() {
    if test -f "$backup_dir/original.conf"; then
        cp -p "$backup_dir/original.conf" "$target"
    else
        rm -f -- "$target"
    fi
    sshd -t && systemctl reload ssh
    if $firewall_changed; then ufw --force disable; fi
    echo 'Falló la verificación; se restauró SSH y el estado anterior del firewall.' >&2
}
trap rollback ERR
install -d -m 755 /etc/ssh/sshd_config.d
cat > "$target" <<'CONFIG'
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PermitRootLogin prohibit-password
CONFIG
chmod 600 "$target"
sshd -t
client_addr=${SSH_CONNECTION%% *}
context="user=root,host=$client_addr,addr=$client_addr"
effective=$(sshd -T -C "$context")
grep -qx 'passwordauthentication no' <<< "$effective"
grep -qx 'pubkeyauthentication yes' <<< "$effective"
grep -Eq '^permitrootlogin (prohibit-password|without-password)$' <<< "$effective"

ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw default deny incoming
ufw default allow outgoing
systemctl reload ssh
firewall_changed=true
ufw --force enable
curl --fail --silent --show-error --location --max-time 20 -o /dev/null https://atlasops.com.ar/login
trap - ERR
echo "SSH solo con claves; firewall activo para SSH/HTTP/HTTPS. Respaldo de configuración: $backup_dir"
