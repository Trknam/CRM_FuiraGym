#!/bin/sh
set -eu
BACKUP_DIR="${BACKUP_DIR:-/backups}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
RETENTION="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
echo "[postgres-backup] service started; interval=${INTERVAL}s retention=${RETENTION}d"
while true; do
  timestamp=$(date +%Y-%m-%d_%H-%M-%S)
  target="$BACKUP_DIR/gymcrm_$timestamp.dump"
  target_tmp="$target.partial"
  media_target="$BACKUP_DIR/exercise_media_$timestamp.tar.gz"
  media_tmp="$media_target.partial"
  until pg_isready >/dev/null 2>&1; do sleep 2; done
  if pg_dump --format=custom --file="$target_tmp"; then
    if tar -czf "$media_tmp" -C /exercise-media .; then
      # Publish both files only after both parts of the same snapshot succeeded.
      mv "$target_tmp" "$target"
      mv "$media_tmp" "$media_target"
      echo "[postgres-backup] PostgreSQL backup completed: $target"
      echo "[postgres-backup] exercise media backup completed: $media_target"
      find "$BACKUP_DIR" -type f \( -name 'gymcrm_*.dump' -o -name 'exercise_media_*.tar.gz' \) -mtime "+$RETENTION" -delete
    else
      rm -f "$target_tmp" "$media_tmp"
      echo "[postgres-backup] exercise media backup failed; retrying in 60s" >&2
      sleep 60
      continue
    fi
  else
    rm -f "$target_tmp" "$media_tmp"
    echo "[postgres-backup] backup failed; retrying in 60s" >&2
    sleep 60
    continue
  fi
  sleep "$INTERVAL"
done
