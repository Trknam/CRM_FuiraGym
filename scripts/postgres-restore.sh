#!/bin/sh
set -eu

BACKUP_FILE="${1:-}"
MEDIA_BACKUP_FILE="${2:-}"
APPLY_MEDIA="${3:-}"
RESTORE_DATABASE="${RESTORE_DATABASE:-gymcrm_restore_$(date +%Y%m%d_%H%M%S)}"
RESTORE_MEDIA_DIR="${RESTORE_MEDIA_DIR:-/exercise-media}"

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: sh /usr/local/bin/postgres-restore.sh /backups/gymcrm_YYYY-MM-DD_HH-MM-SS.dump [/backups/exercise_media_YYYY-MM-DD_HH-MM-SS.tar.gz] [--apply-media]" >&2
  exit 2
fi

if [ -n "$MEDIA_BACKUP_FILE" ]; then
  if [ ! -f "$MEDIA_BACKUP_FILE" ]; then
    echo "Không tìm thấy media backup: $MEDIA_BACKUP_FILE" >&2
    exit 2
  fi
  expected_media="$(basename "$BACKUP_FILE" | sed 's/^gymcrm_/exercise_media_/; s/\.dump$/.tar.gz/')"
  if [ "$(basename "$MEDIA_BACKUP_FILE")" != "$expected_media" ]; then
    echo "Media backup không cùng timestamp với PostgreSQL backup. Mong đợi: $expected_media" >&2
    exit 2
  fi
  if [ "$APPLY_MEDIA" != "--apply-media" ]; then
    echo "Đã xác định đúng cặp backup. Để ghi media vào volume, chạy lại với tham số --apply-media." >&2
    exit 2
  fi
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

if [ -n "$MEDIA_BACKUP_FILE" ]; then
  mkdir -p "$RESTORE_MEDIA_DIR"
  # Force a complete gzip/tar read before creating the restore database.
  tar -tzf "$MEDIA_BACKUP_FILE" >/dev/null
  # Kiểm tra từng đường dẫn trong archive để chặn path traversal trước khi giải nén.
  tar -tzf "$MEDIA_BACKUP_FILE" | while IFS= read -r entry; do
    if [ "$entry" = "." ] || [ "$entry" = "./" ]; then continue; fi
    case "$entry" in
      ./????????-????-????-????-????????????.jpg|./????????-????-????-????-????????????.png|./????????-????-????-????-????????????.webp|./????????-????-????-????-????????????.gif|./????????-????-????-????-????????????.mp4|./????????-????-????-????-????????????.webm|./????????-????-????-????-????????????.mov) ;;
      *) echo "Tên tệp không hợp lệ trong media archive: $entry" >&2; exit 1 ;;
    esac
  done
  # Media storage chỉ chứa tệp thường; từ chối symlink/hardlink và loại entry khác.
  tar -tvzf "$MEDIA_BACKUP_FILE" | while IFS= read -r entry; do
    mode="${entry%% *}"
    case "$mode" in
      -*|d*) ;;
      *) echo "Loại entry không an toàn trong media archive: $entry" >&2; exit 1 ;;
    esac
  done
  # Không ghi đè file đã có; UUID storageKey giúp tránh xung đột với media hiện tại.
  tar -tzf "$MEDIA_BACKUP_FILE" | while IFS= read -r entry; do
    [ -z "$entry" ] && continue
    if [ "$entry" = "." ] || [ "$entry" = "./" ]; then continue; fi
    if [ -e "$RESTORE_MEDIA_DIR/$entry" ]; then
      echo "Media đích đã tồn tại, từ chối ghi đè: $entry" >&2
      exit 1
    fi
  done
fi

if psql -d "${PGDATABASE:-gymcrm}" -tAc "SELECT 1 FROM pg_database WHERE datname = '$RESTORE_DATABASE'" | grep -q 1; then
  echo "Database $RESTORE_DATABASE đã tồn tại; không ghi đè." >&2
  exit 2
fi

createdb --maintenance-db="${PGDATABASE:-gymcrm}" "$RESTORE_DATABASE"
if pg_restore --exit-on-error --no-owner --no-privileges --dbname="$RESTORE_DATABASE" "$BACKUP_FILE"; then
  echo "[postgres-restore] Khôi phục hoàn tất vào database mới: $RESTORE_DATABASE"
  echo "[postgres-restore] Database gốc ${PGDATABASE:-gymcrm} vẫn được giữ nguyên."
  if [ -n "$MEDIA_BACKUP_FILE" ]; then
    tar -xzf "$MEDIA_BACKUP_FILE" -C "$RESTORE_MEDIA_DIR"
    echo "[postgres-restore] Đã khôi phục media vào: $RESTORE_MEDIA_DIR"
  fi
else
  echo "[postgres-restore] Khôi phục thất bại. Database đích: $RESTORE_DATABASE" >&2
  exit 1
fi
