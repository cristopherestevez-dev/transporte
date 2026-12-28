#!/usr/bin/env bash
set -euo pipefail

case "${MODE:-}" in
  replica|standalone) ;;
  *) echo 'MODE must be replica or standalone' >&2; exit 1 ;;
esac
: "${DOCKER_CONFIG:?An isolated DOCKER_CONFIG directory is required}"
mkdir -p "$DOCKER_CONFIG"

# Every registry must serve the same pinned Docker Official Image.
digest=sha256:2e7d41a1f44c2298ee549ab9be485f1e09fc80864b39d55b2a738d7bd8651208
images=(
  "mirror.gcr.io/library/mongo:7.0@$digest"
  "docker.io/library/mongo:7.0@$digest"
  "public.ecr.aws/docker/library/mongo:7.0@$digest"
)
image=''
for candidate in "${images[@]}"; do
  echo "Trying MongoDB image: $candidate"
  if timeout 90s docker pull "$candidate"; then
    image=$candidate
    break
  fi
  echo "Registry unavailable; trying the next source" >&2
done
if [ -z "$image" ]; then
  echo 'Could not download the pinned MongoDB image from any registry' >&2
  exit 1
fi

args=()
if [ "$MODE" = replica ]; then args=(--replSet security-rs); fi
docker run -d --rm --name security-mongo -p 127.0.0.1:27019:27017 "$image" "${args[@]}" --bind_ip_all
ready=false
for attempt in $(seq 1 40); do
  if docker exec security-mongo mongosh --quiet --eval 'quit(db.adminCommand("ping").ok ? 0 : 1)'; then
    ready=true
    break
  fi
  sleep 1
done
if [ "$ready" != true ]; then docker logs security-mongo; exit 1; fi
if [ "$MODE" = replica ]; then
  docker exec security-mongo mongosh --quiet --eval 'rs.initiate({_id:"security-rs",members:[{_id:0,host:"127.0.0.1:27017"}]})'
fi
