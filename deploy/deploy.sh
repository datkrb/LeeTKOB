#!/bin/sh
# Deploy or update LeeTKOB on the VM. Usage: sh deploy/deploy.sh [git-ref]   (default: main)
set -eu
cd "$(dirname "$0")/.."
REF="${1:-main}"

test -f .env || { echo ".env is missing: cp deploy/env.example .env and fill it in" >&2; exit 1; }

git fetch --tags origin
git checkout -q "$REF"
if [ "$REF" = main ]; then git pull -q --ff-only origin main; fi

export BUILD_SHA="$(git rev-parse HEAD)"
docker build -q -f Dockerfile.sandbox -t leetkob-sandbox .
if [ -f .env.marking ]; then
  docker compose --env-file .env --env-file .env.marking up -d --build --wait
  docker compose --env-file .env --env-file .env.marking ps
else
  docker compose up -d --build --wait
  docker compose ps
fi
echo "Deployed $(git rev-parse --short HEAD)"
