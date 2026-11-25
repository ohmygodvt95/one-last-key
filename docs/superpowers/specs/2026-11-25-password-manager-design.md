# My Password — Bản thiết kế

Ngày: 2026-11-25 · Trạng thái: chờ duyệt

Quy ước: mục nào ghi **(tự chọn)** là quyết định của người viết thiết kế, chưa được chủ dự án xác nhận riêng; các mục còn lại là điều chủ dự án đã yêu cầu hoặc đã chốt.

## 1. Mục đích

Một trình quản lý mật khẩu tự host, kiểu LastPass nhưng thuộc về chủ dự án: tự xây, tự vận hành, theo stack tự chọn. Người dùng lưu tài khoản đăng nhập và thông tin autofill, rồi dùng extension trình duyệt để điền, lưu và sinh mật khẩu.

Lý do tự xây thay vì dùng Vaultwarden: chủ dự án muốn hệ thống là của riêng mình, đúng stack Go/React, tùy biến được.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

### Mục tiêu

1. Lưu thông tin đăng nhập theo từng trang, phân theo category.
2. Extension điền thông minh: chọn một tài khoản thì điền cả username lẫn password, kể cả form đăng nhập nhiều bước.
3. Tự phát hiện tài khoản mới hoặc mật khẩu vừa đổi và hỏi lưu.
4. Sinh mật khẩu mạnh với nhiều tùy chọn.
5. Lưu và điền hồ sơ autofill (họ tên, email, điện thoại, địa chỉ). **(tự chọn phạm vi)**
6. Đăng nhập bằng Google, qua Keycloak.
7. Zero-knowledge: server không bao giờ thấy master password hay dữ liệu chưa mã hóa.
8. Đồng bộ giữa web vault và extension trên nhiều thiết bị.
9. Chạy local và production bằng docker compose.

### Ngoài phạm vi bản đầu **(tự chọn)**

- Chia sẻ mật khẩu giữa người dùng, tổ chức/nhóm.
- Thẻ thanh toán, ghi chú bảo mật độc lập, file đính kèm, TOTP, passkey.
- Firefox, Safari, ứng dụng di động, ứng dụng desktop.
- Đồng bộ thời gian thực (websocket/push). Bản đầu dùng polling.
- Chỉnh sửa khi offline.

### Điều cấm (làm sai những điều này là thất bại dù tính năng chạy)

- Master password, khóa chính, khóa kho hoặc dữ liệu chưa mã hóa rời khỏi máy người dùng hay xuất hiện trong log.
- Dữ liệu chưa mã hóa hoặc khóa nằm trong lưu trữ bền của trình duyệt (`chrome.storage.local`, `localStorage`, IndexedDB).
- Tự điền khi người dùng chưa chủ động chọn (không autofill lúc tải trang).
- Điền vào trang có origin không khớp với mục đã lưu.
- Content script nhận toàn bộ kho; nó chỉ nhận đúng dữ liệu cho origin của mình.
- Tự viết thuật toán mật mã; chỉ dùng primitive chuẩn từ thư viện đã được kiểm chứng.

## 3. Ràng buộc

- Backend: Go + Fiber. DB chính MySQL 8, hỗ trợ thêm SQLite.
- Frontend: React 19.3, Radix UI, Tailwind CSS. Nếu 19.3 chưa phát hành lúc bắt đầu thì dùng bản 19.x ổn định mới nhất và ghi chú lại.
- Extension: Manifest V3, chạy trên các trình duyệt nền Chromium (Chrome, Edge, Brave, …).
- Xác thực: Keycloak (OIDC), Google là identity provider bên trong Keycloak.
- Môi trường local và production đều bằng docker compose.

## 4. Các hướng đã cân nhắc

| Hướng | Mô tả | Được | Mất |
|---|---|---|---|
| **A. Mã hóa từng mục, tự viết** | Mỗi mục là một bản mã riêng, server lưu kèm số phiên bản | Đồng bộ từng mục, đổi master password rẻ, mở đường chia sẻ sau này | Tìm kiếm/lọc phải làm phía client |
| B. Mã hóa cả kho thành một khối | Server lưu một file bản mã cho mỗi người | Backend rất đơn giản | Hai thiết bị sửa cùng lúc dễ ghi đè; chặn đường chia sẻ |
| C. Dùng Vaultwarden | Server tương thích Bitwarden có sẵn | Rẻ nhất, đã được kiểm chứng | Không phải của riêng, không đúng stack, khó tùy biến |

**Chủ dự án chọn A**, cùng mô hình zero-knowledge (thay vì mã hóa phía server), vì đúng mục tiêu tự xây, đồng bộ nhiều thiết bị ổn và không khóa đường mở rộng.

## 5. Kiến trúc tổng thể

```
 Trình duyệt người dùng                          Server (docker compose)
┌────────────────────────────┐                 ┌───────────────────────────┐
│ Web vault (React SPA)      │── HTTPS/JSON ──▶│ Caddy (TLS, file tĩnh)    │
│ Extension MV3              │                 │  ├─ /api  → API (Go Fiber)│
│  ├─ service worker         │                 │  └─ /auth → Keycloak      │
│  ├─ popup (React)          │                 │ MySQL (app DB + Keycloak) │
│  └─ content script         │                 └───────────────────────────┘
│ packages/core: crypto,     │                          │
│ API client, generator      │                    Google (OIDC IdP)
└────────────────────────────┘
```

Mọi thao tác mã hóa và giải mã diễn ra trong trình duyệt. Server chỉ làm ba việc: xác minh danh tính qua token của Keycloak, lưu bản mã, và phân phát thay đổi cho các thiết bị.

### Cấu trúc repo **(tự chọn)**

```
backend/                 Go Fiber API
apps/web/                Web vault (React + Vite)
apps/extension/          Extension MV3
packages/core/           TypeScript: crypto, API client, sinh mật khẩu, so khớp URL, kiểu dữ liệu
packages/ui/             Component Radix + Tailwind dùng chung cho web và popup
deploy/                  compose, cấu hình Caddy, realm Keycloak
docs/
```

Frontend là một pnpm workspace. `packages/core` không phụ thuộc DOM hay React để chạy được trong cả service worker lẫn trang web.

## 6. Mô hình mã hóa

### Chuỗi khóa

```
master password ──Argon2id(salt, params)──▶ khóa chính (32 byte)
khóa chính ──AES-256-GCM──▶ mở "khóa kho" (32 byte ngẫu nhiên, sinh lúc khởi tạo)
khóa kho ──AES-256-GCM──▶ mã hóa từng mục
khóa khôi phục (32 byte ngẫu nhiên) ──AES-256-GCM──▶ một bản bọc thứ hai của khóa kho
khóa chính / khóa khôi phục ──HKDF(nhãn "auth")──▶ mã chứng minh (chỉ dùng cho thao tác nguy hiểm)
```

- **KDF:** Argon2id, mặc định bộ nhớ 64 MiB, 3 vòng, song song 4; salt 16 byte ngẫu nhiên cho mỗi người dùng. Tham số lưu theo người dùng trên server để sau này nâng lên được. Chạy bằng WASM (ví dụ `hash-wasm`). **(tự chọn)**
- **Mã đối xứng:** AES-256-GCM qua WebCrypto, nonce 12 byte ngẫu nhiên cho mỗi lần mã hóa.
- **Dữ liệu ràng buộc (AAD):** khi mã hóa một mục, AAD gồm `user_id` và `item_id`, để server không thể tráo bản mã của mục này sang mục khác. Khi bọc khóa kho, AAD gồm `user_id` và nhãn mục đích (`master` hoặc `recovery`).
- **Định dạng bản mã:** chuỗi `v1.<nonce base64url>.<ciphertext+tag base64url>`. Tiền tố phiên bản để đổi thuật toán về sau.
- **Kiểm tra master password khi mở khóa:** làm hoàn toàn trên máy. Mật khẩu đúng khi mở được khóa kho (GCM xác thực thành công).
- **Mã chứng minh cho thao tác nguy hiểm (tự chọn, bổ sung sau khi rà soát):** nếu chỉ dựa vào token Keycloak thì kẻ chiếm được token hoặc tài khoản Google có thể thay khóa đã bọc (khóa vĩnh viễn chủ kho) hoặc xóa tài khoản. Vì vậy client dẫn xuất từ khóa chính một mã chứng minh 32 byte bằng HKDF-SHA-256 với nhãn riêng (tách biệt hoàn toàn với khóa mã hóa), và một mã tương tự từ khóa khôi phục. Server chỉ lưu SHA-256 của hai mã này. `PUT /account/keys` và `DELETE /account` bắt buộc kèm một trong hai mã. Mã này không giúp giải mã gì, và không làm việc dò master password dễ hơn so với việc đã có sẵn khóa kho đã bọc. Master password tự nó vẫn không bao giờ rời máy.
- **Đổi master password:** chỉ bọc lại khóa kho bằng khóa chính mới; các mục không phải mã hóa lại.
- **Khóa khôi phục (tự chọn):** hiển thị một lần lúc khởi tạo để người dùng in hoặc cất. Dùng nó để đặt master password mới khi quên. Mất cả master password lẫn khóa khôi phục thì dữ liệu không thể lấy lại; giao diện phải nói rõ điều này.
- **Độ mạnh master password:** tối thiểu 12 ký tự, có thước đo độ mạnh (zxcvbn). **(tự chọn)**

### Server thấy gì

| Server thấy | Server không thấy |
|---|---|
| Email và `sub` từ Keycloak | Master password, mọi loại khóa |
| Salt và tham số KDF | Tên trang, URL, username, password, ghi chú |
| Khóa kho đã bọc (hai bản), hash của hai mã chứng minh | Tên category, mục nào thuộc category nào |
| Số lượng mục, kích thước, thời điểm sửa | Loại của từng mục |

### Mô hình mối đe dọa

- **Chống được:** lộ DB hoặc chiếm server (kẻ tấn công chỉ có bản mã và phải dò master password qua Argon2id); nghe lén đường truyền; người quản trị server tò mò.
- **Chống được một phần:** token hoặc tài khoản Google bị chiếm. Kẻ tấn công không đọc được gì, không đổi được khóa, không xóa được tài khoản (cần mã chứng minh); mục bị xóa nằm trong thùng rác 30 ngày. Kẻ đó vẫn có thể ghi đè các mục bằng dữ liệu rác; cách phục hồi là bản sao lưu DB và file xuất.
- **Không chống được:** mã độc trên máy người dùng; master password yếu; server bị chiếm rồi phát JavaScript web vault đã sửa đổi (giới hạn chung của mọi web vault; extension ít bị ảnh hưởng hơn vì mã được đóng gói sẵn).

## 7. Dữ liệu

### Bảng trên server

`users`

| Cột | Ghi chú |
|---|---|
| `id` | UUID |
| `oidc_subject` | `sub` của Keycloak, duy nhất |
| `email` | |
| `kdf_salt`, `kdf_params` | rỗng cho tới khi khởi tạo kho |
| `protected_vault_key` | khóa kho bọc bằng khóa chính |
| `recovery_protected_vault_key` | khóa kho bọc bằng khóa khôi phục |
| `master_proof_hash`, `recovery_proof_hash` | SHA-256 của hai mã chứng minh |
| `key_revision` | tăng mỗi lần đổi khóa, dùng để chống ghi đè |
| `vault_revision` | bộ đếm tăng dần cho đồng bộ |
| `created_at`, `updated_at` | |

`vault_items`

| Cột | Ghi chú |
|---|---|
| `id` | UUID do client sinh |
| `user_id` | |
| `data` | bản mã, giới hạn 64 KiB |
| `revision` | giá trị `vault_revision` lúc ghi lần cuối |
| `created_at`, `updated_at`, `deleted_at` | `deleted_at` đánh dấu mục đã vào thùng rác và để đồng bộ việc xóa |
| `purged_at` | đặt khi `data` đã bị xóa hẳn (sau 30 ngày trong thùng rác hoặc khi người dùng dọn thùng rác) |

Chỉ dùng kiểu dữ liệu và truy vấn chạy được trên cả MySQL lẫn SQLite, thông qua GORM. Schema tạo bằng AutoMigrate của GORM. **(tự chọn)**

### Nội dung bên trong bản mã (JSON, chỉ client đọc được)

- **login:** `kind`, `name`, `urls[]` (mỗi URL kèm kiểu so khớp), `username`, `password`, `notes`, `category_id`, `favorite`, `password_updated_at`.
- **profile:** `kind`, `name`, họ tên, email, điện thoại, công ty, địa chỉ (dòng 1, dòng 2, thành phố, tỉnh/bang, mã bưu chính, quốc gia), `category_id`.
- **category:** `kind`, `name`. Category phẳng, không lồng nhau. **(tự chọn)**
- **settings:** `kind`, danh sách trang "không bao giờ hỏi lưu", tùy chọn sinh mật khẩu mặc định. Một mục duy nhất cho mỗi người dùng, nhờ đó các thiết lập này cũng được đồng bộ và mã hóa. **(tự chọn)**

"Phân theo từng trang" là cách hiển thị: client nhóm các mục login theo tên miền đăng ký (eTLD+1) của URL đầu tiên.

## 8. Xác thực và phiên

Hai lớp tách biệt:

1. **Đăng nhập (danh tính):** Keycloak, OIDC Authorization Code + PKCE, client công khai (không có secret). Google được cấu hình là identity provider trong realm.
2. **Mở khóa (dữ liệu):** nhập master password trên máy để lấy khóa kho.

Chi tiết:

- **Web vault:** dùng thư viện OIDC chuẩn; token chỉ giữ trong bộ nhớ. Tải lại trang thì đăng nhập im lặng qua phiên Keycloak, rồi phải nhập lại master password.
- **Extension:** `chrome.identity.launchWebAuthFlow` với PKCE, client Keycloak riêng, redirect về `https://<extension-id>.chromiumapp.org/`. Extension ID được cố định bằng trường `key` trong manifest để redirect URI không đổi. Client này xin `offline_access` để phiên kéo dài 30 ngày không dùng mới hết hạn, tránh phải đăng nhập Google lại mỗi ngày. Refresh token lưu trong `chrome.storage.local`; chấp nhận được vì token chỉ lấy được bản mã và không đủ để đổi khóa hay xóa tài khoản (xem mã chứng minh ở mục 6). Web vault dùng phiên SSO thông thường của Keycloak. **(tự chọn)**
- **API:** xác minh chữ ký JWT bằng JWKS của Keycloak, kiểm tra issuer, audience và hạn. Lần gọi đầu tiên của một `sub` mới thì tạo dòng `users`.
- **Giới hạn người dùng:** biến môi trường `ALLOWED_EMAILS` (danh sách email). Khi được đặt, API từ chối mọi email ngoài danh sách. Cần có vì nếu không, bất kỳ ai có tài khoản Google đều tạo được kho trên server của chủ dự án. **(tự chọn)**
- **Tự khóa:** kho tự khóa sau 15 phút không dùng và khi đóng trình duyệt; thời gian chỉnh được. Khóa nghĩa là xóa khóa kho khỏi bộ nhớ; phiên đăng nhập vẫn còn. **(tự chọn)**

### Luồng lần đầu

Đăng nhập Google → API báo kho chưa khởi tạo → người dùng đặt master password → client sinh salt, khóa kho, khóa khôi phục, gửi lên hai bản bọc → hiển thị khóa khôi phục và yêu cầu xác nhận đã cất.

## 9. API

Tiền tố `/api/v1`, JSON, mọi route cần Bearer token trừ `/healthz`.

| Route | Việc |
|---|---|
| `GET /healthz` | Kiểm tra sống |
| `GET /account` | Hồ sơ, tham số KDF, các khóa đã bọc, `key_revision`, cờ đã khởi tạo hay chưa |
| `POST /account/setup` | Khởi tạo kho; chỉ chạy được một lần; nhận cả hai hash mã chứng minh |
| `PUT /account/keys` | Đổi master password hoặc khôi phục; cần mã chứng minh; kèm `key_revision` hiện tại, lệch thì trả 409 |
| `DELETE /account` | Xóa tài khoản và toàn bộ dữ liệu; cần mã chứng minh |
| `GET /sync?since=<revision>` | Các mục có `revision` lớn hơn `since`, gồm cả bia mộ, kèm `vault_revision` hiện tại |
| `PUT /items/:id` | Tạo hoặc sửa; kèm `base_revision` (0 khi tạo mới), lệch thì trả 409 cùng bản trên server |
| `DELETE /items/:id` | Đưa vào thùng rác (giữ bản mã 30 ngày) |
| `POST /items/:id/restore` | Lấy lại từ thùng rác |
| `DELETE /items/:id?purge=1` | Xóa hẳn một mục đang trong thùng rác |

Mỗi lần ghi tăng `vault_revision` của người dùng trong cùng một transaction và gán cho mục.

Bảo vệ: giới hạn tần suất theo người dùng và theo IP, giới hạn kích thước body, CORS chỉ cho origin của web vault và origin của extension, không ghi body request vào log.

## 10. Đồng bộ

- Client giữ `last_revision` và một bản cache các bản mã.
- Đồng bộ khi mở khóa, sau mỗi lần ghi, định kỳ 5 phút khi đang mở khóa, và khi người dùng bấm nút.
- **Xung đột (409):** client giữ bản của server, lưu bản cục bộ thành một mục mới có hậu tố "(bản xung đột)" để người dùng tự gộp. Không mất dữ liệu, không gộp tự động. **(tự chọn)**
- **Offline:** extension vẫn mở khóa và điền được từ cache bản mã. Các thao tác ghi bị chặn kèm thông báo.
- **Thùng rác:** mục bị xóa giữ nguyên bản mã 30 ngày và lấy lại được; sau đó server xóa `data`, chỉ giữ lại dòng bia mộ (giữ vĩnh viễn trong bản đầu) để các thiết bị khác biết mục đã mất. **(tự chọn)**

## 11. Web vault

Màn hình:

- Đăng nhập, khởi tạo kho (kèm bước khóa khôi phục), mở khóa.
- Kho: thanh bên gồm Tất cả / Yêu thích / theo category / theo trang / Thùng rác; ô tìm kiếm trên tên, URL, username; danh sách; bảng chi tiết để xem, sửa, xóa, copy.
- Quản lý category.
- Hồ sơ autofill.
- Sinh mật khẩu.
- Cài đặt: đổi master password, thời gian tự khóa, nhập và xuất dữ liệu, xóa tài khoản.

Chi tiết hành vi:

- Mật khẩu ẩn mặc định; copy thì tự xóa clipboard sau 30 giây (trong khả năng trình duyệt cho phép).
- **Nhập:** CSV của LastPass, CSV của Chrome, và chính file JSON do ứng dụng xuất ra (cả hai dạng); xử lý hoàn toàn phía client. Nhập luôn tạo mục mới với ID mới, bỏ qua mục trùng hoàn toàn (cùng URL, username, password) với mục đã có. **Xuất:** JSON chưa mã hóa (có cảnh báo) hoặc JSON mã hóa bằng một mật khẩu riêng, dùng cùng Argon2id + AES-256-GCM và có trường phiên bản định dạng. **(tự chọn — cần để chuyển từ LastPass sang và để sao lưu/khôi phục)**
- Giao diện tiếng Việt và tiếng Anh, có sáng/tối. **(tự chọn)**

## 12. Extension

### Thành phần

- **Service worker:** giữ phiên, đồng bộ, giải mã, trả lời content script, quản lý việc khóa. Vì MV3 có thể tắt service worker bất cứ lúc nào, khóa kho lúc đang mở được giữ trong `chrome.storage.session` (chỉ nằm trong bộ nhớ, mất khi đóng trình duyệt, content script không truy cập được). Cache bản mã nằm trong IndexedDB.
- **Popup:** đăng nhập, mở khóa, danh sách tài khoản khớp với tab hiện tại, tìm kiếm toàn kho, copy, sinh mật khẩu, thêm/sửa nhanh, nút mở web vault.
- **Content script:** phát hiện trường, vẽ biểu tượng trong trường, điền, bắt sự kiện gửi form.
- **Giao diện trong trang** (menu chọn tài khoản, thanh hỏi lưu): hiển thị trong iframe từ origin của extension, để trang web không đọc được nội dung.

### So khớp trang

- Mặc định theo tên miền đăng ký (eTLD+1, dùng Public Suffix List): mục lưu cho `accounts.example.com` khớp với `app.example.com`.
- Mỗi URL trong một mục có thể đổi sang so khớp đúng host.
- Service worker xác định origin từ thông tin tab/frame do trình duyệt cung cấp, không tin giá trị do trang gửi lên.
- Iframe khác origin: so khớp theo origin của chính iframe, và menu hiển thị rõ origin sẽ được điền.
- Mục lưu với `https` mà trang hiện tại là `http`: cảnh báo và yêu cầu xác nhận trước khi điền.

### Điền

1. Content script tìm trường mật khẩu và trường username đi kèm, dựa trên thuộc tính `autocomplete`, `type`, `name`/`id`, nhãn và vị trí trong form. Theo dõi thay đổi DOM để bắt form của SPA; quét cả shadow DOM mở.
2. Trường được nhận diện có một biểu tượng nhỏ. Bấm vào (hoặc phím tắt, hoặc chọn trong popup) thì mở menu các tài khoản khớp.
3. Chọn một tài khoản thì điền username và password vào các trường tương ứng, phát đủ sự kiện `input`/`change` để các framework nhận giá trị.
4. **Form nhiều bước:** nếu chỉ có trường username, điền username và ghi nhớ lựa chọn cho tab đó trong vài phút; khi trường mật khẩu xuất hiện trên cùng tên miền thì điền nốt mà không hỏi lại.
5. Không tự gửi form trong bản đầu. **(tự chọn)**

Mục tiêu thực tế: hoạt động trên phần lớn trang phổ biến. Với form không nhận diện được, người dùng vẫn copy được từ popup.

### Phát hiện tài khoản mới

1. Khi form có trường mật khẩu được gửi (sự kiện submit, bấm nút gửi, hoặc trường mật khẩu biến mất sau khi có giá trị), content script gửi username, password và origin cho service worker.
2. Service worker so với kho:
   - chưa có username này trên trang → hỏi "Lưu tài khoản?";
   - có username nhưng mật khẩu khác → hỏi "Cập nhật mật khẩu?";
   - trùng hoàn toàn → không làm gì.
3. Thanh hỏi hiện ở trang kế tiếp sau điều hướng, vì trang cũ thường đã bị thay. Dữ liệu chờ lưu chỉ nằm trong `chrome.storage.session`, tối đa 5 phút.
4. Các nút: Lưu (chọn được category), Không phải lúc này, Không bao giờ hỏi với trang này.
5. Nếu kho đang khóa, thanh hỏi yêu cầu mở khóa trước rồi mới lưu.

Chưa xác nhận được đăng nhập thành công hay thất bại; bản đầu cứ hỏi lưu và để người dùng quyết định. **(tự chọn)**

### Sinh mật khẩu

- Có ở popup, web vault và ngay trong trang tại các trường mật khẩu mới (`autocomplete="new-password"` hoặc form có hai trường mật khẩu).
- **Kiểu ký tự:** độ dài 8–128 (mặc định 20); bật/tắt chữ hoa, chữ thường, số, ký hiệu; số lượng tối thiểu cho số và ký hiệu; loại ký tự dễ nhầm (`0O1lI`); tùy chỉnh tập ký hiệu.
- **Kiểu cụm từ:** số từ 3–10, ký tự ngăn cách, viết hoa chữ đầu, thêm số; dùng danh sách từ EFF.
- Ngẫu nhiên bằng `crypto.getRandomValues` với lấy mẫu loại bỏ để không lệch phân phối.
- Hiển thị ước lượng độ mạnh. Tùy chọn gần nhất được nhớ trong mục settings.
- Dùng mật khẩu vừa sinh trong form đăng ký thì luồng "phát hiện tài khoản mới" sẽ lo việc lưu.

### Hồ sơ autofill

Nhận diện trường qua thuộc tính `autocomplete` chuẩn (`name`, `email`, `tel`, `street-address`, …) và heuristics trên `name`/`id`/nhãn. Người dùng chọn hồ sơ từ biểu tượng trong trường hoặc từ popup; không tự điền.

### Quyền

`storage`, `identity`, `alarms`, `activeTab`, `scripting`, `contextMenus`, cùng quyền truy cập mọi trang (`<all_urls>`) cho content script. Quyền mọi trang là bắt buộc để hiện biểu tượng trong trường và phát hiện form.

## 13. Triển khai

### Local (`deploy/compose.dev.yaml`)

| Service | Ghi chú |
|---|---|
| `mysql` | Hai database: của app và của Keycloak |
| `keycloak` | Chế độ dev, tự nhập realm từ file trong repo |
| `api` | Go với hot reload |
| `web` | Vite dev server |

Extension build ở chế độ watch và nạp dạng unpacked từ thư mục build. Realm dev có sẵn một người dùng thử bằng mật khẩu để phát triển không cần Google; Google IdP bật khi có `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`. **(tự chọn)**

### Production (`deploy/compose.prod.yaml`)

| Service | Ghi chú |
|---|---|
| `caddy` | TLS tự động, phục vụ web vault đã build, chuyển tiếp `/api` và `/auth` |
| `api` | Image Go tĩnh |
| `keycloak` | Chế độ production |
| `mysql` | Có volume; tài liệu kèm lệnh sao lưu và khôi phục |

- Cấu hình qua `.env`; có `.env.example`. Không secret nào nằm trong repo.
- `DB_DRIVER=mysql|sqlite` chọn DB cho API. SQLite dùng cho test và cho bản triển khai gọn; Keycloak luôn dùng DB riêng của nó.
- Web vault có CSP chặt: không script bên thứ ba, không inline script.
- Extension phân phối dạng unpacked hoặc file đóng gói tự cài; URL server cấu hình được trong trang tùy chọn của extension. Đưa lên Chrome Web Store không nằm trong bản đầu. **(tự chọn)**

## 14. Kiểm thử

- **`packages/core`:** unit test với vector đã biết cho Argon2id và AES-GCM; test vòng mã hóa–giải mã, AAD sai phải thất bại, bọc lại khóa; test phân phối và ràng buộc của bộ sinh mật khẩu; test so khớp URL.
- **Backend:** test handler trên SQLite trong bộ nhớ; cùng bộ test chạy lại trên MySQL trong CI. Bao gồm xác thực token, cách ly giữa người dùng, xung đột revision, `ALLOWED_EMAILS`, từ chối thao tác nguy hiểm khi thiếu hoặc sai mã chứng minh, thùng rác và khôi phục.
- **Extension:** Playwright nạp extension unpacked, chạy trên bộ trang mẫu trong repo: form một bước, nhiều bước, SPA dựng form muộn, iframe cùng và khác origin, shadow DOM, form đăng ký, form đổi mật khẩu.
- **End-to-end:** một kịch bản khói trên compose: đăng nhập, khởi tạo, thêm mục ở web, thấy ở extension, điền vào trang mẫu.

## 15. Thứ tự thực hiện

Mỗi giai đoạn kết thúc ở trạng thái chạy được và có kế hoạch thực hiện chi tiết riêng.

| # | Giai đoạn | Kết quả dùng được |
|---|---|---|
| 0 | Khung dự án | Monorepo, compose dev, realm Keycloak, API `/healthz`, đăng nhập được vào web trống |
| 1 | Lõi mã hóa và kho | `packages/core`, khởi tạo/mở khóa, API mục và đồng bộ, web vault CRUD, category, tìm kiếm |
| 2 | Sinh mật khẩu, nhập/xuất | Bộ sinh trong web vault; nhập CSV LastPass/Chrome; xuất |
| 3 | Extension cơ bản | Đăng nhập, mở khóa, đồng bộ, popup xem/tìm/copy, tự khóa |
| 4 | Điền trong trang | Biểu tượng trong trường, menu chọn, form nhiều bước, iframe |
| 5 | Phát hiện và lưu | Hỏi lưu/cập nhật, danh sách không hỏi, sinh mật khẩu trong trang |
| 6 | Hồ sơ autofill | Quản lý hồ sơ, điền form thông tin |
| 7 | Production | Compose prod, Caddy, sao lưu, đổi master password và khôi phục hoàn chỉnh, tài liệu vận hành |

Sau giai đoạn 1 đã có một kho mật khẩu dùng được trên web; sau giai đoạn 4 đã thay được LastPass cho việc hằng ngày.

## 16. Rủi ro

| Rủi ro | Mức | Cách giảm |
|---|---|---|
| Nhận diện form sai trên trang lạ | Cao | Bộ trang mẫu làm test hồi quy; luôn có đường lui là copy từ popup; bổ sung heuristics dần |
| Lỗi trong phần mật mã | Cao về hậu quả | Chỉ dùng primitive chuẩn; vector kiểm thử; định dạng có phiên bản; rà soát bảo mật riêng trước khi dùng thật |
| Service worker MV3 bị tắt giữa chừng | Trung bình | Mọi trạng thái nằm trong `chrome.storage.session`/IndexedDB, không dựa vào biến toàn cục |
| Quên master password | Trung bình | Khóa khôi phục; cảnh báo rõ lúc khởi tạo |
| Khác biệt MySQL/SQLite | Thấp | Chạy cùng bộ test trên cả hai |

## 17. Để người thực hiện tự quyết

- Phiên bản cụ thể của Fiber, GORM, driver SQLite, thư viện OIDC, công cụ build extension (ví dụ WXT hay Vite thuần).
- Cách tổ chức package Go bên trong `backend/`.
- Các heuristics cụ thể để nhận diện trường, miễn vượt qua bộ trang mẫu.
- Thiết kế giao diện chi tiết, trong khuôn khổ Radix + Tailwind.
- Ngưỡng giới hạn tần suất cụ thể.
