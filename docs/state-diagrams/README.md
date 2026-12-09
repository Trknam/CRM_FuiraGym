# State Diagrams – FuiraGym

Bộ biểu đồ trạng thái được đối chiếu với Prisma schema và các route/service trong `apps/backend/src`. Đây là mô hình các trạng thái nghiệp vụ đã tồn tại, không phải danh sách trạng thái đề xuất.

## Danh sách biểu đồ

1. `00-state-notation-catalog.puml` – phụ lục các cấu trúc State Diagram của PlantUML: initial/final, state lồng nhau, composite, choice, fork/join, vùng đồng thời, frame và note.
2. `01-account-approval.puml` – phê duyệt tài khoản công khai và tài khoản Admin tạo trực tiếp; phân biệt `approvalStatus` với cờ `isActive`.
3. `02-member-lifecycle.puml` – trạng thái hội viên, khóa/tạm nghỉ và quy tắc hết hạn quá 7 ngày.
4. `03-membership-lifecycle.puml` – trạng thái gói đăng ký của hội viên, hết hạn, hủy và gia hạn.
5. `04-payment-lifecycle.puml` – giao dịch PENDING/PAID/CANCELLED và nhánh đối soát SePay.
6. `05-checkin-lifecycle.puml` – bản ghi check-in VALID/REJECTED.
7. `06-lead-lifecycle.puml` – Lead và thao tác chuyển đổi thành Member.
8. `07-exercise-media-rights.puml` – khai báo và xác minh quyền sử dụng ảnh/video bài tập.
9. `08-package-availability.puml` – gói tập đang bán/tạm dừng.
10. `09-crm-activity.puml` – hoạt động chăm sóc CRM PENDING/DONE.

Tất cả file sử dụng `!theme plain`. Các chuyển trạng thái được đánh số trực tiếp trong nhãn mũi tên để giữ thứ tự đọc.

## Lưu ý về `autonumber`

PlantUML hỗ trợ `autonumber` cho Sequence Diagram (đánh số message), không có cú pháp autonumber chính thức cho State Diagram. Chèn dòng `autonumber` vào State Diagram có thể làm file không render được. Vì vậy bộ State Diagram dùng số thứ tự `01.`, `02.`, … trong nhãn transition; không giả lập một chỉ thị PlantUML không được hỗ trợ.

Tài liệu cú pháp: https://plantuml.com/state-diagram và https://plantuml.com/sequence-diagram

Kiểm tra tại workspace: đã kiểm tra đủ cặp `@startuml`/`@enduml` và `!theme plain` cho 10 file `.puml`; `git diff --check` đạt. Workspace hiện không có lệnh PlantUML CLI, vì vậy chưa xác nhận render ảnh bằng PlantUML engine.

## Kết quả audit và phạm vi mô hình

- `User.approvalStatus`: PENDING/ACTIVE/REJECTED. Đăng ký công khai tạo PENDING và `isActive=false`; Admin tạo tài khoản trực tiếp với ACTIVE. Duyệt/từ chối cập nhật cả approvalStatus và isActive. `isActive` vẫn là cờ truy cập độc lập; đăng nhập cần tài khoản ACTIVE và được bật.
- `Member.status`: ACTIVE/INACTIVE/BLOCKED. Service `syncMemberLifecycle` chuyển hội viên sang INACTIVE nếu không còn Membership ACTIVE và gói cuối đã hết hạn quá 7 ngày; đăng ký gói mới có thể kích hoạt lại Member. Không check-in 5 ngày chỉ gửi email nhắc nhở, không tự đổi status.
- `Membership.status`: ACTIVE/EXPIRED/CANCELLED. `endDate` điều khiển đồng bộ ACTIVE/EXPIRED; sau grace period 7 ngày service chuyển các Membership EXPIRED sang CANCELLED. Xác nhận gia hạn có thể đặt Membership về ACTIVE.
- `Payment.status`: chỉ có PENDING/PAID/CANCELLED trong Prisma. `EXPIRED` trong kết quả đối soát là kết quả nghiệp vụ, không phải giá trị enum được lưu. Giao dịch PAID được bảo vệ khỏi sửa/xóa thông thường.
- `CheckIn.status`: VALID/REJECTED. Luồng tạo check-in thành công tạo VALID; luồng tạo hiện tại không tạo bản ghi REJECTED cho lần quét không đủ điều kiện. REJECTED có thể được chọn khi cập nhật bản ghi.
- `Lead.status`: NEW/POTENTIAL/CONVERTED/UNQUALIFIED. Thao tác convert tạo Member và Membership trong transaction; endpoint update Lead vẫn cho phép sửa status, nên CONVERTED không phải trạng thái bất biến.
- `ExerciseMedia.rightsStatus`: UNVERIFIED/DECLARED/VERIFIED/REJECTED. DECLARED là khai báo của người tải lên, không đồng nghĩa VERIFIED. Thay đổi metadata quyền sử dụng reset về UNVERIFIED.
- `GymPackage.status`: ACTIVE/INACTIVE. DELETE API là xóa mềm bằng cách chuyển INACTIVE; gói INACTIVE không được chọn cho Membership mới và không tự hủy Membership cũ.
- `CrmActivity.status`: PENDING/DONE; có thể cập nhật qua lại.
- `WorkoutPlan`, `WorkoutDay`, `WorkoutExercise`, `AuditLog` không có trường status trong Prisma. Không tạo State Diagram riêng cho các entity này để tránh tự thêm trạng thái không có trong hệ thống. AuditLog là bản ghi sự kiện, không phải đối tượng có vòng đời status.

## Lưu ý audit

Các biểu đồ mô tả vòng đời theo route/service đã đọc. Một số trạng thái có thể được Admin/Staff cập nhật trực tiếp qua API; các mũi tên này là thao tác sửa dữ liệu, không phải workflow bắt buộc. Không khẳng định mọi endpoint đều ghi AuditLog: `recordActivity()`/`recordSystemActivity()` có cơ chế best-effort và tự bắt lỗi, nên lỗi ghi log không làm thất bại nghiệp vụ chính. API đọc Audit (`routes/audit.ts`) chỉ cho `SUPER_ADMIN` và trả về tối đa 100 bản ghi mới nhất.

## Đối chiếu mã nguồn

| Biểu đồ | Nguồn chính |
|---|---|
| Tài khoản | `prisma/schema.prisma`, `routes/auth.ts`, `routes/users.ts` |
| Hội viên | `prisma/schema.prisma`, `routes/members.ts`, `services/member-lifecycle.ts` |
| Membership | `prisma/schema.prisma`, `routes/members.ts`, `services/renewal-payment.ts` |
| Payment | `prisma/schema.prisma`, `routes/payments.ts`, `routes/public-renewal.ts`, `services/sepay-reconciliation.ts` |
| Check-in | `prisma/schema.prisma`, `routes/checkins.ts` |
| Lead | `prisma/schema.prisma`, `routes/leads.ts` |
| Exercise media | `prisma/schema.prisma`, `routes/exercises.ts` |
| Gói tập | `prisma/schema.prisma`, `routes/packages.ts` |
| CRM activity | `prisma/schema.prisma`, `routes/crm.ts` |
| Audit log | `prisma/schema.prisma`, `services/activity.ts`, `routes/audit.ts` |

Bộ 26 participant/block minh họa theo hình mẫu vẫn được giữ tại `docs/sequence/00-shape-catalog.puml`; đó là bộ ký hiệu của Sequence Diagram, không phải các state node hợp lệ để đưa nguyên xi vào State Diagram.
