# One Last Key

Trình quản lý mật khẩu tự host, zero-knowledge: dữ liệu được mã hóa trong trình duyệt bằng master password; server chỉ lưu bản mã.

- Thiết kế: [`docs/superpowers/specs/2026-11-25-password-manager-design.md`](docs/superpowers/specs/2026-11-25-password-manager-design.md)
- Kế hoạch đang thực hiện: [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `backend/` | API Go Fiber (MySQL hoặc SQLite) |
| `packages/core/` | TypeScript dùng chung: mật mã, API client, đồng bộ |
| `apps/web/` | Web vault (React 19, Radix UI, Tailwind) |
| `apps/extension/` | Extension Chromium (MV3): điền, lưu, sinh mật khẩu, hồ sơ |
| `packages/ui/` | Component giao diện dùng chung |
| `deploy/` | Docker compose, realm Keycloak |
| `e2e/` | Kịch bản Playwright end-to-end |

## Chạy môi trường dev

Yêu cầu: Docker với Compose v2. Nếu muốn chạy test ngoài Docker thì cần thêm Go 1.26+, Node 22 và pnpm 10.

```bash
cp .env.example deploy/.env
```

```bash
docker compose -f deploy/compose.dev.yaml up --build
```

| Dịch vụ | Địa chỉ |
|---|---|
| Web vault | http://localhost:5173 |
| API | http://localhost:8080 |
| Keycloak | http://localhost:8081 (quản trị: `admin` / `admin`) |
| MySQL | localhost:3306 |

Nếu các cổng trên đang bận, đổi cổng host bằng biến môi trường `WEB_PORT`, `API_PORT`, `KEYCLOAK_PORT`, `MYSQL_PORT` (mặc định như bảng). Mọi URL trong stack tự đổi theo. Realm chỉ được nhập lần đầu, nên khi đổi cổng hãy dùng một project Compose mới (`-p`) hoặc `down -v` trước:

```bash
WEB_PORT=15173 API_PORT=18080 KEYCLOAK_PORT=18081 MYSQL_PORT=13306 docker compose -p olk-alt -f deploy/compose.dev.yaml up -d --build
```

Realm dev có sẵn người dùng thử `dev@example.com` / `devpassword`, nên không cần Google để phát triển.

Realm dev tên là `onelastkey` và chỉ được nhập lần đầu Keycloak khởi động. Nếu stack dev của bạn có từ trước khi đổi tên (realm `my-password`), chạy `down -v` rồi `up` lại.

Muốn API tự build lại khi sửa code Go:

```bash
docker compose -f deploy/compose.dev.yaml watch
```

Xóa sạch dữ liệu (DB của app và Keycloak):

```bash
docker compose -f deploy/compose.dev.yaml down -v
```

### Bật đăng nhập Google

1. Trên Google Cloud Console, tạo OAuth client loại *Web application* với redirect URI `http://localhost:8081/realms/onelastkey/broker/google/endpoint`.
2. Trong `deploy/.env`, đặt `GOOGLE_IDP_ENABLED=true`, `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`.
3. Realm chỉ được nhập lần đầu Keycloak khởi động. Nếu Keycloak đã chạy trước đó, chạy `down -v` rồi `up` lại, hoặc bật provider *google* trong trang quản trị Keycloak.

### Giới hạn người dùng

Đặt `ALLOWED_EMAILS=ban@gmail.com,nguoi-khac@gmail.com` trong `deploy/.env`. Khi biến này được đặt, API từ chối mọi email khác. Nếu để trống, bất kỳ ai đăng nhập được vào Keycloak (kể cả qua Google) đều tạo được kho trên server của bạn.

## Chạy test

```bash
cd backend && go test ./...
```

Kiểm thử công cụ deploy `mp` trên container thật (cần image tag `:local` và cổng 80/443 trống):

```bash
deploy/test/mp.test.sh
```

Chạy lại test API trên MySQL của stack dev (bảng của app sẽ bị xóa sạch):

```bash
cd backend && TEST_MYSQL_DSN='vault:vault@tcp(127.0.0.1:3306)/vault?charset=utf8mb4&parseTime=True&loc=UTC' go test ./internal/api/
```

```bash
pnpm install && pnpm test
```

Kịch bản end-to-end cần stack dev đang chạy (các test tự xóa dữ liệu của app trước mỗi kịch bản) và extension đã build:

```bash
docker compose -f deploy/compose.dev.yaml up -d --build
```

```bash
pnpm --filter extension build:e2e && pnpm --filter e2e test
```

`build:e2e` dựng extension không có máy chủ mặc định (file `apps/extension/.env.e2e`), để test không bao giờ gọi tới máy chủ chính thức.

Với stack chạy trên cổng khác (ví dụ ở trên), chỉ cho e2e biết địa chỉ mới. `E2E_SITE_A_PORT` và `E2E_SITE_B_PORT` (mặc định 8090, 8091) đổi cổng của hai trang thử nếu cần:

```bash
E2E_BASE_URL=http://localhost:15173 E2E_API_URL=http://localhost:18080 E2E_MYSQL_CONTAINER=olk-alt-mysql-1 pnpm --filter e2e test
```

## Extension khi phát triển

```bash
pnpm --filter extension build
```

Nạp thư mục `apps/extension/dist` ở `chrome://extensions` (bật *Developer mode* → *Load unpacked*).

Bản build mặc định tự kết nối tới máy chủ trong `VITE_DEFAULT_SERVER_URL` (file `apps/extension/.env.production`, hiện là `https://onelastkey.com`) ngay lần mở đầu tiên, không hỏi địa chỉ. Khi phát triển, build với máy chủ dev, hoặc để trống để popup hỏi địa chỉ trước như cũ:

```bash
VITE_DEFAULT_SERVER_URL=http://localhost:8080 pnpm --filter extension build
```

Nếu không kết nối được máy chủ mặc định, popup hiện màn hình nhập địa chỉ kèm lỗi. Ở màn hình đăng nhập, "Đổi máy chủ" vẫn cho trỏ sang máy chủ khác.

## Logo và trang chủ

Logo là hai file gốc trong `packages/ui/brand/artwork/` (ô nền tối và ô nền sáng). Mọi kích thước khác (icon extension, favicon, apple-touch-icon, ảnh chia sẻ, logo Keycloak, ảnh dùng trong giao diện) được sinh lại từ hai file đó, không vẽ lại:

```bash
pnpm --filter @my-password/ui brand
```

Ảnh chia sẻ (`apps/web/public/social.png`) cần Chromium của Playwright; thêm `-- --no-social` để bỏ qua. Ô nền tối là nhận diện chính (icon, favicon, Keycloak); trong giao diện, `LogoTile` dùng ô tối ở nền sáng và ô sáng ở nền tối.

Trang chủ (`/`) là HTML tĩnh: khi build (và cả trên dev server), `apps/web/vite.config.ts` dựng component `Landing` thành HTML và ghi vào `index.html`, nên khách thấy nội dung ngay, kể cả khi tắt JavaScript. Một script nhỏ trong `<head>` (`apps/web/src/boot/entry.ts`) chọn giao diện sáng/tối, ngôn ngữ và quyết định hiện trang chủ hay màn hình chờ trước khi trình duyệt vẽ khung hình đầu tiên. Open Graph cần URL tuyệt đối: đặt `VITE_SITE_URL` khi build cho tên miền khác `https://onelastkey.com`.

### Ảnh chụp màn hình trên trang chủ

Các ảnh trên trang chủ là ảnh chụp ứng dụng thật với dữ liệu bịa (`e2e/screenshots/demo-vault.json`: tên chung chung, tên miền `.example`, không có thương hiệu hay người thật). Ảnh chụp giao diện tiếng Anh và dùng chung cho mọi ngôn ngữ của trang. Sau khi đổi giao diện, chụp lại bằng một lệnh, với stack dev đang chạy và extension đã build cho e2e (cùng các biến `E2E_*` như phần Kiểm thử):

```bash
pnpm --filter extension build:e2e && pnpm screenshots
```

Lệnh này xóa dữ liệu của app trong database dev, tạo kho mẫu, chụp kho web, màn hình kiểm tra mật khẩu, trình tạo mật khẩu, menu của extension trên trang đăng nhập của một cửa hàng bịa (`e2e/screenshots/demo-site.html`) và popup của extension, ở giao diện sáng và tối (`e2e/screenshots/landing.shots.ts`). Sau đó `e2e/screenshots/optimize.mjs` ghi ra `apps/web/src/screens/shots/`: mỗi ảnh có bản AVIF và WebP ở 1x và 2x, kèm kích thước trong `shots.json`. `Landing.tsx` đọc thư mục đó nên không phải sửa code; nếu nội dung ảnh đổi (số điểm, số tài khoản), sửa mô tả ảnh (`shots`) trong `apps/web/src/screens/landingContent.ts`. Đặt `SHOT_RAW_DIR=<thư mục>` để giữ lại ảnh PNG gốc.

Nội dung trang chủ nằm trong `landingContent.ts` (tiếng Việt và tiếng Anh); các ngôn ngữ khác (tiếng Nhật, Hàn, Tây Ban Nha, Trung giản thể) nằm trong `apps/web/src/locales/`, cùng với bản dịch giao diện và hướng dẫn. Danh sách ngôn ngữ ở `apps/web/src/langs.ts`; người chưa chọn ngôn ngữ thấy ngôn ngữ của trình duyệt nếu app có, còn lại là tiếng Việt. Extension có bản dịch tương ứng trong `apps/extension/src/locales/` và `public/_locales/`, và theo ngôn ngữ của trình duyệt. Trang chỉ được nói những gì sản phẩm làm được: tự điền chỉ có trong extension cho trình duyệt Chromium trên máy tính, chưa có chia sẻ theo nhóm hay ứng dụng di động, mỗi tài khoản có giới hạn số mục (`MAX_ITEMS_PER_USER`). Chuyển động trên trang gắn với vị trí cuộn hoặc con trỏ (`apps/web/src/index.css`), không chạy lúc trang được dựng, để không lặp lại khi app thay thế HTML tĩnh.

Nút "Tải extension" trỏ tới `/downloads/one-last-key-extension.zip`: file này được build và đóng gói sẵn trong image web (`apps/web/Dockerfile`), không có trên dev server.

## Triển khai production

Máy chủ chỉ cần Docker và hai bản ghi DNS trỏ về nó: tên miền chính (web + API, ví dụ `onelastkey.com`) và tên miền đăng nhập cho Keycloak (mặc định `sso.<tên miền>`, ví dụ `sso.onelastkey.com`):

```bash
curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/my-password/main/deploy/install.sh | sudo bash
```

Cập nhật:

```bash
sudo mp update
```

Chi tiết (tạo người dùng, Google, mở cho mọi người, sao lưu/khôi phục, quay lại bản trước, cài extension): [`docs/operations.md`](docs/operations.md).

## SQLite

API dùng SQLite khi `DB_DRIVER=sqlite` (mặc định khi chạy ngoài Docker); file mặc định là `backend/data/vault.db`. MySQL là lựa chọn chính cho production. Keycloak luôn dùng DB riêng của nó.
