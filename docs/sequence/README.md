# Sequence diagrams - FuiraGym

Bộ Sequence Diagram được rà soát và cập nhật theo luồng backend hiện tại trong `apps/backend/src/routes`, `apps/backend/src/services`, `apps/backend/src/auth` và Prisma.

## Danh sách biểu đồ

| File | Nghiệp vụ |
|---|---|
| `01-dang-nhap.puml` | Đăng nhập, kiểm tra trạng thái tài khoản, tạo và hủy phiên đăng nhập |
| `02-dang-ky-duyet-tai-khoan.puml` | Hội viên đăng ký tài khoản, tạo hồ sơ liên kết và Admin phê duyệt / từ chối |
| `03-quan-ly-hoi-vien-va-audit.puml` | Tạo, cập nhật, tìm kiếm hồ sơ hội viên; đồng bộ tài khoản và xem lịch sử |
| `04-checkin-qr.puml` | Admin/Staff tạo QR, Staff quét QR, kiểm tra Membership và ghi nhận check-in |
| `05-thanh-toan.puml` | Tạo giao dịch, thanh toán tiền mặt, QR chuyển khoản và đối soát SePay |
| `06-lead-crm.puml` | Quản lý Lead, lịch follow-up, hoạt động chăm sóc và chuyển Lead thành hội viên |
| `07-ai-workout.puml` | Rule Engine, tìm kiếm vector tùy chọn, AI sinh giáo án, kiểm tra và lưu kế hoạch |
| `08-gia-han-cong-khai.puml` | Gia hạn qua token, QR 7 phút, hội viên báo đã thanh toán và nhân viên xác minh |
| `09-dashboard-bao-cao-audit.puml` | Dashboard, báo cáo và tra cứu AuditLog theo quyền |
| `10-kien-truc-audit.puml`, `10b-*.puml`, `10c-*.puml` | Tiếp nhận request, xác thực quyền; xử lý service, cache; tích hợp AI, SePay và Audit |
| `11-quan-ly-tai-khoan-phan-quyen.puml`, `11b-*.puml`, `11c-*.puml`, `11d-*.puml` | Xem danh sách, tạo tài khoản, cập nhật / duyệt và khóa tài khoản |
| `12-quan-ly-goi-tap.puml`, `12b-*.puml`, `12c-*.puml` | Xem danh sách, tạo, cập nhật và ngừng kinh doanh gói tập |
| `13-quan-ly-bai-tap-media.puml`, `13b-*.puml`, `13c-*.puml`, `13d-*.puml` | Tạo bài tập, tải media nội bộ, khai báo / xác minh media ngoài và hội viên xem nội dung |
| `14-member-portal.puml`, `14b-*.puml` đến `14f-*.puml` | Đăng nhập, tổng quan / gói tập, thông tin PT, thanh toán, check-in / lịch tập và cập nhật hồ sơ |
| `00-shape-catalog.puml` | Phụ lục tham chiếu các kiểu khối PlantUML |

Các biểu đồ nghiệp vụ từ `01` đến `14` sử dụng `!theme plain` và `autonumber`. File `00-shape-catalog.puml` chỉ là phụ lục minh họa các kiểu khối.

## Các quy tắc nghiệp vụ đã phản ánh

- Hệ thống có ba vai trò nghiệp vụ: Admin, Staff và Hội viên. Phạm vi vận hành của đồ án là một cơ sở.
- Đăng ký công khai tạo tài khoản role MEMBER ở trạng thái PENDING, isActive=false và tạo hồ sơ Member liên kết; Admin mới có quyền duyệt hoặc từ chối.
- Admin quản lý tài khoản; tài khoản tạo trực tiếp từ màn hình quản trị được kích hoạt theo luồng quản trị. Khóa tài khoản là cập nhật isActive=false, không phải xóa vật lý.
- Hội viên chỉ cập nhật hồ sơ cá nhân và chỉ được xem dữ liệu, lịch sử, giáo án thuộc tài khoản của mình.
- Check-in QR được Admin/Staff tạo cho hồ sơ hội viên. Khi quét, backend kiểm tra hội viên ACTIVE và Membership còn hiệu lực, sau đó xoay QR và ghi CheckIn trong transaction.
- Giao dịch chuyển khoản sử dụng mã SePay và QR VietQR. Backend đối soát mã, số tiền, tài khoản nhận và thời điểm; không tự xác nhận khi chưa có giao dịch khớp.
- Gia hạn công khai có thời hạn QR 7 phút. Nút "Tôi đã thanh toán" chỉ ghi nhận MEMBER_REPORTED_PAID và thông báo; nhân viên phải xác minh giao dịch trước khi gói được gia hạn. Webhook ngân hàng thật vẫn là phần tích hợp dự kiến.
- AI Workout lọc bài tập bằng Rule Engine trước. pgvector/embedding chỉ hỗ trợ xếp hạng; khi không khả dụng, hệ thống tiếp tục bằng Rule Engine. AI Provider được cấu hình qua môi trường (Gemini hoặc Ollama). Kế hoạch chỉ được lưu sau khi kết quả vượt qua kiểm tra.
- Media tải lên nội bộ được ghi nhận DECLARED; media từ nguồn bên ngoài bắt đầu UNVERIFIED. Quyền xác minh media bên ngoài thuộc Admin qua permission settings.update.
- AuditLog và Notification được ghi ở các luồng có triển khai; một số thao tác dùng cơ chế best-effort. Không mô tả rằng mọi endpoint đều ghi audit giống nhau.
- Dashboard và Reports sử dụng Valkey Cache; Audit API hiện giới hạn cho Admin (SUPER_ADMIN).

## Phạm vi và lưu ý

- Sequence Diagram mô tả các luồng nghiệp vụ chính đã đối chiếu với backend; không thay thế tài liệu API hoặc toàn bộ các trường hợp lỗi kỹ thuật.
- `10-kien-truc-audit.puml` là sơ đồ tuần tự tổng quát về kiến trúc xử lý request, không phải một nghiệp vụ độc lập.
- `CARD` có trong enum/phương thức thanh toán, nhưng chưa mô tả cổng xử lý thẻ vì chưa xác định tích hợp payment gateway thẻ trong luồng backend.
- Các sơ đồ mô tả source code hiện tại; thay đổi code nghiệp vụ cần được đối chiếu và cập nhật lại sơ đồ tương ứng.
