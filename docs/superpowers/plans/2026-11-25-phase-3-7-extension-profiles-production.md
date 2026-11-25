# Giai đoạn 3–7: Extension, hồ sơ autofill, production — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extension Chromium MV3 đăng nhập, mở khóa, đồng bộ, điền thông minh, phát hiện và lưu tài khoản mới, sinh mật khẩu trong trang, điền hồ sơ; web vault quản lý hồ sơ, đổi master password, tự khóa, xóa tài khoản; triển khai production bằng docker compose.

**Architecture:** `apps/extension` (Vite, React cho popup và giao diện trong trang) dùng lại `packages/core`. Service worker giữ phiên và kho; mọi trạng thái nằm trong `chrome.storage` (vì MV3 có thể tắt service worker): `storage.local` giữ URL server, refresh token, tài khoản (khóa đã bọc) và cache bản mã; `storage.session` giữ khóa kho khi đang mở khóa và các trạng thái tạm (chờ lưu, chờ điền bước 2). Content script chỉ phát hiện trường, vẽ biểu tượng, điền và bắt sự kiện gửi; danh sách tài khoản hiển thị trong iframe thuộc origin của extension. Origin của frame luôn lấy từ `sender` do trình duyệt cung cấp.

**Tech Stack:** như trước; extension build bằng Vite (popup/iframe/callback dạng trang, service worker dạng ES module, content script dạng IIFE); Playwright `launchPersistentContext` với `channel: 'chromium'` để nạp extension; trang mẫu phục vụ bằng server tĩnh Node trên hai origin (`localhost:8090`, `127.0.0.1:8091`).

**Spec:** `docs/superpowers/specs/2026-11-25-password-manager-design.md` (§8 xác thực extension, §10 offline, §12 extension, §13 triển khai)

## Global Constraints

- Không tự điền khi tải trang; luôn cần người dùng chọn (trừ bước 2 của form nhiều bước sau khi đã chọn ở bước 1, trong 3 phút, cùng tên miền).
- Content script chỉ nhận đúng tài khoản người dùng chọn cho origin của frame đó; danh sách tên/username chỉ hiển thị trong iframe extension.
- Origin của frame lấy từ `sender.url`/`sender.origin`, không tin dữ liệu trang gửi.
- Mục `https` gặp trang `http` → cảnh báo và cần xác nhận.
- Khóa kho chỉ ở `chrome.storage.session` (bộ nhớ, content script không đọc được); cache bản mã và refresh token ở `chrome.storage.local`.
- Tự khóa mặc định 15 phút không dùng (`chrome.alarms`), chỉnh được qua mục settings `autoLockMinutes` (1–240).
- Chờ lưu chỉ giữ tối đa 5 phút trong `storage.session`.
- So khớp mặc định theo eTLD+1; tùy chọn đúng host.
- Extension ID cố định bằng trường `key` trong manifest; Keycloak client `vault-extension` chỉ chấp nhận redirect `chrome-extension://<ID>/callback.html`.
- Production: TLS tự động (Caddy), CSP chặt cho web vault, không secret trong repo, giới hạn tần suất API.

## Review Focus

1. **Trang đăng nhập dựng form muộn (SPA) hoặc nằm trong iframe khác origin** → biểu tượng vẫn hiện; menu chỉ liệt kê tài khoản của origin iframe. (Task 4 e2e `spa form`, `cross-origin iframe`.)
2. **Service worker bị tắt giữa chừng** → mở popup lại vẫn mở khóa (nếu chưa hết hạn), dữ liệu còn. (Task 3 e2e `survives service worker restart`.)
3. **Trang độc hại giả origin** (gửi message giả, đọc DOM menu) → không lấy được danh sách hay mật khẩu. (Task 4 unit `origin comes from sender`; e2e kiểm tra DOM trang không chứa username trong menu.)
4. **Đăng nhập thất bại vẫn hỏi lưu**, mật khẩu đổi → hỏi cập nhật; trang trong danh sách "không bao giờ" → không hỏi. (Task 5.)
5. **Offline**: server không tới được → vẫn mở khóa và điền từ cache; ghi bị chặn kèm thông báo. (Task 3 e2e `offline unlock`.)

---

### Task 1: Hạ tầng cho extension (backend + realm + ID)

**Files:** Modify `backend/internal/config/config.go`, `backend/internal/api/server.go`; Create `backend/internal/api/config_test.go`; Create `apps/extension/key.pem.pub` (khóa công khai), `apps/extension/scripts/extension-id.mjs`; Modify `deploy/keycloak/realm-my-password.json`.

- `GET /api/v1/config` (không cần token) → `{ "oidcIssuer": string, "extensionClientId": string }` từ `OIDC_PUBLIC_ISSUER` (mặc định `OIDC_ISSUER`) và `OIDC_EXTENSION_CLIENT_ID` (mặc định `vault-extension`).
- Realm: client `vault-extension` redirect `chrome-extension://<ID>/callback.html`, web origin `chrome-extension://<ID>`, scope tùy chọn `offline_access`, phiên offline 30 ngày.
- [ ] Test `TestConfigIsPublic` (không token → 200, đúng trường), `TestConfigDoesNotShadowAuth` (`/api/v1/account` vẫn 401). FAIL → cài đặt → PASS. Commit.

### Task 2: Lõi cho extension (`packages/core`)

**Files:** Modify `packages/core/src/sync.ts`; Create `packages/core/src/match.ts`; Tests `sync.test.ts`, `match.test.ts`.

- `VaultStore.snapshot(): { revision: number; rows: RemoteItem[] }` và `VaultStore.restore(s)` (giải mã lại từ rows; dùng khi service worker khởi động lại hoặc offline).
- `matchLogin(login: LoginData, pageUrl: string): { matches: boolean; insecure: boolean }` — `domain`: eTLD+1 bằng nhau; `host`: hostname bằng nhau; `insecure` khi URL đã lưu là `https:` và trang là `http:`. URL không hợp lệ → không khớp.
- `matchingLogins(items: VaultItem[], pageUrl: string): { item: VaultItem; insecure: boolean }[]` — chỉ login chưa xóa, sắp yêu thích trước rồi theo tên.
- [ ] Test: `snapshot restore roundtrip without network`, `restore then sync continues from revision`; `domain match ignores subdomain`, `host match is exact`, `different sites do not match`, `https item on http page is insecure`, `invalid urls never match`, `trash excluded and favorites first`. FAIL → cài đặt → PASS. Commit.

### Task 3: Extension — khung, đăng nhập, mở khóa, popup

**Files:** Create `apps/extension/{package.json,vite.config.ts,vite.content.config.ts,tsconfig.json,manifest.json,popup.html,callback.html,frame.html}`, `apps/extension/src/background/{index.ts,auth.ts,vault.ts,messages.ts,storage.ts}`, `apps/extension/src/popup/{main.tsx,App.tsx,...}`, `apps/extension/src/callback.ts`, `apps/extension/src/i18n.ts`; Create `packages/ui` (chuyển `ui.tsx` dùng chung từ web); e2e `e2e/extension.ts` (fixture Playwright nạp extension), `e2e/ext-basic.spec.ts`.

- Đăng nhập: PKCE S256, mở tab tới Keycloak với redirect `chrome-extension://<ID>/callback.html`; trang callback gửi `code`+`state` cho service worker; service worker đổi token (scope `openid email profile offline_access`), lưu refresh token. Access token làm mới bằng refresh token; refresh thất bại → trạng thái `signedOut`.
- RPC popup ↔ service worker: `getState`, `setServer(url)`, `signIn`, `signOut`, `unlock(password)`, `lock`, `sync`, `list(query)`, `reveal(id)` (trả mật khẩu cho popup để sao chép), `copy` thực hiện trong popup.
- Trạng thái: `noServer | signedOut | needsSetup (mở web vault) | locked | unlocked`, kèm `offline: boolean`.
- Offline: tài khoản và cache bản mã đọc từ `storage.local`; mở khóa được; ghi trả lỗi `offline`.
- Tự khóa: alarm mỗi phút kiểm tra `lastActivity` (cập nhật khi có RPC từ popup/iframe) so với `autoLockMinutes`.
- Popup: nhập URL server (lần đầu), đăng nhập, mở khóa, danh sách tài khoản khớp tab hiện tại ở trên + tìm toàn kho, sao chép username/mật khẩu (tự xóa clipboard 30 giây), mở web vault, khóa, đăng xuất, đồng bộ; báo offline.
- [ ] E2E (Chromium + extension): `sign in through Keycloak and unlock`, `lists items matching the current tab first and copies password`, `survives service worker restart` (dừng SW qua CDP rồi mở popup → vẫn mở khóa), `offline unlock` (chặn mạng tới API → mở khóa từ cache), `manual lock and auto-lock` (đặt `autoLockMinutes` = 1, giả lập thời gian qua `lastActivity`). Commit theo từng phần.

### Task 4: Điền trong trang

**Files:** Create `apps/extension/src/content/{index.ts,detect.ts,icon.ts,fill.ts}`, `apps/extension/src/frame/{main.tsx,Menu.tsx}`; Test `apps/extension/src/content/detect.test.ts` (jsdom); fixtures `e2e/sites/*.html` + `e2e/sites/serve.mjs`; e2e `e2e/ext-fill.spec.ts`.

- `detectLoginFields(root: Document | ShadowRoot): { password: HTMLInputElement | null; username: HTMLInputElement | null; kind: 'login' | 'signup' | 'username-only' }[]` — dựa vào `type`, `autocomplete` (`username`, `email`, `current-password`, `new-password`), `name`/`id`/nhãn, vị trí trong form; bỏ qua trường ẩn/không hiển thị; quét shadow DOM mở; `kind = 'signup'` khi `new-password` hoặc hai trường mật khẩu.
- Biểu tượng: phần tử trong shadow root đóng, đặt ở mép phải trường; bấm hoặc `Ctrl+Shift+L` mở menu.
- Menu: iframe `frame.html?frame=<frameId>&mode=fill` neo dưới trường; iframe hỏi service worker danh sách khớp với origin đã đăng ký của frame đó (content script đăng ký khi khởi động; service worker lấy origin từ `sender`); chọn → service worker gửi `{username, password}` tới đúng frame qua `tabs.sendMessage(..., {frameId})`.
- Điền: đặt `value` qua setter gốc, phát `input`/`change`; form chỉ có username → điền username và lưu "chờ điền" cho tab (3 phút, cùng eTLD+1); khi trường mật khẩu xuất hiện, content script hỏi và tự điền mật khẩu.
- Cảnh báo `insecure` trong menu, chọn lần nữa để xác nhận.
- [ ] Unit: `detects classic login`, `detects email+password by autocomplete`, `signup with two password fields`, `username-only step`, `ignores hidden and search fields`, `finds fields in open shadow roots`. E2E trên trang mẫu: `fills single-step login`, `multi-step fills password after username`, `spa form rendered late`, `cross-origin iframe lists only its own origin`, `page cannot read the menu` (DOM trang không chứa username), `no autofill on page load`, `insecure http warns`. Commit.

### Task 5: Phát hiện và lưu, sinh mật khẩu trong trang

**Files:** Create `apps/extension/src/content/capture.ts`, `apps/extension/src/frame/SaveBar.tsx`; Modify background; Test `capture.test.ts` (jsdom); e2e `e2e/ext-save.spec.ts`.

- Bắt gửi: sự kiện `submit`, bấm nút gửi, Enter trong trường mật khẩu, hoặc trường mật khẩu có giá trị rồi biến mất (SPA). Gửi `{username, password}` cho service worker; service worker so với kho: chưa có username trên trang → `save`; có nhưng khác mật khẩu → `update`; trùng → bỏ. Trang trong `neverSave` (eTLD+1) → bỏ.
- Lưu chờ trong `storage.session` theo tab (5 phút); thanh hỏi hiện ở trang hiện tại hoặc trang kế tiếp (content script hỏi khi khởi động), là iframe `frame.html?mode=save`.
- Nút: Lưu (chọn danh mục), Không phải lúc này, Không bao giờ với trang này (ghi vào settings `neverSave`). Kho đang khóa → thanh yêu cầu mở popup để mở khóa rồi lưu.
- Trường mật khẩu mới: menu có "Tạo mật khẩu mạnh" → service worker sinh theo tùy chọn đã lưu → điền vào mọi trường mật khẩu mới của form.
- [ ] Unit: `captures username and password on submit`, `captures when password field disappears`, `picks email field as username`. E2E: `offers to save new login after submit and saves it`, `offers update when password changed`, `never save suppresses prompt`, `generates password on signup form and saves after submit`, `locked vault asks to unlock`. Commit.

### Task 6: Hồ sơ autofill

**Files:** Modify `packages/core/src/items.ts` (`ProfileData`, `isProfile`, `emptyProfile`), `packages/core/src/exporter.ts` (xuất/nhập hồ sơ); Create `apps/web/src/vault/{ProfileList,ProfileDetail}.tsx`; Modify sidebar; Create `apps/extension/src/content/profileDetect.ts` + test; e2e.

- `ProfileData = { kind: 'profile'; name; fullName; email; phone; company; address1; address2; city; state; postalCode; country; categoryId: string | null }`.
- Web: mục "Hồ sơ điền form" ở sidebar, danh sách + thêm/sửa/xóa (thùng rác dùng chung).
- Nhận diện trường: `autocomplete` chuẩn (`name`, `given-name`, `family-name`, `email`, `tel`, `organization`, `address-line1`, `address-line2`, `street-address`, `address-level2`, `address-level1`, `postal-code`, `country`/`country-name`) và heuristics `name`/`id`/nhãn (cả tiếng Việt: "họ tên", "số điện thoại", "địa chỉ", "tỉnh", "thành phố"…). `given/family-name` tách từ `fullName` (từ cuối là tên theo kiểu Việt khi trang dùng `given-name`).
- Biểu tượng trên trường hồ sơ; menu liệt kê hồ sơ; chọn → điền các trường nhận diện được trong cùng form.
- [ ] Unit: `detects address form by autocomplete`, `detects vietnamese labels`, `splits full name`; export: `profiles roundtrip through export`. E2E: tạo hồ sơ ở web → điền form địa chỉ mẫu từ extension. Commit.

### Task 7: Cài đặt tài khoản và production

**Files:** Create `apps/web/src/settings/{AccountSection,SecuritySection}.tsx`; Modify `SettingsView.tsx`, `session.tsx` (đọc `autoLockMinutes`); Modify `backend/internal/api/server.go` (rate limit); Create `deploy/compose.prod.yaml`, `deploy/Caddyfile`, `apps/web/Dockerfile`, `deploy/backup.sh`, `docs/operations.md`; Update `README.md`.

- Đổi master password (cũ + mới + nhập lại, ≥ 12 ký tự) → `changeMasterPassword` → `PUT /account/keys`; tạo lại khóa khôi phục (tùy chọn) → hiện khóa mới.
- Tự khóa: chọn 1/5/15/30/60/240 phút, lưu vào settings `autoLockMinutes`; web và extension cùng dùng.
- Xóa tài khoản: nhập master password + gõ email để xác nhận → `DELETE /account` với proof → đăng xuất.
- Rate limit: 300 request/phút mỗi user (sau xác thực) và 60 request/phút mỗi IP cho route không xác thực; vượt → 429 `{"error":"rate_limited"}`.
- Production: Caddy (TLS tự động theo `DOMAIN`), phục vụ web build tĩnh với CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`, chuyển `/api` tới API và `/auth` tới Keycloak (`KC_HTTP_RELATIVE_PATH=/auth`); Keycloak production mode; MySQL có volume; `backup.sh` dùng `mysqldump` cho cả hai DB.
- [ ] Test: Go `TestRateLimitPerUser` (vượt → 429), web `change master password then unlock with new one`, `autoLockMinutes drives the idle timer`; e2e: đổi master password, xóa tài khoản. `docker compose -f deploy/compose.prod.yaml config` hợp lệ. Commit.

### Task 8: Tự review toàn bộ và sửa

- [ ] Reviewer độc lập soát toàn bộ giai đoạn 3–7; chấm lại theo hậu quả; sửa Critical/Important theo TDD; ghi Minor vào danh sách hoãn. Chạy toàn bộ test (Go SQLite+MySQL, core, web, extension unit, e2e). Push.
