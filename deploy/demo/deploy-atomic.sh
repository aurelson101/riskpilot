#!/bin/sh
set -eu

cd "$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
compose="docker compose -p riskpilot_demo -f compose.yaml -f compose.prod.yaml -f deploy/demo/compose.demo.yaml -f deploy/demo/compose.vps-1gb.yaml -f deploy/demo/compose.sequential.yaml"
release=${1:-$(git rev-parse --short=12 HEAD)}
backend_candidate="riskpilot-backend:$release"
frontend_candidate="riskpilot-frontend:$release"
reset_candidate="riskpilot-demo-reset:$release"
state=$(mktemp -d)
cleanup() { rm -rf -- "$state"; }
trap cleanup EXIT HUP INT TERM
wait_http() {
  url=$1
  attempt=0
  until curl -fsS --max-time 10 "$url" >/dev/null; do
    attempt=$((attempt + 1))
    [ "$attempt" -ge 15 ] && return 1
    sleep 1
  done
}

for service in backend frontend nginx demo-reset-scheduler; do
  container="riskpilot_demo-${service}-1"
  docker inspect -f '{{.Config.Image}}' "$container" > "$state/$service" 2>/dev/null || :
done

rollback() {
  echo "Échec de livraison : retour aux images précédentes." >&2
  [ -s "$state/backend" ] && [ -s "$state/frontend" ] && [ -s "$state/demo-reset-scheduler" ] || {
    echo "Images précédentes incomplètes ; rollback automatique impossible." >&2
    return 1
  }
  RISKPILOT_BACKEND_IMAGE=$(cat "$state/backend") \
  RISKPILOT_FRONTEND_IMAGE=$(cat "$state/frontend") \
  RISKPILOT_NGINX_IMAGE=$(cat "$state/nginx") \
  RISKPILOT_DEMO_RESET_IMAGE=$(cat "$state/demo-reset-scheduler") \
    deploy/demo/start-sequential.sh || true
  $compose restart nginx || true
}
trap 'rollback' INT TERM HUP

if [ "${RISKPILOT_SKIP_BUILD:-0}" = 1 ]; then
  for image in "$backend_candidate" "$frontend_candidate" "$reset_candidate" "${RISKPILOT_NGINX_IMAGE:-riskpilot-nginx:local}"; do
    docker image inspect "$image" >/dev/null 2>&1 || { echo "Image préchargée absente : $image" >&2; exit 66; }
  done
else
  RISKPILOT_BACKEND_IMAGE=$backend_candidate $compose build backend
  RISKPILOT_FRONTEND_IMAGE=$frontend_candidate $compose build frontend
  $compose build nginx
  RISKPILOT_DEMO_RESET_IMAGE=$reset_candidate $compose build demo-reset-scheduler
fi

# Fail before the live backend is replaced: this boots the exact candidate
# image with the production environment and verifies that Symfony can start.
RISKPILOT_BACKEND_IMAGE=$backend_candidate $compose run --rm --no-deps backend \
  php bin/console about --env=prod >/dev/null

# Les migrations doivent être rétrocompatibles avec la version précédente.
RISKPILOT_BACKEND_IMAGE=$backend_candidate $compose run --rm backend php bin/console doctrine:migrations:migrate --no-interaction
if ! RISKPILOT_BACKEND_IMAGE=$backend_candidate RISKPILOT_FRONTEND_IMAGE=$frontend_candidate RISKPILOT_DEMO_RESET_IMAGE=$reset_candidate \
  deploy/demo/start-sequential.sh; then
  rollback
  exit 70
fi
$compose restart nginx
wait_http http://127.0.0.1:18081/ || { rollback; exit 71; }
wait_http http://127.0.0.1:18081/api/health || { rollback; exit 71; }
printf '%s\n' "$release" > .git/riskpilot-deployed-release
echo "Livraison atomique active : $release"
