#!/bin/sh
# Run from a clean checkout or an extracted git archive. Keep the same Compose project on upgrades.
set -eu
cd "$(dirname "$0")/.."
die() { echo "$1" >&2; exit 1; }

case "${1:-}" in
  --snapshot)
    BUILD_SHA=$(cat deploy/revision)
    ;;
  '')
    die 'Usage: sh deploy/deploy.sh <tag-or-commit> | --snapshot'
    ;;
  *)
    git diff --quiet HEAD -- || die 'Commit or stash local edits before deployment.'
    git fetch --tags origin
    git checkout --detach "$1"
    BUILD_SHA=$(git rev-parse HEAD)
    ;;
esac
echo "$BUILD_SHA" | grep -Eq '^[0-9a-f]{40}$' || die 'Missing commit. Create the snapshot with git archive.'
export BUILD_SHA
test -f .env || die 'Supply the host configuration in .env.'
test -f .env.marking || die 'Supply the marking credentials in .env.marking.'
compose() {
  set -- --env-file .env.marking "$@"
  if [ -f .env.provider ]; then set -- --env-file .env.provider "$@"; fi
  if [ -f .env.host ]; then set -- --env-file .env.host "$@"; fi
  docker compose --env-file .env "$@"
}

compose config --quiet
export SANDBOX_IMAGE="leetkob-sandbox:$BUILD_SHA"
docker build -q -f Dockerfile.sandbox -t "$SANDBOX_IMAGE" .
compose build web worker
compose run --rm --no-deps worker node --input-type=module -e '
  import { modelConfig } from "./src/model/config.js";
  if (process.env.MODEL_OFF !== "1") modelConfig();
'
if [ "${2:-}" = --prepare ]; then
  compose up -d --no-build --wait web worker
  echo "Prepared $BUILD_SHA without changing HTTPS"
  exit 0
fi
compose up -d --no-build --wait
compose ps
echo "Deployed $BUILD_SHA"
