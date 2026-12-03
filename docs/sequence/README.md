# Sequence diagrams - FuiraGym

Bộ sequence đã được audit theo code hiện tại trong `apps/backend/src/routes`, `apps/backend/src/services`, `apps/backend/src/auth`, Prisma schema và frontend.

## Bộ biểu đồ

1. `01-dang-nhap.puml` — đăng nhập, kiểm tra trạng thái tài khoản và tạo session.
2. `02-dang-ky-duyet-tai-khoan.puml` — đăng ký, PENDING, thông báo và admin duyệt.
3. `03-quan-ly-hoi-vien-va-audit.puml` — CRUD hội viên, membership, cache, audit và notification.
4. `04-checkin-qr.puml` — QR, kiểm tra membership và ghi check-in.
5. `05-thanh-toan.puml` — tạo giao dịch, QR, xác nhận PAID và audit.
6. `06-lead-crm.puml` — Lead và hoạt động chăm sóc CRM.
7. `07-ai-workout.puml` — Rule Engine, Exercise catalog, Gemini, validate và lưu workout.
8. `08-gia-han-cong-khai.puml` — gia hạn từ email, QR 7 phút và mô phỏng xác nhận thanh toán.
9. `09-dashboard-bao-cao-audit.puml` — Dashboard, Reports, cache và tra cứu AuditLog.
10. `10-kien-truc-audit.puml` — sequence kiến trúc tổng quát, đồng thời sử dụng các kiểu participant còn lại trong mẫu.
11. `00-shape-catalog.puml` — phụ lục hiển thị toàn bộ 26 khối trong hình mẫu.

Tất cả biểu đồ sequence đều dùng `!theme plain` và `autonumber`.

## Kết quả audit cần lưu ý

- Hệ thống hiện vận hành **một cơ sở**; branch vẫn tồn tại trong DB/route để tương thích dữ liệu, còn `getAccessibleBranchIds()` giới hạn về cơ sở chính.
- `BRANCH_MANAGER` vẫn có trong enum/quyền, nhưng route quản lý tài khoản hiện chỉ quản lý `SUPER_ADMIN` và `STAFF`.
- AI Workout hiện gọi **Gemini API**; Rule Engine lọc bài tập trước khi gửi catalog cho AI. Route workout hiện không gọi Ollama.
- Gia hạn công khai có cửa sổ thanh toán **7 phút**. Nút `Tôi đã thanh toán` hiện mô phỏng xác nhận tiền về; code có ghi chú TODO cho webhook ngân hàng thật.
- `recordActivity()` ghi `AuditLog` và notification theo cơ chế best-effort: lỗi audit/notification được bắt lại và không làm fail nghiệp vụ chính.
- Một số CRUD có mức độ ghi audit khác nhau; nếu dùng bộ này cho báo cáo tốt nghiệp, nên mô tả Audit là cơ chế theo dõi thao tác đã triển khai ở các nghiệp vụ chính, không khẳng định mọi endpoint đều audit giống nhau.
- Sequence là tài liệu phân tích thiết kế, không phải source code chạy runtime.
