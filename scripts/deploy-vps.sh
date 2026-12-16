#!/usr/bin/env bash
set -euo pipefail
umask 077

archive=${1:?Falta el archivo de la versión}
[[ "$archive" =~ ^/tmp/atlasops-deploy\.[A-Za-z0-9]+/app\.tar\.gz$ ]]
release_dir=${archive%/*}
trap 'rm -rf -- "$release_dir"' EXIT

cd /opt/atlasops
exec 9>.deploy.lock
flock -w 60 9

database=$(docker exec transporte-prod-backend-1 node -p 'new URL(process.env.MONGODB_URI).pathname')
case "$database" in
  /transporte) override=compose.production.replica.yml ;;
  /transporte_prueba) override=compose.production.prueba.yml ;;
  *) echo 'Base activa desconocida. Se cancela el despliegue.' >&2; exit 1 ;;
esac

compose=(docker compose --env-file .env.production -f compose.production.yml -f "$override")
"${compose[@]}" config --quiet
"${compose[@]}" config --format json | docker exec -i transporte-prod-backend-1 node -e '
let input = "";
process.stdin.on("data", chunk => input += chunk).on("end", () => {
  try {
    const config = JSON.parse(input);
    const backend = config.services.backend.environment;
    const frontend = config.services.frontend.environment;
    const strong = value => typeof value === "string" && Buffer.byteLength(value) >= 32 && !/change.?me|example|admin123/i.test(value);
    if (!strong(backend.JWT_SECRET) || !strong(frontend.NEXTAUTH_SECRET) || frontend.JWT_SECRET !== backend.JWT_SECRET || !backend.MONGODB_URI) throw new Error();
    console.log("Configuración privada validada sin mostrar sus valores");
  } catch {
    console.error("Configuración insegura: revisá JWT_SECRET, NEXTAUTH_SECRET y MONGODB_URI antes de publicar");
    process.exitCode = 1;
  }
});'
command -v rsync >/dev/null
mkdir "$release_dir/source"
tar -xzf "$archive" --no-same-owner -C "$release_dir/source"
for service in backend frontend; do
  test -f "$release_dir/source/$service/Dockerfile"
done
for service in backend frontend; do
  rsync -a --delete --exclude=".env*" --exclude=node_modules --exclude=.next "$release_dir/source/$service/" "/opt/atlasops/$service/"
done
for service in backend frontend; do
  "${compose[@]}" build "$service"
done
"${compose[@]}" up -d --no-deps --wait --wait-timeout 180 backend frontend
"${compose[@]}" ps backend frontend
curl --fail --silent --show-error --location --max-time 20 -o /dev/null https://atlasops.com.ar/landing

