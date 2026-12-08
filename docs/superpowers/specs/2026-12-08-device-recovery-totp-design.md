# Đặt lại master password từ thiết bị đang mở khóa, xác minh bằng authenticator

Ngày: 2026-12-08. Trạng thái: đã duyệt thiết kế (chủ dự án), code xong cần review trước khi deploy.

## Mục tiêu

Quên master password mà vẫn đặt lại được, không cần khóa khôi phục, chỉ cần mã từ app authenticator, **mà không phá cam kết zero-knowledge**: server không bao giờ giữ thứ gì mở được kho.

Thành công: trên một extension còn đang mở kho, người dùng chọn "Quên master password?", nhập mã authenticator và master password mới. Web và các máy khác mở bằng mật khẩu mới, dữ liệu nguyên vẹn, khóa khôi phục cũ vẫn dùng được.

Ngoài phạm vi: khi mọi thiết bị đều đã khóa, tính năng này không giúp được; khi đó vẫn dùng khóa khôi phục. Không có khôi phục do server giữ hộ khóa.

## Vì sao cần hai thứ mới

1. **Bằng chứng khóa kho (vault proof).** Đổi khóa hiện cần bằng chứng sinh từ master key hoặc khóa khôi phục. Thiết bị đang mở chỉ giữ khóa kho. Thêm `vaultProof = HKDF-SHA-256(vaultKey, salt rỗng, "my-password/vault-proof/v1")`; server chỉ lưu `SHA-256(vaultProof)` (`vault_proof_hash`). Ai có khóa kho thì vốn đọc được cả kho, nên bằng chứng này không mở thêm quyền. Nhãn HKDF khác bằng chứng master để hai loại không thay được cho nhau.
2. **Authenticator cấp tài khoản.** Chưa có 2FA cấp tài khoản. Thêm TOTP do One Last Key tự quản (không dùng OTP của Keycloak). Nó là lớp cổng: người cầm máy đang mở kho mà không có app authenticator thì không đổi được master password.

## Luồng người dùng

- **Bật (một lần, trên web):** Cài đặt → Bảo mật → "Authenticator để khôi phục" → nhập master password → quét QR hoặc chép khóa dạng chữ → nhập mã 6 số để xác nhận. Bước xác nhận đồng thời gửi `vaultProofHash`. Tắt: cần master password.
- **Quên master password:** popup extension (kho đang mở) → menu tài khoản → "Quên master password?" → mã authenticator + master password mới (nhập hai lần, cùng quy tắc độ mạnh như web) → đổi xong, extension vẫn mở.
- **Chưa bật:** form giải thích và chỉ sang khóa khôi phục. Không cho bật authenticator chỉ bằng thiết bị đang mở kho (nếu không, người cầm máy tự bật rồi tự đổi).
- **Màn hình mở khóa web**, phần "Quên master password?": thêm câu "Có extension đang mở khóa? Đặt lại từ đó bằng mã authenticator."

## Server

Cột mới trong `users` (AutoMigrate): `totp_secret` (base32), `totp_pending_secret`, `totp_last_step` (int64), `totp_failures` (int), `totp_locked_until` (thời điểm, có thể rỗng), `vault_proof_hash` (64 hex).

`GET /account` thêm `recoveryTotp: boolean` (đã bật hay chưa). Không bao giờ trả khóa TOTP đã bật.

| API | Đầu vào | Kiểm tra | Kết quả |
|---|---|---|---|
| `POST /account/recovery-totp/setup` | `proof` (master) | bằng chứng master | tạo `totp_pending_secret`, trả `{secret, uri}` (otpauth://totp/One Last Key:<email>?secret=…&issuer=One Last Key) |
| `POST /account/recovery-totp/confirm` | `proof` (master), `code`, `vaultProofHash` | bằng chứng master, mã đúng với khóa chờ | chuyển khóa chờ thành khóa chính, lưu `vault_proof_hash`, ghi `totp_last_step` |
| `DELETE /account/recovery-totp` | `proof` (master) | bằng chứng master | xóa khóa TOTP và trạng thái liên quan (giữ `vault_proof_hash`) |
| `PUT /account/keys/device` | `vaultProof`, `code`, `keyRevision`, `kdf`, `protectedVaultKey`, `masterProofHash` | đã bật TOTP, không bị khóa, mã đúng, bằng chứng khóa kho đúng, phiên bản khóa khớp | giống `PUT /account/keys` không kèm khóa khôi phục (khóa khôi phục giữ nguyên) |

"Bằng chứng master" theo đúng `checkProof` hiện có (master hoặc khóa khôi phục đều được).

Kiểm tra mã: RFC 6238, SHA-1, 6 số, bước 30 giây, chấp nhận lệch ±1 bước; bước dùng được phải lớn hơn `totp_last_step` (mỗi mã một lần). Ở `PUT /account/keys/device`, mã sai hoặc bằng chứng sai tăng `totp_failures`; đến 5 thì khóa 15 phút (`423 totp_locked`), thành công thì đặt lại về 0. Thứ tự: khóa → mã → bằng chứng, để không lộ bằng chứng nào đúng trước khi qua mã. Mã lỗi: `totp_not_enabled` (409), `totp_locked` (423), `invalid_code` (403), `invalid_proof` (403), `key_revision_mismatch` (409). Giới hạn theo IP/người dùng hiện có vẫn áp dụng.

Khóa TOTP lưu không mã hóa: nếu DB lộ, kẻ gian chỉ qua được lớp cổng, vẫn cần khóa kho mà server không có.

## Client

- `packages/core`: `deriveVaultProof(vaultKey)`; `rekeyFromVaultKey(account, vaultKey, newPassword)` → yêu cầu cho `PUT /account/keys/device` (trừ `code`); `recoveryTotpSetup/Confirm/Disable`, `changeKeysWithDevice` trong `ApiClient`; `Account.recoveryTotp`. Một hàm nhỏ tạo bằng chứng master từ mật khẩu (dùng lại `deleteProof`).
- Web: mục "Authenticator để khôi phục" trong `SecuritySection` (QR vẽ bằng thư viện QR sẵn có nếu có, kèm khóa dạng chữ), câu thêm trên màn hình mở khóa.
- Extension: mục "Quên master password?" trong menu tài khoản của popup, form mã + mật khẩu mới; service worker làm phần mật mã với khóa kho đang giữ (khóa kho không rời service worker), lưu account mới.
- Chữ mới cho 6 ngôn ngữ; cập nhật trang hướng dẫn. Câu "kể cả chúng tôi không lấy lại được" vẫn đúng, giữ nguyên.

## Kiểm thử

- Go: bật (setup/confirm, sai bằng chứng, sai mã), tắt, đổi khóa bằng thiết bị (đúng; sai mã; dùng lại mã; sai bằng chứng; khóa sau 5 lần; hết khóa sau 15 phút; chưa bật; lệch phiên bản; khóa khôi phục không đổi), `recoveryTotp` trong account, không lộ khóa TOTP.
- Core: bằng chứng khóa kho khác bằng chứng master; rekey mở được bằng mật khẩu mới.
- Web, extension: unit test cho phần mới.
- E2E: bật trên web → đổi mật khẩu từ extension → web mở bằng mật khẩu mới, mật khẩu cũ bị từ chối, khóa khôi phục vẫn mở được.
