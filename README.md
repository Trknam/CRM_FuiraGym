# GymCRM

Frontend base cho đề tài **CRM phòng Gym + AI Workout Planner**.

## Chạy bằng Docker

```bash
docker compose up --build
```

Mở `http://localhost:3000`.

Dừng:

```bash
docker compose down
```

## Chạy không dùng Docker

```bash
npm install
npm run dev
```

## Kiến trúc

- `app/`: routing và root layout
- `components/layout/`: Sidebar, Header, AppShell
- `components/ui/`: component UI dùng chung
- `components/dashboard/`: các phần riêng của Dashboard
- `components/ai-workout/`: luồng AI Workout
- `components/modules/`: khung dùng chung cho module CRUD
- `types/`: dành cho model TypeScript
- `lib/`: dành cho utility, API client, constants
- `data/`: mock data giai đoạn frontend

Hiện tại dữ liệu vẫn là mock. PostgreSQL, API, authentication/RBAC và AI service sẽ được nối ở các bước sau.

chạy lâu thì dùng: start_process tool
chạy nhanh thì dùng: run_command tool

## Ghi công dữ liệu bài tập

Exercise data by [RepDB](https://repdb.co). Nội dung sử dụng theo [RepDB Free Tier License](https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md); chỉ sử dụng trong ứng dụng, không phân phối lại dataset độc lập.

Exercise video by [Your Move](https://ymove.app/free-exercise-videos). Bộ video miễn phí hiện hành yêu cầu ghi công và không được bán/phân phối lại như thư viện video độc lập. Video Wikimedia Commons được ghi công và giữ license riêng theo từng file trong `ExerciseMedia`.

## Chạy website demo trên Cloudflare

Frontend đã được deploy tại `https://fuiragym.site`; backend chạy local bằng Docker và được public tạm thời qua Cloudflare Quick Tunnel. Khi bật máy lại, không cần build/deploy frontend mỗi lần: khởi động Docker, mở Quick Tunnel, cập nhật biến Production `BACKEND_PUBLIC_URL` trên Worker `fuiragym-web` nếu URL tunnel thay đổi. Xem hướng dẫn từng bước tại [docs/cloudflare-demo-runbook.md](docs/cloudflare-demo-runbook.md).

## Ghi nhớ: cập nhật kho ảnh/video bài tập

Mở PowerShell tại thư mục gốc project và chạy:

```powershell
# Cập nhật bảng Exercise ↔ ảnh/media đang có trong PostgreSQL và Docker
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-exercise-media-index.ps1

# Cập nhật danh mục video đã tải về (CC0 / CC BY / YMove) và đối chiếu với Exercise hiện tại
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-exercise-video-catalog.ps1
```

Hai lệnh trên chỉ đọc dữ liệu và sinh CSV trong `data/exercise-catalog/`; không tự nhập bài tập, không sửa PostgreSQL và không ghi vào Docker volume. Xem hướng dẫn chi tiết tại [data/exercise-catalog/README.md](data/exercise-catalog/README.md).

Importer riêng `scripts/import-exercise-video-library.cjs` có chế độ dry-run mặc định; chỉ dùng `--apply` sau khi backup cả PostgreSQL và `exercise_media`. Bộ 87 video đã được import trong lần cập nhật 06/12/2026; importer có dry-run kiểm tra sourceName + originalName và bỏ qua media đã tồn tại.