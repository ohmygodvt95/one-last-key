# Vận hành My Password

Tài liệu này dành cho người tự host. Mọi lệnh chạy trên máy chủ, từ thư mục gốc của repo.

## Kiến trúc production

```
Internet ──HTTPS──▶ caddy (TLS tự động, web vault tĩnh, CSP)
                      ├─ /api/*  → api (Go)      ─┐
                      └─ /auth/* → keycloak       ├─ mysql (2 DB: vault, keycloak)
                                                  ┘
```

- Máy chủ chỉ giữ bản mã. Master password và khóa kho không bao giờ rời trình duyệt.
- Một tên miền duy nhất (ví dụ `vault.example.com`) cho web vault, API và Keycloak (dưới `/auth`).

## Triển khai lần đầu

1. Trỏ DNS (bản ghi A/AAAA) của tên miền về máy chủ; mở cổng 80 và 443.
2. Cài Docker với Compose v2.
3. Tạo file cấu hình rồi điền các giá trị bí mật (mỗi mật khẩu một chuỗi ngẫu nhiên, ví dụ `openssl rand -base64 32`):

   ```bash
   cp deploy/.env.prod.example deploy/.env.prod
   ```

   Nên đặt `ALLOWED_EMAILS` bằng email của bạn. Nếu để trống, bất kỳ ai đăng nhập được vào Keycloak (kể cả bằng Google) đều tạo được kho trên máy chủ của bạn.
4. Khởi động:

   ```bash
   docker compose -f deploy/compose.prod.yaml --env-file deploy/.env.prod up -d --build
   ```

5. Mở `https://<tên miền>`. Lần khởi động đầu, Keycloak mất khoảng 1 phút để sẵn sàng.

### Tài khoản đăng nhập

Realm `my-password` được nhập từ `deploy/keycloak-prod/realm-my-password.json` ở lần khởi động đầu tiên. File này giống realm dev nhưng không có người dùng thử. Nếu sửa realm dev, chạy `node deploy/sync-prod-realm.mjs` để cập nhật nó (`pnpm test` sẽ báo nếu bạn quên). Bạn có hai cách cấp tài khoản:

- **Google:**
  1. Tạo OAuth client trên Google Cloud với redirect URI `https://<tên miền>/auth/realms/my-password/broker/google/endpoint`.
  2. Đặt `GOOGLE_IDP_ENABLED=true`, `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` trong `.env.prod` trước lần khởi động đầu.
  3. Nếu Keycloak đã chạy trước đó, bật provider trong trang quản trị thay vì sửa file.
- **Tài khoản Keycloak thường:** tạo trong trang quản trị Keycloak.

### Trang quản trị Keycloak

`/auth/admin` và realm `master` bị Caddy chặn với mọi IP ngoài `ADMIN_ALLOW_CIDR` (mặc định không ai từ bên ngoài vào được). Để quản trị, bạn có hai cách:

- Tạm thời đặt `ADMIN_ALLOW_CIDR=<IP của bạn>/32` rồi chạy `docker compose ... up -d caddy`.
- Dùng SSH tunnel:

  ```bash
  ssh -L 8443:localhost:443 <máy chủ>
  ```

Tài khoản quản trị là `admin`, mật khẩu là `KEYCLOAK_ADMIN_PASSWORD`.

## Extension trình duyệt

Extension có ID cố định `nppnocpnpddidnhpgpbjkmmcnmoooohk` (sinh từ khóa công khai trong manifest), đã được khai báo sẵn trong client `vault-extension` của Keycloak.

1. Build trên máy có Node 22 và pnpm:

   ```bash
   pnpm install && pnpm --filter extension build
   ```

2. Mở `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`), bật *Developer mode*, chọn *Load unpacked* và trỏ tới `apps/extension/dist`.
3. Bấm biểu tượng My Password, nhập `https://<tên miền>`, đăng nhập, rồi mở khóa.

## Sao lưu và khôi phục

`deploy/backup.sh` dump cả hai DB (kho và Keycloak) ra `deploy/backups/` và giữ 30 ngày (đổi bằng biến `KEEP_DAYS`). Chạy hằng ngày bằng cron:

```bash
crontab -e
```

```
17 3 * * * /đường/dẫn/my-password/deploy/backup.sh >> /var/log/my-password-backup.log 2>&1
```

Bản dump chỉ chứa bản mã và khóa đã bọc. Dù vậy, vẫn nên lưu nó ở nơi khác máy chủ (ổ ngoài, object storage có mã hóa).

Ngoài ra, mỗi người dùng nên tự giữ một **file xuất JSON mã hóa** (Cài đặt → Xuất dữ liệu): đó là bản sao lưu đọc được độc lập với máy chủ.

Khôi phục từ bản dump:

```bash
docker compose -f deploy/compose.prod.yaml --env-file deploy/.env.prod stop api keycloak
```

```bash
gunzip -c deploy/backups/my-password-YYYYMMDD-HHMMSS.sql.gz | docker compose -f deploy/compose.prod.yaml --env-file deploy/.env.prod exec -T mysql sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD"'
```

```bash
docker compose -f deploy/compose.prod.yaml --env-file deploy/.env.prod start keycloak api
```

## Cập nhật phiên bản

```bash
git pull && docker compose -f deploy/compose.prod.yaml --env-file deploy/.env.prod up -d --build
```

Schema của API tự migrate khi khởi động (chỉ thêm cột/bảng). Hãy sao lưu trước mỗi lần cập nhật.

## Giới hạn và bảo mật vận hành

- API giới hạn 300 request/phút cho mỗi người dùng và 300 request/phút cho mỗi IP với route công khai; vượt giới hạn trả `429 rate_limited`.
- Mục trong thùng rác bị xóa hẳn sau 30 ngày (job chạy mỗi giờ).
- Đổi `KEYCLOAK_ADMIN_PASSWORD` sau lần khởi động đầu không có tác dụng (biến này chỉ dùng khi tạo admin lần đầu); hãy đổi trong trang quản trị.
- Không có cách nào khôi phục kho nếu người dùng mất cả master password lẫn khóa khôi phục. Đây là chủ đích của mô hình zero-knowledge.
