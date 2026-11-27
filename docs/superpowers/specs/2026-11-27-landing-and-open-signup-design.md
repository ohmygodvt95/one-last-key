# Landing page, đăng nhập Google một chạm và mở dịch vụ cho mọi người — Thiết kế

## Ý định

Chủ server muốn mở My Password cho **bất kỳ ai có tài khoản Google**. Người lạ ghé địa chỉ gốc phải hiểu ứng dụng làm được gì, tin rằng dữ liệu của họ an toàn, rồi bấm một nút để bắt đầu dùng (không cần tạo tài khoản). Trang đăng nhập Keycloak đã có theme riêng nhưng hiển thị lỗi trên máy tính.

## Mục tiêu

1. **Landing page** ở `/` cho người chưa đăng nhập: câu chính, nút "Đăng nhập bằng Google", tính năng chính, giải thích zero-knowledge, cảnh báo quên master password, link cài extension, link điều khoản. Người đã đăng nhập vào thẳng kho như hiện nay.
2. **Đăng nhập Google một chạm:** khi server bật Google, nút trên landing chuyển thẳng sang Google (Keycloak `kc_idp_hint=google`), không qua form của Keycloak.
3. **Sửa theme Keycloak:** khung đăng nhập bị co còn ~250px trên màn hình rộng (tiêu đề vỡ 4 dòng). Phải đúng 28rem trên máy tính, sáng/tối, và vẫn đúng trên điện thoại.
4. **Giới hạn mỗi người** `MAX_ITEMS_PER_USER` (mặc định 5000, `0` = không giới hạn): tạo mục mới vượt mức → `403 item_limit`; web hiện thông báo rõ (form và nhập dữ liệu).
5. **Trang điều khoản & quyền riêng tư** ở `/privacy` (vi/en), mở được dù đã đăng nhập hay chưa.
6. **`mp setup --open`:** ghi `OPEN_SIGNUP=true`, không cảnh báo thiếu `ALLOWED_EMAILS`; `--email` sau đó tắt chế độ mở.

## Không làm

- Không thêm router; `/privacy` được nhận theo `location.pathname` (Caddy đã trả `index.html` cho mọi đường dẫn).
- Không đổi luồng đăng nhập của extension (vẫn qua trang Keycloak — vì vậy theme vẫn phải đúng).
- Không thu phí, không giới hạn dung lượng theo byte (64 KiB/mục × số mục đã đủ chặn).
- Không tắt đăng nhập bằng mật khẩu Keycloak (người dùng do `mp add-user` tạo vẫn cần).

## Anti-goal

- Landing tải script/phông/ảnh bên ngoài (CSP hiện tại cấm, và lộ người truy cập cho bên thứ ba).
- Hứa hẹn sai: không nói "khôi phục được mật khẩu", không hứa uptime.

## Ràng buộc

- Zero-knowledge giữ nguyên. Giới hạn đếm trên server theo số dòng `vault_items` chưa purge của người dùng (server biết số mục, không biết nội dung — đã như vậy).
- Kiểm tra giới hạn nằm trong cùng transaction đã khóa hàng user (`bumpRevision`) để hai lần tạo đồng thời không vượt mức.
- Mục nằm trong thùng rác vẫn tính (chiếm chỗ tới khi bị purge sau 30 ngày); sửa mục có sẵn luôn được phép kể cả khi đã đầy.
- Giao diện dùng Tailwind/Radix sẵn có, vi + en, sáng/tối, rộng 360px trở lên không cuộn ngang.

## Cách làm (đã chọn)

| Phần | Các hướng đã cân nhắc | Chọn |
|---|---|---|
| Landing | (a) màn hình trong app React (thay `LoginScreen` khi `signedOut`); (b) file HTML tĩnh riêng do Caddy phục vụ | (a): dùng chung i18n, theme sáng/tối, nút đăng nhập gọi thẳng OIDC; (b) phải nhân đôi bản dịch và theme |
| Google một chạm | (a) server báo `googleLogin` trong `/api/v1/config`, web thêm `extraQueryParams: { kc_idp_hint: 'google' }`; (b) đặt Google làm "default identity provider" trong Keycloak | (a): giữ được trang Keycloak cho người dùng mật khẩu và extension; (b) ép mọi luồng qua Google |
| Giới hạn | (a) kiểm tra trong `putItem` khi tạo mới; (b) trigger DB | (a): cùng transaction, chạy được trên SQLite và MySQL |

## Để người làm tự quyết

Bố cục và chữ trên landing, minh họa (chỉ dùng HTML/CSS/SVG nội tuyến), cách sửa CSS Keycloak cụ thể, chữ trang điều khoản (nêu: server chỉ lưu bản mã; email dùng để nhận diện; quên master password + mã khôi phục = mất dữ liệu; không cam kết uptime; nên tự xuất sao lưu; có thể xóa tài khoản bằng cách liên hệ chủ server).
