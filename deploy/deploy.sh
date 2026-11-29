#!/bin/sh
# Deploy or update LeeTKOB on the VM. Usage: sh deploy/deploy.sh [git-ref]   (default: main)
set -eu
cd "$(dirname "$0")/.."
REF="${1:-main}"

test -f .env || { echo ".env is missing: cp deploy/env.example .env and fill it in" >&2; exit 1; }

git fetch --tags origin
git checkout -q "$REF"
if [ "$REF" = main ]; then git pull -q --ff-only origin main; fi

docker build -q -f Dockerfile.sandbox -t leetkob-sandbox .
docker compose up -d --build
docker compose ps
echo "Deployed $(git rev-parse --short HEAD)"
