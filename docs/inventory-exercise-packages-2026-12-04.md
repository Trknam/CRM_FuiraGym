# Gym CRM - Báo cáo kiểm kê Phase 1
Ngày kiểm kê: 04/12/2026
Workspace: `gym-crm-nextjs-docker-clean`
Phạm vi: Exercise, ExerciseMedia, WorkoutPlan, AI Workout, Member portal, GymPackage, Membership, Payment và media backup.
Phương pháp: đọc source + truy vấn PostgreSQL trong transaction `READ ONLY`. Không chạy migration, không ghi DB, không nhập dữ liệu.

## 1. Trạng thái runtime và an toàn
- Docker Compose hiện có backend healthy, frontend running, PostgreSQL healthy, postgres-backup running và Valkey running.
- PostgreSQL truy vấn bằng `BEGIN TRANSACTION READ ONLY` ... `COMMIT`.
- Thư mục media trong backend volume hiện có 0 file.
- Không thay đổi database, named volume, container hay cấu hình.
- Git working tree đã có sẵn 8 file modified liên quan payment/SePay; các file này được giữ nguyên, không sửa/checkout/stash/reset.

## 2. Số liệu PostgreSQL

| Chỉ số | Kết quả |
|---|---:|
| Exercise | 53 |
| Exercise active | 53 |
| Exercise có ít nhất một media | 0 |
| ExerciseMedia | 0 |
| Exercise thiếu description | 45 |
| Exercise thiếu instructions | 53 |
| Exercise thiếu safetyNotes | 53 |
| Exercise chưa được liên kết vào giáo án | 23 |
| ExerciseEmbedding (model Prisma cũ) | 0 |
| WorkoutPlan | 4 |
| WorkoutDay | 14 |
| WorkoutExercise | 63 |
| GymPackage | 7 |
| Membership | 19 |

Extension pgvector đã được cài. Bảng `ExerciseEmbeddingVector` chưa tồn tại. Source `workout-vector-search.ts` hiện tạo bảng vector 768 chiều và index theo kiểu lazy khi lần đầu gọi vector search; model Prisma `ExerciseEmbedding` cũ khai báo vector 1024 chiều. Vì vậy cần thống nhất một luồng embedding có kiểm soát, không tự ý chạy endpoint AI trong giai đoạn kiểm kê.

## 3. Danh mục 53 bài tập hiện tại

| ID | Tên | Nhóm cơ | Thiết bị | Level | Description |
|---|---|---|---|---|---|
| seed-ex-assisted-pull-up | Assisted Pull Up | Back / Biceps | Machine | Beginner | Không |
| seed-ex-barbell-back-squat | Barbell Back Squat | Quadriceps / Glutes | Barbell | Beginner | Không |
| seed-ex-barbell-squat | Barbell Squat | Chân / Glutes | Barbell | Beginner | Không |
| seed-ex-bench-press | Bench Press | Chest / Triceps | Barbell | Beginner | Không |
| seed-ex-bird-dog | Bird Dog | Core / Back | Bodyweight | Beginner | Không |
| seed-ex-bulgarian-split-squat | Bulgarian Split Squat | Quadriceps / Glutes | Dumbbell | Intermediate | Không |
| seed-ex-cable-chest-fly | Cable Chest Fly | Chest | Cable Machine | Beginner | Không |
| seed-ex-cable-lateral-raise | Cable Lateral Raise | Shoulders | Cable Machine | Beginner | Không |
| seed-ex-cable-triceps-pushdown | Cable Triceps Pushdown | Triceps | Cable Machine | Beginner | Không |
| seed-ex-cable-wood-chop | Cable Wood Chop | Core / Obliques | Cable Machine | Beginner | Không |
| seed-ex-chest-supported-row | Chest Supported Row | Back / Biceps | Dumbbell / Bench | Beginner | Không |
| cmtr34cs00005qr2a090yu74r | Cúi người kéo tạ (Dumbbell RDL) | Cơ đùi sau, Cơ mông | Tạ đơn | Intermediate | Có |
| cmtr320rh0002qr2avlblpw6x | Đẩy ngực ngang (Bench Press) | Cơ ngực, Cơ tay sau, Cơ vai trước | Tạ đòn, Ghế phẳng | Beginner | Có |
| cmtr351230006qr2awgx42liz | Đẩy ngực trên (Incline Dumbbell Press) | Cơ ngực trên, Cơ vai trước | Tạ đơn, Ghế dốc | Intermediate | Có |
| cmtr32zlc0003qr2aheizvzp8 | Đẩy vai (Overhead Shoulder Press) | Cơ vai, Cơ ngực trên, Cơ tay sau | Tạ đơn hoặc Tạ đòn | Intermediate | Có |
| seed-ex-dead-bug | Dead Bug | Core | Mat | Beginner | Không |
| seed-ex-deadlift | Deadlift | Hamstrings / Glutes / Lower Back | Barbell | Intermediate | Không |
| seed-ex-deep-squat | Deep Squat | Quadriceps / Glutes | Bodyweight | Intermediate | Không |
| seed-ex-dumbbell-biceps-curl | Dumbbell Biceps Curl | Biceps | Dumbbell | Beginner | Không |
| seed-ex-dumbbell-chest-press | Dumbbell Chest Press | Chest / Triceps | Dumbbell / Bench | Beginner | Không |
| seed-ex-dumbbell-rdl | Dumbbell RDL | Hamstrings / Glutes | Dumbbell | Intermediate | Không |
| seed-ex-face-pull | Face Pull | Rear Delts / Upper Back | Cable Machine | Beginner | Không |
| cmtr2zqas0000qr2ajs5ghnm7 | Gánh tạ đòn (Barbell Back Squat) | Cơ đùi trước, Cơ mông | Tạ đòn, Giá gánh tạ | Beginner | Có |
| seed-ex-glute-bridge | Glute Bridge | Glutes / Hamstrings | Mat | Beginner | Không |
| seed-ex-goblet-squat | Goblet Squat | Quadriceps / Glutes | Dumbbell | Beginner | Không |
| seed-ex-good-morning | Good Morning | Hamstrings / Lower Back | Barbell | Intermediate | Không |
| seed-ex-hammer-curl | Hammer Curl | Biceps / Forearms | Dumbbell | Beginner | Không |
| seed-ex-hip-thrust | Hip Thrust | Glutes / Hamstrings | Barbell / Bench | Intermediate | Không |
| seed-ex-incline-dumbbell-press | Incline Dumbbell Press | Upper Chest / Shoulders | Dumbbell / Bench | Intermediate | Không |
| cmtr30wu30001qr2a4qnoyism | Kéo tạ đòn (Deadlift) | Cơ đùi sau, Cơ mông, Cơ lưng dưới | Tạ đòn, Bánh tạ | Intermediate | Có |
| cmtr33mhr0004qr2atchxh71v | Kéo xô máy (Lat Pulldown) | Cơ lưng xô, Cơ tay trước | Máy kéo xô | Beginner | Có |
| seed-ex-kettlebell-swing | Kettlebell Swing | Glutes / Hamstrings / Cardio | Kettlebell | Intermediate | Không |
| seed-ex-lateral-raise | Lateral Raise | Shoulders | Dumbbell | Beginner | Không |
| seed-ex-lat-pulldown | Lat Pulldown | Back / Biceps | Cable Machine | Beginner | Không |
| seed-ex-leg-extension | Leg Extension | Quadriceps | Machine | Beginner | Không |
| seed-ex-leg-press | Leg Press | Quadriceps / Glutes | Machine | Beginner | Không |
| seed-ex-machine-chest-press | Machine Chest Press | Chest / Triceps | Machine | Beginner | Không |
| seed-ex-mountain-climber | Mountain Climber | Core / Cardio | Bodyweight | Beginner | Không |
| seed-ex-overhead-shoulder-press | Overhead Shoulder Press | Shoulders / Triceps | Dumbbell or Barbell | Intermediate | Không |
| seed-ex-plank | Plank | Core | Mat | Beginner | Không |
| cmtr35v9w0007qr2az1sprd0e | Plank | Cơ core (Cơ bụng, Cơ lõi) | Thảm | Beginner | Có |
| seed-ex-pull-up | Pull Up | Back / Biceps | Bodyweight | Intermediate | Không |
| seed-ex-push-up | Push Up | Chest / Triceps | Bodyweight | Beginner | Không |
| seed-ex-reverse-fly | Reverse Fly | Rear Delts / Upper Back | Dumbbell | Beginner | Không |
| seed-ex-rowing-machine | Rowing Machine | Cardio / Back | Rowing Machine | Beginner | Không |
| seed-ex-seated-cable-row | Seated Cable Row | Back / Biceps | Cable Machine | Beginner | Không |
| seed-ex-seated-leg-curl | Seated Leg Curl | Hamstrings | Machine | Beginner | Không |
| seed-ex-standing-calf-raise | Standing Calf Raise | Calves | Machine | Beginner | Không |
| seed-ex-stationary-bike | Stationary Bike | Cardio / Legs | Bike | Beginner | Không |
| seed-ex-step-up | Step Up | Quadriceps / Glutes | Bench | Beginner | Không |
| seed-ex-treadmill-walk | Treadmill Walk | Cardio / Legs | Treadmill | Beginner | Không |
| seed-ex-upright-row | Upright Row | Shoulders / Traps | Barbell | Intermediate | Không |
| seed-ex-walking-lunge | Walking Lunge | Quadriceps / Glutes | Dumbbell | Beginner | Không |

Tất cả 53 bài hiện chưa có hướng dẫn thực hiện và lưu ý an toàn. Chỉ 8 bài có mô tả. Danh sách ID đầy đủ được giữ nguyên để lập manifest ánh xạ nguồn, tránh thay ID đang được WorkoutExercise tham chiếu.

## 4. Dấu hiệu trùng lặp cần PT duyệt
Có một cặp trùng tên chính xác:
- `seed-ex-plank` và `cmtr35v9w0007qr2az1sprd0e`.

Có các nhóm tên/biến thể có khả năng trùng hoặc cùng động tác, chưa tự động gộp:
- Barbell Back Squat / Barbell Squat / Gánh tạ đòn.
- Bench Press / Đẩy ngực ngang.
- Incline Dumbbell Press / Đẩy ngực trên.
- Overhead Shoulder Press / Đẩy vai.
- Deadlift / Kéo tạ đòn.
- Lat Pulldown / Kéo xô máy.
- Dumbbell RDL / Cúi người kéo tạ (Dumbbell RDL).

Cần PT xác nhận đây là cùng bài, khác biến thể hay cần giữ riêng. Không xóa/gộp bất kỳ Exercise nào vì có 63 liên kết WorkoutExercise.

## 5. Giáo án và AI Workout
- Có 4 WorkoutPlan, 14 WorkoutDay, 63 WorkoutExercise; 23/53 Exercise chưa có liên kết giáo án.
- WorkoutPlan lưu mục tiêu, trình độ, số buổi/tuần, thời lượng, thiết bị, sở thích, ghi chú AI; WorkoutDay lưu ngày/buổi, tiêu đề, trọng tâm; WorkoutExercise lưu Exercise ID, thứ tự, sets, reps, duration, rest và note.
- WorkoutPlan chưa có trường trainerId/quan hệ PT. API `workouts.ts` có luồng đọc và tạo giáo án AI; chưa thấy CRUD lịch thủ công hoặc chức năng phân PT/đặt slot trong route này.
- API workout và Member portal đã include ExerciseMedia để hiển thị ảnh/video khi có.
- Member portal có danh sách giáo án, mở hướng dẫn bài tập và in lịch; phần danh sách bài tập dạng card có chỗ hiển thị ảnh nếu media tồn tại. Hiện media rỗng nên UI chỉ hiện placeholder.
- AI Workout lọc bài bằng Rule Engine trước, sau đó thử vector ranking; nếu vector/embedding service không sẵn sàng thì fallback sang Rule Engine. Không gọi endpoint AI trong kiểm kê vì source hiện có thể tạo bảng/index vector khi chạy.

## 6. Media upload và backup
- `ExerciseMedia` hiện chỉ lưu type, url, storageKey, originalName, mimeType, fileSize, sortOrder, createdAt; chưa lưu nguồn, giấy phép, attribution, người tải lên hay trạng thái xác minh.
- Upload local hiện hỗ trợ JPEG/PNG/WebP/GIF và MP4/WebM/MOV; tối đa 8 ảnh (10 MB/ảnh), 2 video (100 MB/video), tổng request dưới 120 MB; kiểm tra signature file.
- Upload lưu vào volume `exercise_media`; hiện volume có 0 file.
- Compose backup mount media volume read-only. `postgres-backup.sh` tạo cả pg_dump và tar.gz media theo cùng timestamp.
- `postgres-restore.sh` hiện chỉ khôi phục PostgreSQL vào database mới; chưa có bước tự khôi phục tar.gz media tương ứng. Cần bổ sung/quy trình restore media và kiểm tra cặp backup cùng timestamp trước nghiệm thu.

## 7. Gói hội viên
Tất cả 7 GymPackage đều có description rỗng. Schema có trường description nhưng API `packages.ts` không trả description và create/update không nhận description. Frontend `app/(protected)/(modules)/packages/page.tsx` dùng CrudModulePage, hiện chỉ có tên, thời hạn, giá, trạng thái; chưa có ảnh bìa, quyền lợi, điều khoản hay trang chi tiết.

| ID | Code | Tên | Thời hạn | Giá (VND) | Trạng thái | Membership |
|---|---|---|---:|---:|---|---:|
| cmtn1p4m40005tb4z4p5zo2pt | PKG-1M | Gói 1 tháng | 30 ngày | 500.000 | ACTIVE | 10 |
| cmtn1p4me0007tb4zgun5vtue | PKG-3M | Gói 3 tháng | 90 ngày | 1.300.000 | ACTIVE | 2 |
| cmtn4qe1b0005t70tcjl81m6y | PKG-0003 | Gói 6 tháng | 180 ngày | 2.500.000 | ACTIVE | 1 |
| cmtn4r91g0007t70tgzbv28pz | PKG-0004 | Gói 1 năm | 360 ngày | 5.000.000 | ACTIVE | 3 |
| cmu6orqwi0001nl01x6vfv0ph | PKG-0005 | Double month | 60 ngày | 700.000 | INACTIVE | 0 |
| cmu8dwqpx0003q401hh0zev19 | PKG-0006 | Happy Sale | 30 ngày | 275.000 | ACTIVE | 1 |
| cmx7p1vzx000001ljv83wytz1 | PKG-0007 | Tập thử cùng Fuira | 3 ngày | 30.000 | ACTIVE | 2 |

Phân quyền hiện tại:
- SUPER_ADMIN có quyền package.read/create/update/delete.
- STAFF chỉ có package.read.
- MEMBER không có quyền package trực tiếp; xem dữ liệu gói liên quan qua Member portal/payment flows.
- Giữ nguyên Membership/Payment, SePay và logic chỉ kích hoạt Membership sau khi thanh toán xác nhận.

## 8. Nguồn dữ liệu sơ bộ
- Free Exercise DB: repo công khai có hơn 800 bài, metadata, nhóm cơ, thiết bị, hướng dẫn từng bước và ảnh. License Unlicense/public domain theo repo; phù hợp làm nguồn nền để đối chiếu và bổ sung ảnh/nội dung. Link: https://github.com/yuhonas/free-exercise-db
- Đã tìm thấy các ứng viên khớp tốt hoặc gần với catalog hiện tại như Barbell Squat, Barbell Bench Press, Barbell Deadlift, Dead Bug, Plank, Cable Crossover/Flyes, Triceps Pushdown, Face Pull, Goblet Squat, Good Morning, Hip Thrust, Incline Dumbbell Press, Leg Extension, Leg Press, Machine Bench Press, Mountain Climbers, Seated Cable Rows, Seated Leg Curl, Standing Calf Raises, Walking Treadmill. Đây là match ứng viên, không phải quyết định gộp/nhập; cần đối chiếu equipment/biến thể và PT duyệt.
- Free Exercise DB cung cấp ảnh/hướng dẫn, không phải thư viện video chuyển động. Video sẽ dùng nguồn license riêng đã xác minh hoặc tự quay.
- wger có thể là nguồn bổ sung; chỉ duyệt từng asset khi xác minh được license/attribution và quyền lưu trữ/nhúng.

## 9. Data contract đề xuất cho các phase sau
1. Giữ nguyên `Exercise.id`, `WorkoutExercise.exerciseId` và các liên kết giáo án. Tạo manifest/mapping riêng giữa source exercise ID và canonical Exercise ID, có confidence, lý do match và người duyệt.
2. Mở rộng `ExerciseMedia` theo hướng có sourceType (UPLOAD/EXTERNAL), sourceName/sourceUrl, licenseName/licenseUrl, attribution, licenseStatus/verifiedAt, uploader; storageKey và file metadata phải hỗ trợ external media một cách nullable có kiểm soát. Chỉ cho phép host embed đã allowlist, không fetch URL tùy ý từ backend.
3. Tách media gói hội viên khỏi ExerciseMedia. GymPackage có cover riêng, mô tả, benefits có cấu trúc và terms; expose qua API. Không ghi đè snapshot giá/điều kiện lịch sử Membership/Payment.
4. Thống nhất embedding 768 chiều theo code hiện tại hoặc đổi đồng bộ code/schema; không duy trì song song hai model vector không dùng. Tạo/rebuild embedding bằng batch có dry-run, log và khả năng retry; Rule Engine vẫn là safety gate.
5. Bổ sung quy trình backup/restore cặp PostgreSQL + exercise_media có cùng timestamp và kiểm thử restore trên bản sao.

## 10. Kết luận Phase 1
- Đã kiểm kê source, schema, API, giao diện, permission, runtime Docker và dữ liệu PostgreSQL chỉ đọc.
- Đã xác định hiện trạng dữ liệu, ứng viên trùng lặp, nguồn dữ liệu sơ bộ, rủi ro embedding và media backup.
- Chưa sửa code, chưa chạy migration, chưa nhập media/dữ liệu, chưa ghi DB.
- Các ứng viên trùng và nội dung an toàn cần PT duyệt trước khi nhập.
