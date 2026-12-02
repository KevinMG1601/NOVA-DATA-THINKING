#!/bin/sh
set -e
DIR="${EVIDENCE_DIR:-/data/evidence}"
mkdir -p "$DIR"
if [ "$(id -u)" = "0" ]; then
  chown -R node:node "$DIR"
  exec su-exec node sh -c 'npx prisma migrate deploy && exec node dist/server.js'
fi
npx prisma migrate deploy
exec node dist/server.js
