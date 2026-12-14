# Vận hành One Last Key

Máy chủ chỉ cần Docker. Không cần clone repo hay build gì: các image được dựng sẵn trên GitHub Container Registry và mọi thao tác đi qua lệnh `mp`.

## Cài đặt (một lệnh)

1. Trỏ DNS (bản ghi A/AAAA) của **hai** tên miền về máy chủ: tên miền chính, ví dụ `onelastkey.com`, và tên miền trang đăng nhập, mặc định là `sso.<tên miền>` (ví dụ `sso.onelastkey.com`); mở cổng 80 và 443. Xem [Hai tên miền](#hai-tên-miền).
2. Chạy trên máy chủ:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/one-last-key/main/deploy/install.sh | sudo bash
   ```

   Lệnh này:
   - cài Docker nếu máy chưa có;
   - tải `compose.yaml` và lệnh `mp` vào `/opt/my-password`;
   - hỏi tên miền, tên miền trang đăng nhập và email được phép dùng;
   - tự sinh mọi mật khẩu nội bộ;
   - khởi động và chờ tới khi mọi dịch vụ sẵn sàng.

   Muốn chạy không cần trả lời câu hỏi thì truyền sẵn tham số:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/one-last-key/main/deploy/install.sh | sudo bash -s -- --domain onelastkey.com --sso-domain sso.onelastkey.com --email ban@gmail.com --yes
   ```

3. Tạo tài khoản đăng nhập:

   ```bash
   sudo mp add-user ban@gmail.com
   ```

   Lệnh in ra một mật khẩu đăng nhập tạm thời, bạn sẽ phải đổi nó ở lần đăng nhập đầu. Mật khẩu này khác với master password của kho, thứ bạn tự đặt sau khi đăng nhập.

4. Mở `https://onelastkey.com`. Chứng chỉ TLS của cả hai tên miền được cấp tự động.

### Đăng nhập bằng Google (tùy chọn)

1. Trên Google Cloud Console, tạo OAuth client loại *Web application* với redirect URI `https://<tên miền đăng nhập>/realms/onelastkey/broker/google/endpoint` (ví dụ `https://sso.onelastkey.com/realms/onelastkey/broker/google/endpoint`).
2. Chạy lại setup kèm thông tin client:

   ```bash
   sudo mp setup --google-client-id <ID> --google-client-secret <SECRET>
   ```

Realm Keycloak chỉ được nạp ở lần khởi động đầu. Nếu đã cài trước đó, hãy bật provider Google trong Keycloak (xem [Trang quản trị Keycloak](#trang-quản-trị-keycloak)).

Khi Google được bật, nút trên trang chủ chuyển thẳng sang Google, không qua form đăng nhập của Keycloak.

### Google Tag Manager (tùy chọn)

Đặt `GTM_ID=GTM-XXXXXXX` trong `.env` rồi chạy `sudo mp setup`. Web vault, trang liên hệ và trang quyền riêng tư sẽ nạp container đó trên mọi trang, kể cả trang kho, và CSP mở thêm cho `www.googletagmanager.com` và Google Analytics. Trang quyền riêng tư tự thêm mục "Thống kê truy cập".

Mọi tag trong container chạy ngay cạnh kho đã giải mã, nên chỉ thêm tag bạn tin. CSP chỉ cho phép Google Tag Manager và Google Analytics; tag của dịch vụ khác (Facebook Pixel, Google Ads…) sẽ bị chặn cho tới khi thêm tên miền của chúng vào `GTM_CSP` trong `compose.yaml`. Bỏ `GTM_ID` để tắt.

### Thêm GitHub, Facebook và ẩn đăng nhập bằng mật khẩu (tùy chọn)

Keycloak còn có sẵn provider `github`, `facebook`, `microsoft`… Thêm từng cái bằng `kcadm` (xem [Trang quản trị Keycloak](#trang-quản-trị-keycloak) để đăng nhập `kcadm` trước). Ví dụ với GitHub:

1. Trên GitHub (Settings → Developer settings → OAuth Apps), tạo app với *Authorization callback URL* là `https://<SSO_DOMAIN>/realms/onelastkey/broker/github/endpoint`. Facebook dùng `.../broker/facebook/endpoint`.
2. Tạo provider:

   ```bash
   kc() { sudo docker compose --env-file .env exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@"; }
   kc create identity-provider/instances -r onelastkey -s alias=github -s providerId=github -s enabled=true \
     -s trustEmail=true -s firstBrokerLoginFlowAlias="first broker login" \
     -s config.clientId=<ID> -s config.clientSecret=<SECRET> -s config.syncMode=IMPORT
   ```

Khi đã có nhiều cách đăng nhập, đặt `GOOGLE_DIRECT=false` trong `.env` rồi chạy `sudo mp setup`. Khi đó nút trên trang chủ mở trang đăng nhập của Keycloak để người dùng chọn Google, GitHub hay Facebook, thay vì chuyển thẳng sang Google. Phần "Miễn phí" trên trang chủ cũng thôi ghi "Đăng nhập bằng Google".

Để trang đăng nhập chỉ còn các nút Google, GitHub, Facebook, không còn ô username/password: đặt `KC_HIDE_PASSWORD_LOGIN=true` trong `.env` rồi chạy `sudo mp setup` (Keycloak khởi động lại). Nếu không có provider nào đang bật, form vẫn hiện, để không ai bị khóa ngoài.

Trước khi bật, hãy chắc rằng mọi tài khoản đều đã liên kết với một provider. Việc này chỉ ẩn form trên giao diện: người còn mật khẩu Keycloak vẫn đăng nhập được nếu tự gửi form lên Keycloak. Muốn tắt hẳn thì xóa credential mật khẩu của họ trong Keycloak.

Lệnh `mp add-user` tạo tài khoản bằng mật khẩu, nên không dùng được khi form đã ẩn.

### Mở cho mọi người

Mặc định chỉ những email trong danh sách cho phép mới tạo được kho. Muốn ai có tài khoản Google cũng tự vào dùng được:

```bash
sudo mp setup --open --google-client-id <ID> --google-client-secret <SECRET>
```

- Người lạ vào `https://<tên miền>` sẽ thấy trang giới thiệu, bấm "Đăng nhập bằng Google" là bắt đầu dùng.
- Mỗi người tạo được tối đa 5000 mục (mục trong thùng rác vẫn tính tới khi bị xóa hẳn). Đổi bằng `MAX_ITEMS_PER_USER=<số>` trong `/opt/my-password/.env` rồi `sudo mp setup`; `0` là không giới hạn.
- Trang điều khoản và quyền riêng tư nằm ở `https://<tên miền>/privacy`.
- `mp add-user` vẫn dùng được (tài khoản mật khẩu) và không làm đóng chế độ mở.
- Quay lại chế độ chỉ người được mời: `sudo mp setup --email ban@gmail.com`.

## Cập nhật (một lệnh)

```bash
sudo mp update
```

Lệnh này lần lượt:
1. sao lưu cả hai cơ sở dữ liệu (sao lưu thất bại thì dừng, không đổi gì);
2. tải image mới cùng `compose.yaml` của đúng bản phát hành đó (tải thất bại thì cũng không đổi gì);
3. khởi động lại và chờ tới khi mọi dịch vụ sẵn sàng.

Nếu bản mới không khởi động được, nó **tự quay lại bản trước** (cả image lẫn `compose.yaml`). Bạn cũng có thể chủ động quay lại:

```bash
sudo mp rollback
```

Quay lại chỉ đổi phần mềm, không đổi dữ liệu. Nếu bản mới đã kịp đổi cấu trúc dữ liệu, hãy khôi phục bản sao lưu được tạo ngay trước lần cập nhật (`mp update` in ra đường dẫn của nó).

Chọn một phiên bản cụ thể (mặc định là `latest`, tức bản phát hành mới nhất):

```bash
sudo mp update --version v1.2.0
```

Phiên bản đã chọn được ghi vào `.env` là `MP_CHANNEL`. Sau khi quay lại, `mp update` (và cập nhật tự động) sẽ thử lại đúng kênh đó khi có bản sửa. Cập nhật khi không có gì mới sẽ không làm mất bản để quay lại.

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
- Mỗi bản sao lưu được kiểm tra là đầy đủ; lệnh trả lỗi nếu MySQL không chạy hoặc bản dump bị cắt.
- Lệnh khôi phục kiểm tra file trước, sao lưu dữ liệu hiện tại, rồi thay **toàn bộ** hai cơ sở dữ liệu bằng nội dung trong file (bảng không có trong file sẽ bị xóa).
- Kho mật khẩu trong bản sao lưu chỉ là bản mã và khóa đã bọc, nhưng phần Keycloak thì chứa bí mật của máy chủ: hash mật khẩu đăng nhập, khóa ký của realm, client secret (kể cả của Google). Thư mục `backups/` và các file trong đó chỉ root đọc được; khi chép sang nơi khác (nên làm), hãy giữ chúng riêng tư như chính `.env`.
- Mỗi người dùng nên tự giữ một file xuất JSON mã hóa (Cài đặt → Xuất dữ liệu).

## Lệnh khác

| Lệnh | Việc |
|---|---|
| `mp status` | Phiên bản, hai tên miền, trạng thái từng dịch vụ |
| `mp logs [api\|keycloak\|caddy\|mysql]` | Xem log |
| `mp version` | Phiên bản đang chạy |

Cấu hình nằm trong `/opt/my-password/.env` (quyền 600). Sau khi sửa file này, chạy `sudo mp setup` để áp dụng; setup giữ nguyên các mật khẩu đã sinh.

## Hai tên miền

| Địa chỉ | Phục vụ |
|---|---|
| `https://<DOMAIN>` (ví dụ `https://onelastkey.com`) | Web vault và API (`/api/*`). Không còn `/auth`. |
| `https://<SSO_DOMAIN>` (ví dụ `https://sso.onelastkey.com`) | Keycloak, ở đường dẫn gốc. Issuer OIDC là `https://<SSO_DOMAIN>/realms/onelastkey`. |

- `SSO_DOMAIN` nằm trong `.env`; mặc định là `sso.<DOMAIN>`. Đổi bằng `sudo mp setup --sso-domain <tên>`.
- Cả hai tên phải có bản ghi DNS trỏ về máy chủ thì Caddy mới xin được chứng chỉ TLS.
- Nên để `SSO_DOMAIN` là tên miền con của `DOMAIN` (cùng site). Web vault khôi phục phiên đăng nhập qua một iframe ẩn tới Keycloak; nếu hai tên thuộc hai site khác nhau, trình duyệt chặn cookie bên thứ ba sẽ bắt người dùng đăng nhập lại sau mỗi lần tải lại trang.
- Trên `SSO_DOMAIN`, bên ngoài chỉ vào được `/realms/onelastkey/*` (đăng nhập) và `/resources/*` (file giao diện). Mọi đường dẫn khác (trang quản trị, realm `master`, health, metrics, `/`) trả về 404.
- Trang đăng nhập chỉ cho phép đúng origin `https://<DOMAIN>` nhúng nó trong iframe (`frame-ancestors` của realm); các trang khác không nhúng được.

## Trang quản trị Keycloak

Trang quản trị (`https://<SSO_DOMAIN>/admin/`) không mở ra ngoài: mọi IP ngoài `ADMIN_ALLOW_CIDR` nhận 404 (mặc định không ai từ bên ngoài vào được). Hầu hết việc thường ngày đã có lệnh `mp add-user`. Khi cần hơn thế, có hai cách.

**Cách 1 — dòng lệnh, không mở gì ra ngoài (nên dùng):**

```bash
cd /opt/my-password
sudo docker compose --env-file .env exec keycloak sh -c '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD"'
sudo docker compose --env-file .env exec keycloak /opt/keycloak/bin/kcadm.sh get realms/onelastkey --fields realm,displayName,loginTheme
```

Lệnh đầu đăng nhập (phiên được giữ trong container tới khi nó khởi động lại); sau đó chạy lệnh `kcadm.sh` nào cũng được, ví dụ bật Google cho một bản cài có sẵn:

```bash
sudo docker compose --env-file .env exec keycloak /opt/keycloak/bin/kcadm.sh update identity-provider/instances/google -r onelastkey -s enabled=true -s config.clientId=<ID> -s config.clientSecret=<SECRET>
```

**Cách 2 — trang quản trị trên trình duyệt:**

1. Đặt `ADMIN_ALLOW_CIDR=<IP của bạn>/32` trong `.env`. IP được so với địa chỉ kết nối trực tiếp tới Caddy, nên header `X-Forwarded-For` không mở khóa được; vì thế cách này không dùng được khi máy chủ nằm sau CDN hay proxy khác.
2. Chạy `sudo mp setup`.
3. Mở `https://<SSO_DOMAIN>/admin/` và đăng nhập bằng tài khoản `admin`; mật khẩu là `KEYCLOAK_ADMIN_PASSWORD` trong `.env`.
4. Xong việc thì xóa `ADMIN_ALLOW_CIDR` và chạy lại `sudo mp setup`.

## Chuyển một bản cài có sẵn sang tên miền mới / máy chủ SSO riêng

Keycloak chỉ nạp file realm ở lần khởi động đầu tiên; realm đã có trong cơ sở dữ liệu **không** được nạp lại. Vì vậy với một bản cài có sẵn, tên realm, redirect URI, web origin và header bảo mật phải được sửa bằng `kcadm`. Các bản trước dùng realm `my-password` dưới `https://<DOMAIN>/auth`; bản này dùng realm `onelastkey` ở `https://<SSO_DOMAIN>`. Cho tới khi làm xong các bước dưới đây, người dùng không đăng nhập được, nên hãy tắt cập nhật tự động (`sudo mp auto-update off`) trước khi nâng cấp qua bản này.

1. Trỏ DNS của tên miền mới và của `SSO_DOMAIN` về máy chủ.
2. Sao lưu, ghi tên miền vào `.env` và nâng cấp:

   ```bash
   sudo mp backup
   sudo mp update
   sudo mp setup --domain onelastkey.com --sso-domain sso.onelastkey.com
   ```

3. Sửa realm đang có (thay `onelastkey.com` bằng tên miền của bạn). Từ bản này Keycloak nghe ở đường dẫn gốc, nên `--server` không còn `/auth`:

   ```bash
   cd /opt/my-password
   kc() { sudo docker compose --env-file .env exec -T keycloak "$@"; }
   kc sh -c '/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master --user admin --password "$KC_BOOTSTRAP_ADMIN_PASSWORD"'

   # Tên realm. Lần khởi động sau `mp update`, Keycloak thấy chưa có realm `onelastkey` nên đã nạp một
   # realm `onelastkey` MỚI, TRỐNG (không có người dùng) cạnh realm cũ. Phải xóa realm trống đó rồi mới
   # đổi tên realm cũ; nếu bỏ qua, mọi người đăng nhập vào realm trống và thấy một kho rỗng.
   # Chỉ chạy khi realm `my-password` còn tồn tại (lệnh đầu in ra tên realm):
   kc /opt/keycloak/bin/kcadm.sh get realms/my-password --fields realm \
     && kc /opt/keycloak/bin/kcadm.sh delete realms/onelastkey \
     && kc /opt/keycloak/bin/kcadm.sh update realms/my-password -s realm=onelastkey
   # Tên hiển thị, giao diện đăng nhập.
   kc /opt/keycloak/bin/kcadm.sh update realms/onelastkey -s 'displayName=One Last Key' -s loginTheme=onelastkey

   # Chỉ web vault được nhúng trang đăng nhập trong iframe (đăng nhập ngầm).
   kc /opt/keycloak/bin/kcadm.sh update realms/onelastkey \
     -s "browserSecurityHeaders.contentSecurityPolicy=frame-src 'self'; frame-ancestors 'self' https://onelastkey.com; object-src 'none';" \
     -s 'browserSecurityHeaders.xFrameOptions='

   # Redirect URI, web origin và post-logout URI của client web.
   id=$(kc /opt/keycloak/bin/kcadm.sh get clients -r onelastkey -q clientId=vault-web --fields id --format csv --noquotes | tr -d '\r')
   kc /opt/keycloak/bin/kcadm.sh update "clients/$id" -r onelastkey \
     -s 'redirectUris=["https://onelastkey.com/*"]' \
     -s 'webOrigins=["https://onelastkey.com"]' \
     -s 'attributes."post.logout.redirect.uris"=https://onelastkey.com/*'
   ```

4. Nếu dùng Google: trong Google Cloud Console, thêm redirect URI mới `https://sso.onelastkey.com/realms/onelastkey/broker/google/endpoint` cho OAuth client.
5. Kiểm tra: `curl -s https://onelastkey.com/api/v1/config` phải trả về `"oidcIssuer":"https://sso.onelastkey.com/realms/onelastkey"`, và `curl -s https://sso.onelastkey.com/realms/onelastkey/.well-known/openid-configuration` phải trả về cùng issuer đó.

Ghi chú:

- Tài khoản, mật khẩu đăng nhập và kho của người dùng được giữ nguyên; mọi người chỉ phải đăng nhập lại (token cũ mang issuer cũ).
- Extension lấy issuer từ máy chủ. Nếu đổi `DOMAIN`, người dùng nhập lại địa chỉ máy chủ mới trong extension; nếu chỉ tách SSO thì chỉ cần đăng nhập lại.
- Client `vault-extension` không phụ thuộc tên miền nên không cần sửa.
- Thư mục `/opt/my-password`, tên project Docker, tên image, tên file sao lưu và lệnh `mp` giữ nguyên tên cũ; đó là định danh nội bộ, không phải tên sản phẩm.

## Extension trình duyệt

Người dùng cài extension từ Chrome Web Store: https://chromewebstore.google.com/detail/one-last-key/mempjfbmfkmmclhkkimildfjnliingbn (Edge, Brave và các trình duyệt Chromium khác cũng cài được từ đây). Trang chủ, màn hình kho trống và Hướng dẫn sử dụng đều trỏ tới trang này (`EXTENSION_URL` trong `apps/web/src/links.ts`); trang web không còn tự phát file zip. Bản mới lên store bằng file `*-store.zip` (tạo bởi `apps/extension/scripts/store-zip.sh`, bỏ trường `key` của manifest), tải lên ở Chrome Web Store Developer Dashboard.

Để cài tay (thử bản chưa lên store hoặc dùng máy chủ riêng): mỗi bản phát hành trên GitHub (tab *Releases*) có file `one-last-key-extension-vX.Y.Z.zip`. Ngoài ra, mỗi lần `main` có thay đổi liên quan tới extension, GitHub Actions (`.github/workflows/extension.yml`) tự build và cập nhật bản phát hành thử `extension-edge` với file `one-last-key-extension-edge.zip` (bản mới nhất, chưa gắn phiên bản); pull request thì có file zip trong mục *Artifacts* của lần chạy.

1. Giải nén file.
2. Mở `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`), bật *Developer mode*, chọn *Load unpacked* rồi trỏ tới thư mục vừa giải nén.
3. Bấm biểu tượng One Last Key, đăng nhập và mở khóa. Extension tự kết nối tới `https://onelastkey.com`; dùng máy chủ riêng thì bấm "Đổi máy chủ" và nhập `https://<tên miền>`.

ID của extension cố định (`nppnocpnpddidnhpgpbjkmmcnmoooohk`) và đã được khai báo sẵn trong Keycloak. Bản trên Chrome Web Store có ID riêng (`mempjfbmfkmmclhkkimildfjnliingbn`), cũng đã khai báo trong client `vault-extension`.

### Tải lên cửa hàng extension (Chrome Web Store, Edge Add-ons)

Cửa hàng từ chối manifest có trường `key`, nên dùng file `…-store.zip` (cùng bản build, đã bỏ `key`): có sẵn trong mỗi bản phát hành và trong `extension-edge`, hoặc tự tạo:

```bash
pnpm --filter extension build && apps/extension/scripts/store-zip.sh one-last-key-extension-store.zip
```

Bản cài từ cửa hàng được cửa hàng ký bằng khóa riêng nên có **ID khác** với bản nạp thủ công. Sau lần tải lên đầu tiên, lấy ID ở trang quản lý của cửa hàng rồi thêm vào client `vault-extension` trong Keycloak (*Valid redirect URIs*: `chrome-extension://<ID>/callback.html`, *Valid post logout redirect URIs*: như trên, *Web origins*: `chrome-extension://<ID>`), đồng thời thêm vào `deploy/keycloak/realm-onelastkey.json`. Chưa thêm thì bản cài từ cửa hàng không đăng nhập được. Mỗi lần tải bản mới lên cửa hàng phải tăng `version` trong `apps/extension/public/manifest.json`.

Bản phát hành tự kết nối tới `https://onelastkey.com` ở lần mở đầu tiên. Người dùng máy chủ riêng bấm "Đổi máy chủ" ở màn hình đăng nhập rồi nhập địa chỉ của mình. Nếu bạn tự host và muốn phát cho người dùng một bản trỏ sẵn về máy chủ của mình, tự build extension với biến `VITE_DEFAULT_SERVER_URL` (đặt rỗng thì popup hỏi địa chỉ trước):

```bash
VITE_DEFAULT_SERVER_URL=https://vault.example.com pnpm --filter extension build
```

## Phát hành phiên bản mới (cho người phát triển)

- Mỗi lần push lên `main`, GitHub Actions dựng image tag `edge`.
- Tạo tag `vX.Y.Z` (ví dụ `git tag v1.0.0 && git push origin v1.0.0`) sẽ dựng image `vX.Y.Z` và `latest` cho amd64 và arm64 (tag thử nghiệm như `v1.0.0-rc1` không đổi `latest`), rồi đính kèm file zip extension vào GitHub Release.
- **Lần đầu:** GitHub tạo các package ở chế độ riêng tư. Hãy vào trang repo → *Packages* → từng package `my-password-api`, `-web`, `-keycloak` → *Package settings* → *Change visibility* → *Public*, để máy chủ tải được image mà không cần đăng nhập.

Muốn tự build từ mã nguồn thay vì tải image:

```bash
docker compose -f deploy/compose.yaml -f deploy/compose.build.yaml --env-file /opt/my-password/.env up -d --build
```

## Giới hạn và bảo mật vận hành

- API giới hạn 300 request/phút cho mỗi người dùng và 300 request/phút cho mỗi IP với route công khai.
- Mục trong thùng rác bị xóa hẳn sau 30 ngày.
- Không có cách nào khôi phục kho nếu người dùng mất cả master password lẫn khóa khôi phục. Đây là chủ đích của mô hình zero-knowledge.
