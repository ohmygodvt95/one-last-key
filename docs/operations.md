# Vận hành My Password

Máy chủ chỉ cần Docker. Không cần clone repo hay build gì: các image được dựng sẵn trên GitHub Container Registry và mọi thao tác đi qua lệnh `mp`.

## Cài đặt (một lệnh)

1. Trỏ DNS (bản ghi A/AAAA) của tên miền, ví dụ `vault.example.com`, về máy chủ; mở cổng 80 và 443.
2. Chạy trên máy chủ:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/my-password/main/deploy/install.sh | sudo bash
   ```

   Lệnh này:
   - cài Docker nếu máy chưa có;
   - tải `compose.yaml` và lệnh `mp` vào `/opt/my-password`;
   - hỏi tên miền và email được phép dùng;
   - tự sinh mọi mật khẩu nội bộ;
   - khởi động và chờ tới khi mọi dịch vụ sẵn sàng.

   Muốn chạy không cần trả lời câu hỏi thì truyền sẵn tham số:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/my-password/main/deploy/install.sh | sudo bash -s -- --domain vault.example.com --email ban@gmail.com --yes
   ```

3. Tạo tài khoản đăng nhập:

   ```bash
   sudo mp add-user ban@gmail.com
   ```

   Lệnh in ra một mật khẩu đăng nhập tạm thời, bạn sẽ phải đổi nó ở lần đăng nhập đầu. Mật khẩu này khác với master password của kho, thứ bạn tự đặt sau khi đăng nhập.

4. Mở `https://vault.example.com`. Chứng chỉ TLS được cấp tự động.

### Đăng nhập bằng Google (tùy chọn)

1. Trên Google Cloud Console, tạo OAuth client loại *Web application* với redirect URI `https://<tên miền>/auth/realms/my-password/broker/google/endpoint`.
2. Chạy lại setup kèm thông tin client:

   ```bash
   sudo mp setup --google-client-id <ID> --google-client-secret <SECRET>
   ```

Realm Keycloak chỉ được nạp ở lần khởi động đầu. Nếu đã cài trước đó, hãy bật provider Google trong trang quản trị Keycloak (xem bên dưới).

## Cập nhật (một lệnh)

```bash
sudo mp update
```

Lệnh này lần lượt:
1. sao lưu cả hai cơ sở dữ liệu;
2. tải image mới và khởi động lại;
3. chờ tới khi mọi dịch vụ sẵn sàng.

Nếu bản mới không khởi động được, nó **tự quay lại bản trước**. Bạn cũng có thể chủ động quay lại:

```bash
sudo mp rollback
```

Chọn một phiên bản cụ thể (mặc định là `latest`, tức bản phát hành mới nhất):

```bash
sudo mp update --version v1.2.0
```

Tự cập nhật lúc 03:17 hằng đêm:

```bash
sudo mp auto-update on
```

## Sao lưu và khôi phục

```bash
sudo mp backup
```

```bash
sudo mp restore /opt/my-password/backups/my-password-YYYYMMDD-HHMMSS.sql.gz
```

- Bản sao lưu nằm trong `/opt/my-password/backups/` và được giữ 30 ngày (đổi bằng biến `KEEP_DAYS`).
- Lệnh khôi phục sẽ sao lưu dữ liệu hiện tại trước khi ghi đè.
- Bản dump chỉ chứa bản mã và khóa đã bọc. Dù vậy, vẫn nên chép thư mục `backups/` sang một nơi khác máy chủ.
- Mỗi người dùng nên tự giữ một file xuất JSON mã hóa (Cài đặt → Xuất dữ liệu).

## Lệnh khác

| Lệnh | Việc |
|---|---|
| `mp status` | Phiên bản, tên miền, trạng thái từng dịch vụ |
| `mp logs [api\|keycloak\|caddy\|mysql]` | Xem log |
| `mp version` | Phiên bản đang chạy |

Cấu hình nằm trong `/opt/my-password/.env` (quyền 600). Sau khi sửa file này, chạy `sudo mp setup` để áp dụng; setup giữ nguyên các mật khẩu đã sinh.

## Trang quản trị Keycloak

`/auth/admin` bị chặn với mọi IP ngoài `ADMIN_ALLOW_CIDR` (mặc định không ai từ bên ngoài vào được). Hầu hết việc thường ngày đã có lệnh `mp add-user`. Khi thật sự cần vào trang quản trị:

1. Đặt `ADMIN_ALLOW_CIDR=<IP của bạn>/32` trong `.env`.
2. Chạy `sudo mp setup`.
3. Đăng nhập bằng tài khoản `admin`; mật khẩu là `KEYCLOAK_ADMIN_PASSWORD` trong `.env`.

## Extension trình duyệt

Mỗi bản phát hành trên GitHub (tab *Releases*) có file `my-password-extension-vX.Y.Z.zip`.

1. Giải nén file.
2. Mở `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`), bật *Developer mode*, chọn *Load unpacked* rồi trỏ tới thư mục vừa giải nén.
3. Bấm biểu tượng My Password, nhập `https://<tên miền>`, đăng nhập và mở khóa.

ID của extension cố định (`nppnocpnpddidnhpgpbjkmmcnmoooohk`) và đã được khai báo sẵn trong Keycloak.

## Phát hành phiên bản mới (cho người phát triển)

- Mỗi lần push lên `main`, GitHub Actions dựng image tag `edge`.
- Tạo tag `vX.Y.Z` (ví dụ `git tag v1.0.0 && git push origin v1.0.0`) sẽ dựng image `X.Y.Z` và `latest` cho amd64 và arm64, rồi đính kèm file zip extension vào GitHub Release.
- **Lần đầu:** GitHub tạo các package ở chế độ riêng tư. Hãy vào trang repo → *Packages* → từng package `my-password-api`, `-web`, `-keycloak` → *Package settings* → *Change visibility* → *Public*, để máy chủ tải được image mà không cần đăng nhập.

Muốn tự build từ mã nguồn thay vì tải image:

```bash
docker compose -f deploy/compose.yaml -f deploy/compose.build.yaml --env-file /opt/my-password/.env up -d --build
```

## Giới hạn và bảo mật vận hành

- API giới hạn 300 request/phút cho mỗi người dùng và 300 request/phút cho mỗi IP với route công khai.
- Mục trong thùng rác bị xóa hẳn sau 30 ngày.
- Không có cách nào khôi phục kho nếu người dùng mất cả master password lẫn khóa khôi phục. Đây là chủ đích của mô hình zero-knowledge.
