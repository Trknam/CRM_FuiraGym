# Gym CRM — Tiêu chí nghiệm thu

Chỉ đánh dấu hoàn thành sau khi sửa và chạy kiểm tra liên quan thành công.

- [x] **1. Bảo mật thanh toán và gia hạn:** Hội viên không thể tự chuyển giao dịch sang `PAID` hoặc tự gia hạn; nhân viên có quyền phải xác minh và xác nhận. QR không dùng thông tin tài khoản mặc định; secret gia hạn không có giá trị mặc định yếu.
- [x] **2. Tính nhất quán dữ liệu:** Dashboard và Báo cáo dùng chung service tính số liệu; giao dịch mới phải chờ xác nhận, không cho sửa/xóa giao dịch đã thanh toán để làm sai doanh thu; biểu đồ doanh thu dùng ranh giới tháng theo múi giờ Việt Nam.
- [ ] **3. AI Workout:** Đã bổ sung lọc hạn chế tiếng Việt, kiểm thử Rule Engine, tích hợp pgvector/Ollama với fallback minh bạch và nút in kế hoạch. Chưa nghiệm thu vì Ollama chưa chạy và chưa kiểm tra tạo giáo án thật qua Docker.
- [ ] **4. Phân quyền:** Đã chặn hội viên khỏi API danh sách quản trị và Dashboard; giới hạn Staff chỉ thao tác nghiệp vụ cần thiết, chuẩn hóa vai trò chi nhánh cũ về quyền Nhân viên. 3 kiểm thử phân quyền đạt; còn thiếu kiểm thử HTTP trên stack chạy thật.
- [ ] **5. Member portal:** Đã buộc liên kết user-member bằng `memberId`, sửa luồng gia hạn dùng marker `RENEWAL:` để nhân viên xác nhận sẽ gia hạn đúng gói, yêu cầu cấu hình đủ tài khoản nhận tiền và trả QR cho yêu cầu đang chờ. Còn thiếu kiểm thử luồng đầu-cuối với DB.
- [ ] **6. Nghiệm thu chức năng và audit:** Đã bổ sung audit cho thay đổi cài đặt/trung tâm, gói tập, PT, bài tập, cập nhật hồ sơ hội viên và yêu cầu gia hạn. Còn thiếu hồi quy toàn module và xác nhận bản ghi audit trên DB.
- [ ] **7. Docker và dữ liệu:** Đã thêm script khôi phục an toàn vào database mới và tài liệu `docs/docker-backup-restore.md`; Docker Desktop đã khởi động, Compose hợp lệ nhưng stack ứng dụng chưa chạy nên chưa thử backup/restore thực tế.
- [ ] **8. Bàn giao:** Đã bổ sung hướng dẫn backup/restore và ghi giới hạn AI/Docker hiện tại; vẫn cần hoàn thiện hướng dẫn cài đặt/chạy/test, kịch bản demo và xác minh tích hợp thật.

## Giai đoạn 1 — Bảo mật thanh toán và gia hạn

- Chặn endpoint công khai tự xác nhận tiền về hoặc gia hạn gói.
- Ghi nhận thông báo thanh toán; chỉ endpoint có phân quyền của nhân viên được xác nhận giao dịch.
- Khi nhân viên xác nhận giao dịch gia hạn hợp lệ, cập nhật Payment và Membership trong cùng transaction; audit được ghi sau khi transaction thành công.
- Từ chối QR khi chưa cấu hình đủ ngân hàng, số tài khoản và tên chủ tài khoản; không dùng dữ liệu cá nhân hard-code.
- Không dùng secret mặc định; yêu cầu `RENEWAL_SECRET` dài ít nhất 32 ký tự. Sao chép `.env.example` thành `.env` và thay placeholder trước khi dùng tính năng gia hạn.
- Kiểm tra backend/frontend typecheck, production build, Docker Compose config và `git diff --check`.

## Giai đoạn 2 — Tính nhất quán dữ liệu

- Dashboard và Báo cáo cùng gọi `getDashboardMetrics()`, giữ thống nhất cách tính doanh thu, hội viên, check-in và CRM.
- Giao dịch mới luôn tạo ở trạng thái `PENDING`; không cho API tạo giao dịch đã thanh toán bằng cách gửi trạng thái giả.
- Chỉ giao dịch `PENDING` được chỉnh sửa; không cho sửa trạng thái thành `PAID` qua API chỉnh sửa. Phải dùng endpoint xác nhận sau khi kiểm tra tiền về.
- Không cho xác nhận lặp giao dịch đã thanh toán, không cho xóa giao dịch `PAID`, và ẩn nút sửa/xóa không phù hợp trên giao diện.
- Biểu đồ doanh thu 6 tháng được tạo theo tháng Việt Nam thay vì tháng UTC của máy chủ; giới hạn truy vấn đến đầu tháng kế tiếp, không dùng khoảng 32 ngày ước lượng.
- Kiểm tra: `pnpm typecheck`, `pnpm build`, `docker compose config --quiet`, `git diff --check` đều đạt. Docker Desktop Engine hiện chạy nhưng stack chưa khởi động, nên smoke test DB/UI vẫn chưa thực hiện.
