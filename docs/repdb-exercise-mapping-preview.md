# RepDB -> Gym CRM Exercise mapping preview

Ngày kiểm tra: 04/12/2026  
Dataset: `data/exercise-catalog/repdb-free/free.json`  
Nguồn: RepDB Free Tier, snapshot 2026-11-14, schema v3.

## 1. Kiểm tra file và asset

| Hạng mục | Kết quả |
|---|---:|
| Bài tập trong `free.json` | 708 |
| ID bài tập duy nhất | 708/708 |
| Có mô tả tiếng Anh | 708/708 |
| Có hướng dẫn từng bước tiếng Anh | 708/708 |
| Có tips tiếng Anh | 708/708 |
| Ảnh WebP trong `images/flat` | 1.231 |
| Bài có cặp ảnh `start + peak` | 523 |
| Bài có ảnh tư thế `main` | 185 |
| Ảnh bị thiếu so với manifest JSON | 0 |
| Video MP4/WebM/MOV/GIF trong gói Free | 0 |

**Kết luận file:** ZIP đã giải nén đúng và đầy đủ. Không đổi tên file, không đổi ID. Dataset có hướng dẫn tiếng Anh cho toàn bộ 708 bài. Gói Free không cung cấp video chuyển động; 2 ảnh start/peak là ảnh minh họa hai tư thế, không được gọi là video. Thư mục `premium-samples` có một mẫu WebP thuộc phần preview Standard; không dùng mẫu này làm nội dung miễn phí nếu chưa xác minh quyền.

## 2. Quy tắc ánh xạ

- Giữ nguyên toàn bộ ID Exercise hiện có và các liên kết WorkoutExercise.
- Chỉ gắn ảnh/hướng dẫn khi tên động tác, dụng cụ và nhóm cơ phù hợp.
- Một RepDB ID có thể được đề xuất cho nhiều Exercise hiện tại nếu DB đang có bản ghi trùng; **không tự gộp hoặc xóa** bản ghi.
- HIGH: động tác và dụng cụ khớp rõ. MEDIUM: cùng động tác nhưng khác dụng cụ/biến thể hoặc có khác biệt đáng kể. LOW: không có match tương đương đủ tin cậy.
- Đường dẫn ảnh được suy ra từ RepDB ID và variants: `data/exercise-catalog/repdb-free/images/flat/{repdb-id}-{variant}.webp`.
- Các match MEDIUM/LOW chưa được tự động nhập.

## 3. Bảng đối chiếu 53 bài tập hiện có

| ID Exercise hiện tại | Tên hiện tại | RepDB ID đề xuất | Ảnh | Độ tin cậy |
|---|---|---|---|---|
| `seed-ex-assisted-pull-up` | Assisted Pull Up | `assisted-pull-ups` | start + peak | HIGH |
| `seed-ex-barbell-back-squat` | Barbell Back Squat | `squat` | start + peak | HIGH |
| `seed-ex-barbell-squat` | Barbell Squat | `squat` | start + peak | MEDIUM |
| `seed-ex-bench-press` | Bench Press | `bench-press` | start + peak | HIGH |
| `seed-ex-bird-dog` | Bird Dog | `bird-dog` | start + peak | HIGH |
| `seed-ex-bulgarian-split-squat` | Bulgarian Split Squat | `bulgarian-split-squat` | start + peak | HIGH |
| `seed-ex-cable-chest-fly` | Cable Chest Fly | `cable-fly` | start + peak | HIGH |
| `seed-ex-cable-lateral-raise` | Cable Lateral Raise | `cable-lateral-raise` | start + peak | HIGH |
| `seed-ex-cable-triceps-pushdown` | Cable Triceps Pushdown | `tricep-pushdown` | start + peak | HIGH |
| `seed-ex-cable-wood-chop` | Cable Wood Chop | — | — | LOW |
| `seed-ex-chest-supported-row` | Chest Supported Row | `chest-supported-db-row` | start + peak | HIGH |
| `cmtr34cs00005qr2a090yu74r` | Cúi người kéo tạ (Dumbbell RDL) | `dumbbell-romanian-deadlift` | start + peak | HIGH |
| `cmtr320rh0002qr2avlblpw6x` | Đẩy ngực ngang (Bench Press) | `bench-press` | start + peak | HIGH |
| `cmtr351230006qr2awgx42liz` | Đẩy ngực trên (Incline Dumbbell Press) | `incline-db-press` | start + peak | HIGH |
| `cmtr32zlc0003qr2aheizvzp8` | Đẩy vai (Overhead Shoulder Press) | `ohp` | start + peak | MEDIUM |
| `seed-ex-dead-bug` | Dead Bug | `dead-bug` | start + peak | HIGH |
| `seed-ex-deadlift` | Deadlift | `deadlift` | start + peak | HIGH |
| `seed-ex-deep-squat` | Deep Squat | `deep-squat-hold` (không tương đương hoàn toàn) | main | LOW |
| `seed-ex-dumbbell-biceps-curl` | Dumbbell Biceps Curl | `bicep-curl` | start + peak | HIGH |
| `seed-ex-dumbbell-chest-press` | Dumbbell Chest Press | `db-bench-press` | start + peak | HIGH |
| `seed-ex-dumbbell-rdl` | Dumbbell RDL | `dumbbell-romanian-deadlift` | start + peak | HIGH |
| `seed-ex-face-pull` | Face Pull | `face-pull` | start + peak | HIGH |
| `cmtr2zqas0000qr2ajs5ghnm7` | Gánh tạ đòn (Barbell Back Squat) | `squat` | start + peak | HIGH |
| `seed-ex-glute-bridge` | Glute Bridge | `glute-bridge` | start + peak | HIGH |
| `seed-ex-goblet-squat` | Goblet Squat | `db-goblet-squat` | start + peak | HIGH |
| `seed-ex-good-morning` | Good Morning | `good-morning` | start + peak | HIGH |
| `seed-ex-hammer-curl` | Hammer Curl | `hammer-curl` | start + peak | HIGH |
| `seed-ex-hip-thrust` | Hip Thrust | `hip-thrust` | start + peak | HIGH |
| `seed-ex-incline-dumbbell-press` | Incline Dumbbell Press | `incline-db-press` | start + peak | HIGH |
| `cmtr30wu30001qr2a4qnoyism` | Kéo tạ đòn (Deadlift) | `deadlift` | start + peak | HIGH |
| `cmtr33mhr0004qr2atchxh71v` | Kéo xô máy (Lat Pulldown) | `lat-pulldown` | start + peak | HIGH |
| `seed-ex-kettlebell-swing` | Kettlebell Swing | `kettlebell-swing` | start + peak | HIGH |
| `seed-ex-lateral-raise` | Lateral Raise | `lateral-raise` | start + peak | HIGH |
| `seed-ex-lat-pulldown` | Lat Pulldown | `lat-pulldown` | start + peak | HIGH |
| `seed-ex-leg-extension` | Leg Extension | `leg-extension` | start + peak | HIGH |
| `seed-ex-leg-press` | Leg Press | `leg-press` | start + peak | HIGH |
| `seed-ex-machine-chest-press` | Machine Chest Press | `chest-press-machine` | start + peak | HIGH |
| `seed-ex-mountain-climber` | Mountain Climber | `mountain-climbers` | start + peak | HIGH |
| `seed-ex-overhead-shoulder-press` | Overhead Shoulder Press | `ohp` | start + peak | MEDIUM |
| `seed-ex-plank` | Plank | `plank` | main | HIGH |
| `cmtr35v9w0007qr2az1sprd0e` | Plank | `plank` | main | HIGH |
| `seed-ex-pull-up` | Pull Up | `pull-up` | start + peak | HIGH |
| `seed-ex-push-up` | Push Up | `push-up` | start + peak | HIGH |
| `seed-ex-reverse-fly` | Reverse Fly | `dumbbell-reverse-fly` | start + peak | HIGH |
| `seed-ex-rowing-machine` | Rowing Machine | `rowing-machine` | start + peak | HIGH |
| `seed-ex-seated-cable-row` | Seated Cable Row | `seated-cable-row` | start + peak | HIGH |
| `seed-ex-seated-leg-curl` | Seated Leg Curl | `seated-leg-curl` | start + peak | HIGH |
| `seed-ex-standing-calf-raise` | Standing Calf Raise | `standing-calf-raise` | start + peak | HIGH |
| `seed-ex-stationary-bike` | Stationary Bike | `stationary-bike` | main | HIGH |
| `seed-ex-step-up` | Step Up | `step-ups` | start + peak | HIGH |
| `seed-ex-treadmill-walk` | Treadmill Walk | `incline-treadmill-walk` (có độ dốc) | main | MEDIUM |
| `seed-ex-upright-row` | Upright Row | `upright-row` | start + peak | HIGH |
| `seed-ex-walking-lunge` | Walking Lunge | `walking-lunge` (ảnh/hướng dẫn bodyweight) | start + peak | MEDIUM |

## 4. Các điểm cần PT/người quản lý duyệt

1. **Cable Wood Chop:** RepDB Free không có động tác tương đương theo tên/metadata; cần tự quay hoặc chọn một nguồn khác có license rõ.
2. **Deep Squat:** `deep-squat-hold` là tư thế giữ tĩnh, không thay thế bài squat động. Không gắn ảnh/hướng dẫn này cho tới khi xác nhận hoặc tìm nguồn phù hợp.
3. **Barbell Squat:** RepDB `squat` được đặt tên cụ thể là Barbell Back Squat. Bản ghi hiện tại tên chung Barbell Squat cần xác nhận có đúng biến thể back squat không.
4. **Overhead Shoulder Press / Đẩy vai:** RepDB `ohp` là Barbell Overhead Press; hai bản ghi hiện tại mô tả thiết bị rộng (tạ đơn hoặc tạ đòn), nên ảnh chỉ đại diện biến thể tạ đòn.
5. **Treadmill Walk:** chỉ có `incline-treadmill-walk`; cần xác nhận bài hiện tại có đi bộ trên máy với độ dốc hay không.
6. **Walking Lunge:** RepDB `walking-lunge` là bodyweight; bản ghi Gym CRM đang khai báo Dumbbell. Động tác giống nhau nhưng thiếu tạ trong hình minh họa.
7. **Trùng lặp:** hai Plank và các cặp Squat/Bench Press/Incline Press/Deadlift/Lat Pulldown giữ nguyên Exercise ID. Một nguồn RepDB được dùng lại không có nghĩa là gộp bản ghi.

## 5. License và cách sử dụng an toàn

RepDB Free cho phép sử dụng trong ứng dụng cá nhân/thương mại nhưng yêu cầu attribution hiển thị: **Exercise data by [RepDB](https://repdb.co)**. Không được tái phân phối ZIP/dataset hoặc biến thể của nó như một dataset/API độc lập. Không đưa ảnh RepDB vào công cụ tạo ảnh, image-to-image, style transfer hoặc pipeline huấn luyện AI. Giữ nguyên thư mục dataset trong workspace và không public/repackage nó.

Trước khi đưa ảnh/nội dung vào giao diện đang chạy, cần bổ sung attribution hiển thị trong trang credits/about hoặc footer theo license. Video phải lấy từ nguồn có quyền nhúng/sử dụng được xác minh hoặc do phòng gym tự quay; không lấy video từ dataset Free này.

## 6. Trạng thái thao tác tại thời điểm lập preview

- Đã kiểm tra dataset và đối chiếu read-only với 53 Exercise active trong PostgreSQL.
- Chưa ghi Exercise, ExerciseMedia, WorkoutPlan hoặc WorkoutExercise vào database.
- Chưa tải ảnh vào volume `exercise_media`, chưa tạo video.
- Chưa thay đổi ID, xóa/gộp bài tập hoặc sửa giáo án.
- Bảng này là bản preview để duyệt mapping; các mục MEDIUM/LOW cần quyết định trước khi nhập.

## 7. Kết quả sau khi được cho phép nhập (04/12/2026)

- Đã nhập 46 mapping HIGH vào đúng 46 Exercise hiện có; giữ nguyên toàn bộ Exercise ID và WorkoutExercise liên kết.
- Đã thêm 89 ảnh WebP (start/peak/main) vào Docker named volume `exercise_media`; không dùng ảnh trong `premium-samples`.
- Đã bổ sung bản dịch tiếng Việt cho 39 RepDB exercise ID duy nhất; hướng dẫn từng bước và mẹo kỹ thuật được giữ đúng thứ tự nguồn.
- Chỉ điền `description`, `instructions`, `safetyNotes` khi trường cũ đang trống; không ghi đè mô tả đã có.
- 89 media record lưu source, source URL, license, license URL, attribution và trạng thái `VERIFIED`; đã thêm link ghi công vào source Exercise Database và Member portal, chờ rebuild frontend Docker để hiển thị trong ứng dụng đang chạy.
- Kiểm tra sau nhập: 53 Exercise active (không đổi), 46 có instructions, 89 RepDB media, 46 Exercise có media; 0 file thiếu, 0 sai chữ ký WebP, 0 sai file size, 89/89 URL media trả HTTP 200.
- Backup trước nhập: `/backups/gymcrm_pre_repdb_2026-12-04_184100.dump` và `/backups/exercise_media_pre_repdb_2026-12-04_184100.tar.gz`. Media volume có 0 file trước khi nhập nên archive media là archive rỗng hợp lệ; PostgreSQL dump được `pg_restore --list` kiểm tra.
- 5 MEDIUM và 2 LOW không nhập vì chưa đạt tiêu chí khớp chính xác về biến thể/dụng cụ hoặc không có bài tương đương. Chúng vẫn để trống để người dùng tự bổ sung.
- Gói RepDB Free không có video; chưa tạo video giả từ ảnh tĩnh.
- File dịch và staging được giữ trong `data/exercise-catalog/`, thư mục này đã được thêm vào `.gitignore` để tránh commit hoặc phân phối lại dataset.
- Chưa thực hiện kiểm thử đăng nhập Admin/Member trên trình duyệt; cần xác nhận UI thực tế và Member portal trước khi nghiệm thu Phase 2.