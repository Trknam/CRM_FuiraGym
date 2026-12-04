# Exercise media: nguồn, giấy phép và backup/restore

## Media source policy
- File do phòng gym tự quay/tải lên: người tải phải xác nhận phòng gym sở hữu hoặc có quyền sử dụng. API lưu `sourceType=UPLOAD`, `rightsStatus=DECLARED`, người tải và metadata nguồn/ghi công nếu có.
- Media ngoài: chỉ nhận HTTPS từ hostname được allowlist theo loại media. Video mặc định hỗ trợ YouTube/Vimeo; ảnh mặc định hỗ trợ `raw.githubusercontent.com` cho ảnh Free Exercise DB. Bổ sung host qua biến môi trường `EXERCISE_MEDIA_ALLOWED_HOSTS` (danh sách hostname phân tách bằng dấu phẩy).
- Backend không tải URL bên ngoài, không follow redirect và không proxy/fetch media. Điều này tránh biến tính năng thành SSRF proxy.
- Media ngoài mới luôn `UNVERIFIED`; chỉ SUPER_ADMIN có `settings.update` mới được duyệt/từ chối. Frontend Member/Admin không render media ngoài khi chưa `VERIFIED`.
- Media upload mới ở trạng thái `DECLARED`, nghĩa là người tải đã tự khai báo quyền, không phải xác minh pháp lý độc lập.
- Bắt buộc lưu source name, license name và license URL cho media ngoài; source page URL, attribution và verifiedAt được lưu riêng.
- Không dùng media từ video dataset không rõ quyền. Ảnh Free Exercise DB có thể tham chiếu từ GitHub raw; kiểm tra license Unlicense và đối chiếu nội dung từng bài trước khi import.

## Upload limits
- Ảnh: JPEG, PNG, WebP, GIF; tối đa 10 MB/tệp và 8 ảnh/bài.
- Video: MP4, WebM, MOV; tối đa 100 MB/tệp và 2 video/bài.
- Mỗi request tối đa 10 tệp, tổng file payload tối đa 120 MB; backend kiểm tra signature file.
- Storage key là UUID ngẫu nhiên; media lưu trong Docker named volume `exercise_media`.

## Backup
Service `postgres-backup` tạo cặp file cùng timestamp:
- `gymcrm_YYYY-MM-DD_HH-MM-SS.dump`
- `exercise_media_YYYY-MM-DD_HH-MM-SS.tar.gz`

Backup chỉ được publish sau khi cả pg_dump và media archive thành công. Volume media được mount read-only vào backup service. Kiểm tra danh sách backup:

```powershell
docker compose exec postgres-backup sh -lc 'ls -lh /backups'
```

## Restore có kiểm soát
Restore chạy bằng service profile `maintenance`; service này không tự khởi động trong stack thông thường. Nó mount backup read-only và media volume read-write.

Ví dụ (thay timestamp bằng cặp backup có thật):

```powershell
docker compose --profile maintenance run --rm --no-deps exercise-media-restore sh /usr/local/bin/postgres-restore.sh /backups/gymcrm_YYYY-MM-DD_HH-MM-SS.dump /backups/exercise_media_YYYY-MM-DD_HH-MM-SS.tar.gz --apply-media
```

- Script yêu cầu dump và tar.gz khớp timestamp, kiểm tra archive, từ chối path traversal và từ chối ghi đè file media đã tồn tại.
- Database được restore vào database mới `gymcrm_restore_YYYYMMDD_HHMMSS`; database đang chạy không bị ghi đè.
- Media được merge vào volume `exercise_media`; file UUID đã tồn tại sẽ khiến restore dừng trước khi restore database.
- Restore database không tự chuyển `DATABASE_URL` của backend sang database mới. Phải kiểm tra dữ liệu và quyết định chuyển đổi riêng.
- Chỉ chạy restore sau khi có xác nhận của người vận hành; không chạy trên volume production đang được sử dụng nếu chưa có cửa sổ bảo trì và backup mới.

## Trạng thái hiện tại
- Prisma schema cho provenance media đã được đồng bộ vào PostgreSQL trong lần rebuild backend ngày 04/12/2026; `ExerciseMedia` có đủ các trường nguồn, giấy phép và xác minh.
- Đã tạo backup trước khi nhập RepDB: `/backups/gymcrm_pre_repdb_2026-12-04_184100.dump` và `/backups/exercise_media_pre_repdb_2026-12-04_184100.tar.gz`. Tại thời điểm backup, media volume chưa có tệp nên archive media rỗng hợp lệ.
- Đã nhập 89 ảnh RepDB vào volume `exercise_media`, gắn với 46 Exercise hiện có; chưa có video từ RepDB Free.
- Đã kiểm tra 89/89 tệp có mặt, đúng chữ ký WebP và kích thước; 89/89 URL media trả HTTP 200.
- Frontend typecheck và production build đều PASS sau khi thêm attribution link cho Admin/Staff và Member; image frontend trong Docker chưa được rebuild vì thao tác cần xác nhận local.
- Lưu ý vận hành: container `postgres-backup` đang chạy được tạo trước khi cấu hình mount `exercise_media` mới được áp dụng. Cần recreate riêng service này để kích hoạt mount read-only trước lần backup tự động tiếp theo; không cần restart PostgreSQL hoặc backend.
- Backend entrypoint hiện chạy `prisma db push` khi container khởi động. Mọi thay đổi schema tiếp theo cần backup và xác nhận trước khi rebuild/start backend.
- Chưa thực hiện restore thực tế hoặc kiểm thử đăng nhập Admin/Member trên trình duyệt.
