# Exercise media: nguồn, giấy phép và backup/restore

## Media source policy
- File do phòng gym tự quay/tải lên: người tải phải xác nhận phòng gym sở hữu hoặc có quyền sử dụng. API lưu `sourceType=UPLOAD`, `rightsStatus=DECLARED`, người tải và metadata nguồn/ghi công nếu có.
- Media ngoài: chỉ nhận HTTPS từ hostname được allowlist theo loại media. Video mặc định hỗ trợ YouTube/Vimeo và Wikimedia Commons (`commons.wikimedia.org`, `upload.wikimedia.org`); ảnh mặc định hỗ trợ `raw.githubusercontent.com` và Wikimedia Commons. Với Commons, dùng URL trang tệp (`/wiki/File:...webm`), `Special:Redirect/file/...`, `Special:FilePath/...` hoặc URL media trực tiếp trên `upload.wikimedia.org`. Giao diện chuyển URL trang tệp Commons sang endpoint redirect của Commons để phát bằng thẻ video HTML5. Bổ sung host qua biến môi trường `EXERCISE_MEDIA_ALLOWED_HOSTS` (danh sách hostname phân tách bằng dấu phẩy); cấu hình bổ sung không thay thế allowlist mặc định.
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
- URL media upload được bảo vệ ở backend: cần session hợp lệ và quyền `exercise.read`; chỉ trả tệp khi bài tập còn hoạt động và rights status là `DECLARED` hoặc `VERIFIED`. Response dùng `Cache-Control: private, no-store` để tránh giữ bản sao sau khi quyền bị thu hồi.
- Member API chỉ nhận metadata media `DECLARED`/`VERIFIED`; media `UNVERIFIED`/`REJECTED` không được gửi xuống portal.

## Exercise media index
- Không tạo thư mục và bản sao ảnh RepDB cho từng bài tập. Giữ nguyên kho gốc `data/exercise-catalog/repdb-free/`; chỉ giữ thư mục `curated/<exercise-slug>/` cho tài nguyên bổ sung được tuyển chọn riêng.
- Bảng ánh xạ trung tâm được sinh tại `data/exercise-catalog/EXERCISE-MEDIA-INDEX.csv`. Bảng liên kết Exercise ID/tên trong Gym CRM, RepDB slug và đường dẫn ảnh nguồn, cùng ExerciseMedia ID, tên file gốc, storage key, nguồn, giấy phép và rights status. CSV nằm trong vùng `data/` đang được `.gitignore` bỏ qua, phù hợp với việc giữ dataset/media local ngoài Git.
- Script tạo/cập nhật: `scripts/build-exercise-media-index.ps1`. Chạy từ PowerShell tại project root: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-exercise-media-index.ps1`.
- Script chỉ đọc PostgreSQL và RepDB JSON, sau đó sinh CSV; không sửa DB, không thay đổi Docker volume và không sao chép/xóa file ảnh. Script yêu cầu Docker/PostgreSQL đang chạy.
- Chỉ tự động ghép khi khớp chính xác slug từ tên ảnh RepDB hoặc tên tiếng Anh. Các trường hợp không khớp duy nhất để trống và đánh dấu `UNMATCHED`, không fuzzy-match.
- Lần sinh bảng ngày 06/12/2026: 54 Exercise, 92 ExerciseMedia, 99 dòng CSV (một dòng cho mỗi media và một dòng cho Exercise chưa có media); 48 Exercise được ghép chính xác, 6 Exercise chưa có ánh xạ RepDB chắc chắn. Các ảnh RepDB nguồn được kiểm tra có mặt trong thư mục dataset trước khi ghi trạng thái hiện diện.
- Chi tiết cách dùng và ý nghĩa cột: `data/exercise-catalog/README.md`.

## Exercise video library import (06/12/2026)
- [Workout Free Videos](https://github.com/namnq/workout-free-videos/tree/v2.0.0): 57 MP4, CC0 1.0; validator upstream 57/57 video và SHA-256 PASS.
- Wikimedia Commons: 5 video (Burpee, CrossFit Burpee, Sprawl, Kettlebell Farmer Walk, Incline Press); 4 CC BY-SA 4.0 của Taco fleur và 1 CC BY 3.0 của FitnessScape; source page, license URL và attribution lưu trong catalog/DB.
- [Your Move free exercise videos](https://ymove.app/free-exercise-videos): 25 MP4; repo snapshot `ymove-app/exercise-api` commit `81c4c84c66ddbcf96731e74b14c55c267ab04cc3`. Điều khoản chính thức cho phép sử dụng thương mại, yêu cầu attribution cho lượt tải hiện tại và cấm phân phối lại như thư viện video độc lập. Attribution trong app: `Exercise video by Your Move`.
- Dry-run tổng: 87 video; 13 exact-name, 18 alias được gắn vào Exercise hiện có, 56 Exercise mới; không có trường hợp nhiều Exercise khớp tự động. Sau import, catalog CSV ghi 87/87 `IMPORTED`.
- Backup trước YMove import: `/backups/gymcrm_2026-12-05_20-00-11.dump` và `/backups/exercise_media_2026-12-05_20-00-11.tar.gz`.
- Đã import 56 Exercise mới + 87 video mới; tổng 110 Exercise active, 179 ExerciseMedia, 88 video (gồm 1 video phòng gym có trước), 91 ảnh; 63 WorkoutExercise links giữ nguyên. 87 video mới có rightsStatus `DECLARED`, chưa `VERIFIED`; source/license/attribution đã lưu. Cần rà quyền hình ảnh/người xuất hiện trước khi chuyển VERIFIED.
- Kiểm tra runtime: 179 ExerciseMedia ↔ 179 file; thiếu 0, chữ ký sai 0, size mismatch 0, Exercise vượt 2 video 0. Cơ cấu file: 82 MP4, 6 WebM, 89 WebP, 2 JPG.
- Backup sau YMove import: `/backups/gymcrm_2026-12-05_20-03-24.dump` và `/backups/exercise_media_2026-12-05_20-03-24.tar.gz`. Restore vào DB riêng `gymcrm_restore_test_20261206_ymove_post`: 110 Exercise, 179 ExerciseMedia, 63 WorkoutExercise, 4 WorkoutPlan, 11 Member, 19 Membership, 14 Payment khớp; 179 file restore có SHA-256 khớp 179/179.
- 57 cues từ Workout Free Videos giữ nguyên tiếng Anh; 7 Exercise mới từ YMove có mô tả/hướng dẫn tiếng Việt; 18 video YMove còn lại chỉ gắn vào Exercise hiện có. PT cần biên tập/duyệt nội dung trước khi dùng làm giáo án chính thức.
- Không dùng repo 317 bài/593 video vì provenance quyền video không chứng minh được; các video Commons có cảnh báo license review/deletion nomination cũng bị loại.
- Script sinh danh mục: `scripts/build-exercise-video-catalog.ps1` (đọc DB và cập nhật CSV); importer `scripts/import-exercise-video-library.cjs` mặc định dry-run, idempotent theo sourceName + originalName, chỉ dùng `--apply` sau backup.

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
- Frontend typecheck và production build PASS sau khi thêm attribution link cho Admin/Staff và Member. Docker frontend/backend đã được người dùng rebuild và đang chạy; xác nhận frontend `http://localhost:3000/` trả HTTP 200 và backend `/health` trả HTTP 200.
- Backup ngày 05/12/2026: `/backups/gymcrm_2026-12-05_18-07-07.dump` và `/backups/exercise_media_2026-12-05_18-07-07.tar.gz`; container `postgres-backup` có mount read-only `/exercise-media`.
- Ngày 06/12/2026 đã restore dump vào database riêng `gymcrm_restore_test_20261206`; 21 bảng được tạo. Đối chiếu 7 nhóm dữ liệu với DB gốc khớp hoàn toàn: Exercise 53, ExerciseMedia 89, WorkoutExercise 63, WorkoutPlan 4, Member 11, Membership 19, Payment 14.
- Đã giải nén media archive vào `/tmp/gymcrm_restore_test_20261206_media` trong container backup. Đủ 89 ảnh WebP; 89/89 có chữ ký RIFF/WEBP; đối chiếu tên file gốc/khôi phục: 89/89, thiếu 0, thừa 0; SHA-256 sai 0. Không ghi đè database `gymcrm` hoặc volume `exercise_media` đang chạy.
- Backend source bảo vệ URL media upload bằng session hợp lệ, quyền `exercise.read`, bài tập active và rightsStatus DECLARED/VERIFIED; Member API lọc UNVERIFIED/REJECTED. Runtime sau rebuild: request media không có session trả HTTP 401 và `Cache-Control: private, no-store`, `Vary: Origin, Cookie`; `/api/exercises` và `/api/member-portal/` không có session cũng trả HTTP 401. Backend health và frontend root trả HTTP 200.
- Kiểm thử lại 06/12/2026: backend unit tests 37/37 PASS; backend typecheck PASS; frontend typecheck PASS. Trước đó backend/frontend production build PASS; `docker compose ps` xác nhận 5 services đang chạy, backend và PostgreSQL healthy.
- Còn chờ authenticated browser E2E với tài khoản Admin/Staff/Member: tải media hợp lệ, chặn rightsStatus không hợp lệ/bài inactive, Member visibility, upload/external approval và xóa media. Vì chưa có phiên đăng nhập/credential được cung cấp cho phiên kiểm thử này, chưa kết luận các role-based runtime cases đạt.
- Backend entrypoint hiện chạy `prisma db push` khi container khởi động. Mọi thay đổi schema tiếp theo cần backup và xác nhận trước khi rebuild/start backend.
