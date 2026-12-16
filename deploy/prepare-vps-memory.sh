#!/usr/bin/env bash
# Reserve swap for build peaks without stopping containers or changing app data.
set -euo pipefail
[[ $(id -u) -eq 0 ]]
swap_path=/swapfile-atlasops
if swapon --show --noheadings | grep -q .; then
    echo 'Ya existe swap activa; no se modifica.'
    exit 0
fi
test ! -e "$swap_path"
available=$(df -B1 --output=avail / | tail -1 | tr -d ' ')
[[ "$available" -gt 6442450944 ]]
fstype=$(findmnt -n -o FSTYPE /)
[[ "$fstype" == ext4 || "$fstype" == xfs ]]
install -m 600 /dev/null "$swap_path"
fallocate -l 2G "$swap_path"
mkswap "$swap_path"
swapon "$swap_path"
backup=$(mktemp /root/atlasops-fstab.XXXXXXXX)
cp /etc/fstab "$backup"
chmod 600 "$backup"
if ! grep -Eq '^/swapfile-atlasops[[:space:]]' /etc/fstab; then
    printf '\n/swapfile-atlasops none swap sw 0 0\n' >> /etc/fstab
fi
printf 'vm.swappiness=10\n' > /etc/sysctl.d/90-atlasops-memory.conf
sysctl -w vm.swappiness=10
swapon --show
free -m
