# Authenticator: mọi mã 2FA ở một chỗ

Ngày: 2026-12-10. Trạng thái: đã duyệt thiết kế (chủ dự án).

## Mục tiêu

Dùng One Last Key thay cho app authenticator: xem và sao chép mọi mã 2FA đang chạy ở một màn hình, thêm mục chỉ có mã 2FA, và chuyển sang từ Google Authenticator. Không thay đổi server: mã tính trong trình duyệt/service worker, khóa 2FA vẫn nằm trong mục đã mã hóa.

## 1. Màn hình Authenticator (web)

- Mục "Authenticator" trên thanh bên, đường dẫn `/authenticator`, kèm số mục có khóa 2FA.
- Lưới thẻ: biểu tượng, tên, tên đăng nhập, mã (6 hoặc 8 số), vòng đếm ngược; còn ≤ 5 giây thì hiện thêm mã kế tiếp.
- Bấm mã để sao chép; nút mở mục trong kho; ô tìm theo tên, tên đăng nhập, trang web.
- Bỏ mục trong thùng rác và đã lưu trữ. Khóa hỏng: thẻ báo lỗi, phần còn lại vẫn chạy.
- Thứ tự: yêu thích trước, rồi theo tên.

## 2. Mục chỉ có mã 2FA

- Nút "Thêm mã 2FA" trên màn hình Authenticator mở form tài khoản đăng nhập ở chế độ gọn: tên, khóa 2FA (gõ, chọn ảnh QR, dán ảnh QR), tên đăng nhập; mật khẩu và địa chỉ trang nằm sau "Thêm trường khác".
- Lưu thành tài khoản đăng nhập bình thường (không có loại mục mới); tên để trống thì lấy nhà phát hành trong khóa otpauth.

## 3. Nhập từ Google Authenticator

- Cài đặt → Nhập dữ liệu: nút "Nhập từ Google Authenticator", chọn một hoặc nhiều ảnh QR "Chuyển tài khoản" (`otpauth-migration://offline?data=…`). Ảnh giải mã trong trình duyệt.
- `packages/core`: `parseGoogleMigration(uri)` đọc protobuf (secret, name, issuer, algorithm SHA1/256/512, digits 6/8, type TOTP/HOTP); HOTP bị bỏ qua và đếm. Mỗi khóa → một `ImportedLogin` (tên = issuer hoặc phần trước ":" của name, username = phần còn lại, `totp` = URI otpauth://totp).
- Đi qua luồng xem trước → nhập hiện có (nguồn `google-authenticator`).

## 4. Tab Authenticator (popup extension)

- Tab đồng hồ trước tab tạo mật khẩu; danh sách mục có khóa 2FA với mã và đếm ngược, lọc theo ô tìm.
- Bấm một dòng: sao chép mã (tự xóa sau 30 giây); Enter: điền vào trang nếu mục khớp trang, không thì sao chép.
- Service worker tính mã (`totpFor`), popup không nhận khóa.

## Kiểm thử

- Core: parser với payload tự tạo (nhiều khóa, SHA256/8 số, HOTP bị bỏ qua, dữ liệu hỏng).
- Web: danh sách mã (lọc, bỏ thùng rác/lưu trữ, khóa hỏng), route, form gọn.
- Extension: danh sách mã của service worker.
- E2E: nhập ảnh QR mẫu → thấy mã trên màn hình Authenticator → cùng mã trong tab popup.

Ngoài phạm vi: quét bằng camera, xuất sang Google Authenticator.
