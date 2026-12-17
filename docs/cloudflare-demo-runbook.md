# Khởi động website Gym CRM để demo sau khi tắt máy

> Áp dụng cho kiến trúc demo hiện tại: frontend chạy trên Cloudflare Worker `fuiragym-web` tại `https://fuiragym.site`; backend Express và PostgreSQL/Valkey chạy local bằng Docker; Cloudflare Quick Tunnel công khai backend qua URL `*.trycloudflare.com`.

## Điều cần nhớ

- **Không cần build lại frontend hoặc deploy Worker mỗi lần bật máy.** Frontend đã được deploy lên Cloudflare.
- Quick Tunnel là URL tạm thời; mỗi lần tạo tunnel mới có thể nhận URL khác. Khi URL thay đổi, phải cập nhật biến Production `BACKEND_PUBLIC_URL` của Worker `fuiragym-web`.
- Máy tính, Docker và cửa sổ chạy `cloudflared` phải tiếp tục hoạt động trong buổi demo.
- Không chạy `docker compose down -v`, không reset database và không xóa Docker volumes.

## A. Khởi động sau khi tắt máy

### 1. Mở Docker và khởi động các service

Mở PowerShell tại thư mục gốc dự án:

```powershell
cd D:\IT\TtapTnghiep\Code\gym-crm-nextjs-docker-clean
docker compose up -d
docker compose ps
```

Đợi các service cần thiết ở trạng thái chạy/healthy, đặc biệt là backend và PostgreSQL.

### 2. Kiểm tra backend local

Trong PowerShell:

```powershell
Invoke-RestMethod http://localhost:4000/health
```

Kết quả mong đợi:

```text
status service
------ -------
ok     gym-crm-backend
```

Nếu chưa có kết quả OK, chưa chuyển sang bước tunnel; kiểm tra `docker compose ps` và log backend.

### 3. Mở Quick Tunnel

Mở **một cửa sổ PowerShell riêng** và chạy:

```powershell
cloudflared tunnel --url http://localhost:4000
```

Đợi log hiển thị URL dạng:

```text
https://<ten-ngau-nhien>.trycloudflare.com
```

Ghi lại URL mới. **Không đóng cửa sổ PowerShell này** trong lúc demo. Không dùng lại URL của phiên tunnel cũ nếu tunnel đã dừng.

### 4. Kiểm tra tunnel

Thay URL bên dưới bằng URL vừa được cấp:

```powershell
Invoke-RestMethod https://<ten-ngau-nhien>.trycloudflare.com/health
```

Phải nhận được trạng thái `ok` và service `gym-crm-backend`.

### 5. Cập nhật URL backend trên Cloudflare khi URL tunnel thay đổi

Vào Cloudflare Dashboard:

1. Mở **Workers & Pages** → Worker **`fuiragym-web`**.
2. Mở **Settings** → **Variables and Secrets**.
3. Trong **Production**, tìm biến `BACKEND_PUBLIC_URL`.
4. Đổi giá trị thành đúng origin tunnel mới, ví dụ `https://<ten-ngau-nhien>.trycloudflare.com`.
5. Không thêm `/health`, `/api` hoặc dấu gạch chéo cuối URL.
6. Lưu thay đổi và thực hiện **Deploy/Save and Deploy** nếu Dashboard yêu cầu.

Chỉ thay biến `BACKEND_PUBLIC_URL` của Worker frontend. Không sửa Worker `fuiragym-api`, `DATABASE_URL`, cấu hình database hoặc domain.

### 6. Mở website và kiểm tra

Mở [https://fuiragym.site](https://fuiragym.site), nhấn `Ctrl + Shift + R` hoặc dùng cửa sổ ẩn danh, sau đó đăng nhập và thử các chức năng cần demo.

## B. Khi kết thúc buổi demo

- Nhấn `Ctrl + C` trong cửa sổ Quick Tunnel để dừng tunnel.
- Có thể tắt máy sau khi kết thúc. Không cần xóa container hoặc volume.
- Nếu chỉ muốn dừng các container mà không xóa chúng, dùng `docker compose stop` tại thư mục dự án.
- **Không dùng `docker compose down -v`** vì tùy chọn `-v` có thể xóa volumes chứa dữ liệu PostgreSQL.

## C. Những việc không cần làm mỗi lần bật máy

| Công việc | Có cần không? |
|---|---|
| Build Next.js/OpenNext lại | Không |
| Deploy lại frontend Worker | Không, trừ khi thay đổi source frontend hoặc cấu hình cần triển khai |
| Cài lại pnpm/dependencies | Không |
| Khởi tạo hoặc reset database | Không |
| Chạy `docker compose up -d` | Có |
| Mở Quick Tunnel | Có |
| Cập nhật `BACKEND_PUBLIC_URL` | Có, nếu URL tunnel mới khác URL đang lưu trên Worker |

## D. Xử lý nhanh khi không truy cập được

1. Backend local lỗi: kiểm tra `docker compose ps`, sau đó xem log bằng `docker compose logs --tail 100 backend` (nếu service có tên `backend`; nếu tên khác, dùng tên service hiển thị trong `docker compose ps`).
2. Tunnel không truy cập được: xác nhận cửa sổ `cloudflared` vẫn chạy và URL đang dùng là URL mới nhất.
3. Tunnel health OK nhưng website báo lỗi API: kiểm tra lại biến Production `BACKEND_PUBLIC_URL` của Worker `fuiragym-web`, rồi lưu/deploy thay đổi.
4. Không khắc phục bằng cách reset database, xóa volumes hoặc deploy lại toàn bộ stack.

## Thông tin triển khai hiện tại (17/12/2026)

- Frontend Worker: `fuiragym-web`.
- Website: `https://fuiragym.site`.
- Backend local: `http://localhost:4000`.
- Health endpoint: `/health`.
- Backend public origin: Quick Tunnel `*.trycloudflare.com` (URL thay đổi theo phiên).
- Frontend OpenNext build và Worker deployment đã hoàn tất; không cần chạy lại cho quy trình khởi động thông thường.
