#!/usr/bin/env bash
# Back up only the active app database. Restore only into a disposable, networkless container.
set -euo pipefail
umask 077
cd /opt/atlasops
exec 9>.deploy.lock
flock -w 60 9
database=$(docker exec transporte-prod-backend-1 node -p 'new URL(process.env.MONGODB_URI).pathname.slice(1)')
[[ "$database" == transporte || "$database" == transporte_prueba ]]
image=$(docker inspect --format '{{.Image}}' transporte-prod-mongo-1)
[[ "$image" =~ ^sha256:[a-f0-9]{64}$ ]]
install -d -m 700 /opt/atlasops/backups
work=$(mktemp -d "/opt/atlasops/backups/${database}-$(date -u +%Y%m%dT%H%M%SZ).XXXXXXXX")
chmod 700 "$work"
verify_container="atlasops-restore-verify-${work##*.}"
config="/tmp/atlasops-backup-${work##*.}.json"
cleanup() {
    docker rm -f -v "$verify_container" >/dev/null 2>&1 || true
    docker exec transporte-prod-mongo-1 rm -f -- "$config" >/dev/null 2>&1 || true
}
trap cleanup EXIT

cat > "$work/manifest.js" <<'JS'
const databaseName = process.env.BACKUP_DATABASE;
if (!['transporte', 'transporte_prueba'].includes(databaseName)) throw new Error('Invalid database');
let connection;
if (process.env.BACKUP_SOURCE === 'true') {
  const e = process.env;
  connection = new Mongo('mongodb://' + encodeURIComponent(e.MONGO_INITDB_ROOT_USERNAME) + ':' + encodeURIComponent(e.MONGO_INITDB_ROOT_PASSWORD) + '@127.0.0.1:27017/admin?directConnection=true');
} else connection = new Mongo('mongodb://127.0.0.1:27017/?directConnection=true');
const database = connection.getDB(databaseName);
const hashes = database.runCommand({dbHash: 1});
if (!hashes.ok) throw new Error('Database hash failed');
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
const collections = database.getCollectionInfos().sort((a,b) => a.name.localeCompare(b.name)).map(info => {
  const collection = database.getCollection(info.name);
  const indexes = info.type === 'view' ? [] : collection.getIndexes().map(index => {
    const { ns, ...fields } = index;
    return { ...fields, key: Object.entries(fields.key) };
  }).sort((a,b) => a.name.localeCompare(b.name));
  return { name: info.name, type: info.type, options: info.options, count: info.type === 'view' ? null : collection.countDocuments({}), hash: hashes.collections[info.name] || null, indexes };
});
print(JSON.stringify(canonical({ database: databaseName, collections })));
JS
docker exec -i -e BACKUP_CONFIG="$config" transporte-prod-mongo-1 mongosh --nodb --quiet > /dev/null <<'JS'
const fs = require('fs');
const e = process.env;
if (!e.MONGO_INITDB_ROOT_USERNAME || !e.MONGO_INITDB_ROOT_PASSWORD) throw new Error('Missing backup credentials');
fs.writeFileSync(e.BACKUP_CONFIG, JSON.stringify({uri:'mongodb://' + encodeURIComponent(e.MONGO_INITDB_ROOT_USERNAME) + ':' + encodeURIComponent(e.MONGO_INITDB_ROOT_PASSWORD) + '@127.0.0.1:27017/?authSource=admin&directConnection=true'}), {mode:0o600});
JS
source_manifest() {
    docker exec -i -e BACKUP_DATABASE="$database" -e BACKUP_SOURCE=true transporte-prod-mongo-1 mongosh --nodb --quiet --file /dev/stdin < "$work/manifest.js"
}
echo 'Creando respaldo privado de la base activa...'
source_manifest > "$work/source-before.json"
docker exec transporte-prod-mongo-1 mongodump --config "$config" --db "$database" --archive --gzip --quiet > "$work/database.archive.gz"
source_manifest > "$work/source-after.json"
cmp --silent "$work/source-before.json" "$work/source-after.json" || { echo 'La base cambió durante el respaldo; no se certifica esta copia. Repetir en una ventana estable.' >&2; exit 1; }
test -s "$work/database.archive.gz"
gzip -t "$work/database.archive.gz"
sha256sum "$work/database.archive.gz" > "$work/SHA256SUMS"

echo 'Restaurando en un MongoDB temporal sin red ni puertos publicados...'
docker run -d --rm --network none --name "$verify_container" "$image" --bind_ip 127.0.0.1 > /dev/null
ready=false
for attempt in $(seq 1 40); do
    if docker exec "$verify_container" mongosh --quiet --eval 'quit(db.adminCommand("ping").ok ? 0 : 1)' >/dev/null 2>&1; then ready=true; break; fi
    sleep 1
done
$ready || { echo 'El MongoDB temporal no inició' >&2; exit 1; }
docker exec -i "$verify_container" mongorestore --archive --gzip --nsInclude="$database.*" --maintainInsertionOrder --stopOnError --quiet < "$work/database.archive.gz"
docker exec -i -e BACKUP_DATABASE="$database" "$verify_container" mongosh --nodb --quiet --file /dev/stdin < "$work/manifest.js" > "$work/restored.json"
cmp --silent "$work/source-before.json" "$work/restored.json" || { echo 'La restauración no coincide con el origen. No publicar.' >&2; exit 1; }
printf 'VERIFIED\n' > "$work/RESTORE_VERIFIED"
chmod 600 "$work"/*
docker exec -i transporte-prod-backend-1 node -e 'let s="";process.stdin.on("data",x=>s+=x).on("end",()=>{const m=JSON.parse(s);console.log(JSON.stringify({database:m.database,collections:m.collections.length,documents:m.collections.reduce((n,c)=>n+(c.count||0),0),indexes:m.collections.reduce((n,c)=>n+c.indexes.length,0),contentHashesMatch:true,collectionOptionsMatch:true,indexDefinitionsMatch:true}));});' < "$work/restored.json"
echo "BACKUP_DIRECTORY=$work"
echo 'Respaldo y restauración verificados. La base original no fue modificada.'
