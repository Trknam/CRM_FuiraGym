# Nhắc gia hạn gói tập và theo dõi nguồn Lead

## Nhắc gói tập sắp hết hạn

- Tác vụ nền chạy khi backend khởi động và lặp lại mỗi 24 giờ (trừ khi `RUN_BACKGROUND_JOBS=false`).
- Chỉ xét membership đang ACTIVE, đã bắt đầu, chưa hết hạn, kết thúc trong 7 ngày tới và vượt qua cùng quy tắc đủ điều kiện membership dùng cho check-in.
- Email gửi qua Resend nếu có `RESEND_API_KEY` và `EMAIL_FROM`.
- SMS gửi qua Twilio nếu hội viên đã chủ động bật đồng ý nhận SMS và có đủ `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`. Số điện thoại Việt Nam được chuẩn hóa sang E.164 (+84).
- Nếu hội viên có tài khoản Member Portal, hệ thống cũng tạo thông báo trong ứng dụng.
- Trạng thái gửi Email và SMS được theo dõi riêng. Kênh lỗi sẽ được thử lại ở lần chạy sau; kênh đã gửi thành công không gửi lặp.
- `RENEWAL_SECRET` phải có ít nhất 32 ký tự để tạo liên kết gia hạn có chữ ký; `PUBLIC_APP_URL` phải trỏ tới frontend đang triển khai.

### Cấu hình môi trường

```dotenv
PUBLIC_APP_URL=https://your-frontend-domain
RENEWAL_SECRET=<random-secret-at-least-32-characters>
RESEND_API_KEY=<resend-api-key>
EMAIL_FROM=FuiraGym <noreply@your-verified-domain>
TWILIO_ACCOUNT_SID=<twilio-account-sid>
TWILIO_AUTH_TOKEN=<twilio-auth-token>
TWILIO_FROM_NUMBER=+1xxxxxxxxxx
RUN_BACKGROUND_JOBS=true
```

Không đưa các giá trị bí mật vào Git hoặc frontend. Domain gửi Email phải được xác minh với Resend; Twilio phải được phép gửi SMS tới Việt Nam và số gửi phải hợp lệ theo cấu hình tài khoản. Chỉ gửi SMS khi hội viên bật tùy chọn đồng ý trong phần Thông tin cá nhân; mặc định hội viên cũ và mới đều chưa đồng ý.

## Lead và chuyển thành hội viên

- Mỗi Lead mới phải có nguồn: Facebook, TikTok, Website, Google, Zalo, Giới thiệu, Đến trực tiếp, Điện thoại, Sự kiện hoặc Khác.
- Có thể lưu chi tiết nguồn/người giới thiệu và tên chiến dịch quảng cáo/nội dung.
- Không cho phép tự đặt trạng thái Đã chuyển đổi bằng biểu mẫu thông thường.
- Thao tác Chuyển thành hội viên tạo hồ sơ Member và cập nhật Lead trong cùng transaction; đồng thời tạo hoạt động CRM lưu dấu chuyển đổi.
- Lead gốc không bị xóa. Member liên kết ngược về Lead để xem nguồn ban đầu.
- Chuyển đổi không tự đăng ký gói tập, không tạo hóa đơn và không ghi nhận thanh toán. Nhân viên thực hiện quy trình bán/kích hoạt gói riêng.
- Lead đã chuyển đổi không thể bị xóa hoặc đổi số điện thoại liên kết.

## Triển khai và nghiệm thu

Migration `20261218000100_lead_attribution_and_renewal_channels` cần được backup, kiểm tra và áp dụng trước khi deploy backend mới. Không áp dụng migration trên dữ liệu thật nếu chưa có bản backup và kế hoạch rollback.

Kiểm thử hiện tại chỉ xác minh logic, chuẩn hóa số điện thoại và API qua mock. Chưa gửi Email/SMS thật; cần cấu hình provider và gửi thử tới địa chỉ/số điện thoại do người quản trị kiểm soát trước khi bật cho hội viên.