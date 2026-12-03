#!/bin/sh
set -eu

BACKUP_FILE="${1:-}"
RESTORE_DATABASE="${RESTORE_DATABASE:-gymcrm_restore_$(date +%Y%m%d_%H%M%S)}"

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: sh /usr/local/bin/postgres-restore.sh /backups/gymcrm_YYYY-MM-DD_HH-MM-SS.dump" >&2
  exit 2
fi

case "$RESTORE_DATABASE" in
  *[!A-Za-z0-9_]*|"")
    echo "RESTORE_DATABASE chỉ được chứa chữ, số và dấu gạch dưới." >&2
    exit 2
    ;;
esac

if [ "$RESTORE_DATABASE" = "${PGDATABASE:-gymcrm}" ]; then
  echo "Từ chối khôi phục đè lên database hiện tại. Hãy dùng tên database khôi phục riêng." >&2
  exit 2
fi

until pg_isready >/dev/null 2>&1; do sleep 2; done

if psql -d "${PGDATABASE:-gymcrm}" -tAc "SELECT 1 FROM pg_database WHERE datname = '$RESTORE_DATABASE'" | grep -q 1; then
  echo "Database $RESTORE_DATABASE đã tồn tại; không ghi đè." >&2
  exit 2
fi

createdb --maintenance-db="${PGDATABASE:-gymcrm}" "$RESTORE_DATABASE"
if pg_restore --exit-on-error --no-owner --no-privileges --dbname="$RESTORE_DATABASE" "$BACKUP_FILE"; then
  echo "[postgres-restore] Khôi phục hoàn tất vào database mới: $RESTORE_DATABASE"
  echo "[postgres-restore] Database gốc ${PGDATABASE:-gymcrm} vẫn được giữ nguyên."
else
  echo "[postgres-restore] Khôi phục thất bại. Database đích: $RESTORE_DATABASE" >&2
  exit 1
fi
