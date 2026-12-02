#!/usr/bin/env bash
# Ejecutar desde cualquier directorio; guardar una copia cifrada fuera de la VPS.
set -euo pipefail
umask 077
project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"
mkdir -p backups
backup_file="$(mktemp "backups/operacion-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.dump")"
trap 'rm -f -- "$backup_file"' ERR
compose=(docker compose)
if [[ -f compose.vps.yaml && -f secrets/firebase-admin.json ]]; then
  compose=(docker compose -f compose.yaml -f compose.vps.yaml)
fi
 "${compose[@]}" exec -T db pg_dump -U operacion -d operacion -Fc > "$backup_file"
test -s "$backup_file"
evidence_file="${backup_file%.dump}-evidence.tar"
if "${compose[@]}" exec -T api tar -C /data -cf - evidence > "$evidence_file"; then
  test -s "$evidence_file"
  printf 'Respaldo creado: %s\nFotos: %s\n' "$backup_file" "$evidence_file"
else
  rm -f -- "$evidence_file"
  printf 'Respaldo creado: %s\n' "$backup_file"
fi
