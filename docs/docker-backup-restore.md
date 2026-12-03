# Sao lưu và khôi phục PostgreSQL (Docker local)

## Sao lưu tự động

Compose chạy dịch vụ `postgres-backup`, chờ PostgreSQL healthy rồi tạo bản dump định dạng custom mỗi 24 giờ. Bản dump nằm trong named volume `postgres_backups`; bản cũ hơn 14 ngày được dọn theo chính sách retention.

Kiểm tra dịch vụ và danh sách bản sao lưu:

```powershell
docker compose ps
docker compose exec postgres-backup sh -lc 'ls -lh /backups'
```

Tạo bản sao lưu thủ công trước khi cập nhật hoặc thay đổi schema:

```powershell
docker compose exec postgres-backup sh -lc 'pg_dump --format=custom --file=/backups/gymcrm_manual_$(date +%Y-%m-%d_%H-%M-%S).dump'
```

## Khôi phục an toàn để kiểm tra

Script khôi phục **không ghi đè database `gymcrm`**. Nó tạo một database mới có tên `gymcrm_restore_...` rồi khôi phục vào đó để kiểm tra trước.

```powershell
docker compose exec postgres-backup sh /usr/local/bin/postgres-restore.sh /backups/TEN_BAN_DUMP.dump
```

Thay `TEN_BAN_DUMP.dump` bằng tên file có thật lấy từ danh sách `/backups`. Không dùng tên ví dụ nếu file không tồn tại.

Sau khi khôi phục, kiểm tra database đích bằng `psql` và đối chiếu số bảng/bản ghi cần thiết. Database đang chạy của ứng dụng không bị thay đổi. Chỉ sau khi kiểm tra đầy đủ mới lập kế hoạch chuyển ứng dụng sang database khôi phục; không xóa volume hay database gốc trong quá trình nghiệm thu.

## Giới hạn hiện tại

Các lệnh chỉ được coi là nghiệm thu sau khi Docker stack đang chạy và đã thực hiện thử sao lưu + khôi phục trên một bản sao. Việc xác nhận cú pháp Compose hoặc build thành công không chứng minh bản backup có thể phục hồi.
