#!/bin/sh
set -e

echo "[backend] applying pending database migrations..."
pnpm exec prisma migrate deploy --schema=prisma/schema.prisma

echo "[backend] starting API..."
exec node dist/server.js