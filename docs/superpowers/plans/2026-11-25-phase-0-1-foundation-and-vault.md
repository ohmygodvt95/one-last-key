# Giai đoạn 0–1: Khung dự án và kho mật khẩu trên web — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một kho mật khẩu zero-knowledge dùng được trên web: đăng nhập qua Keycloak, đặt master password, thêm/sửa/xóa/tìm tài khoản theo category và theo trang, đồng bộ qua API Go.

**Architecture:** API Go Fiber chỉ lưu bản mã và khóa đã bọc, xác thực bằng JWT của Keycloak. `packages/core` (TypeScript, không phụ thuộc DOM) làm toàn bộ mật mã, gọi API và đồng bộ; web vault React dùng lại nó. Mọi thứ chạy bằng `deploy/compose.dev.yaml`.

**Tech Stack:** Go 1.24, Fiber v3, GORM (`gorm.io/driver/mysql`, `github.com/glebarez/sqlite` — pure Go, không cần CGO), `golang-jwt/jwt/v5` + `MicahParks/keyfunc/v3`; pnpm workspace, TypeScript, Vitest, `hash-wasm` (Argon2id), WebCrypto, React 19.3.1, Vite, Tailwind CSS 4, `radix-ui`, `oidc-client-ts`, `@zxcvbn-ts/core`; Keycloak 26.4 (`keycloak/keycloak` trên Docker Hub — quay.io bị chặn ở môi trường build), MySQL 8.4; Playwright cho kịch bản khói.

**Spec:** `docs/superpowers/specs/2026-11-25-password-manager-design.md`

## Global Constraints

- Master password, khóa chính, khóa kho, khóa khôi phục, dữ liệu chưa mã hóa không bao giờ gửi lên server, không ghi log, không nằm trong `localStorage`/IndexedDB/cookie.
- Argon2id: bộ nhớ 64 MiB (65536 KiB), 3 vòng, song song 4, salt 16 byte, đầu ra 32 byte; tham số lưu theo người dùng.
- AES-256-GCM, nonce 12 byte ngẫu nhiên mỗi lần; định dạng `v1.<nonce b64url>.<ct+tag b64url>`.
- AAD mục: `item:<user_id>:<item_id>`; AAD bọc khóa: `vaultkey:<user_id>:master` và `vaultkey:<user_id>:recovery`.
- Mã chứng minh: HKDF-SHA-256(khóa, salt rỗng, info `my-password/auth-proof/v1`, 32 byte); server lưu hex SHA-256 của nó.
- Bản mã mục tối đa 64 KiB (65536 byte của chuỗi `data`).
- Thùng rác 30 ngày, sau đó server xóa `data` và đặt `purged_at`.
- Tự khóa sau 15 phút không dùng (mặc định).
- Master password tối thiểu 12 ký tự.
- API dưới `/api/v1`, JSON, Bearer token trừ `/healthz`; `ALLOWED_EMAILS` (phân tách bởi dấu phẩy, không phân biệt hoa thường) khi đặt thì từ chối email khác với 403 `{"error":"email_not_allowed"}`.
- Lỗi API luôn có dạng `{"error":"<mã>"}`.
- Giao diện có tiếng Việt (mặc định) và tiếng Anh, sáng/tối.

## Review Focus

1. **Nhập sai master password khi mở khóa** → thông báo "Sai master password", không treo, nhập lại được. (Task 6: `unlock rejects wrong password`; Task 8: kiểm tra ở e2e.)
2. **Hai thiết bị sửa cùng một mục** → bản server được giữ, bản cục bộ thành mục mới "(bản xung đột)", không mất dữ liệu. (Task 6: `conflict creates copy`.)
3. **Access token hết hạn giữa phiên** → client tự gia hạn và gửi lại request, người dùng không bị đẩy ra. (Task 6: `api client retries once after 401 with fresh token`.)
4. **Email không nằm trong `ALLOWED_EMAILS`** → màn hình báo rõ không được phép, không vòng lặp đăng nhập. (Task 2: `rejects email not in allowlist`; Task 8: màn hình `not_allowed`.)
5. **Unicode/emoji và ghi chú dài** → mã hóa–giải mã giữ nguyên; mục vượt 64 KiB báo lỗi rõ ràng thay vì lỗi chung. (Task 5: `roundtrip unicode`; Task 4: `rejects item over 64KiB` → 413 `item_too_large`.)

---

## Cấu trúc file

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, .gitignore, .env.example, README.md
backend/
  go.mod
  cmd/api/main.go                 khởi động, đọc config, mở DB, chạy purge định kỳ
  internal/config/config.go       Config từ env
  internal/store/models.go        User, VaultItem
  internal/store/db.go            Open(driver, dsn) + AutoMigrate
  internal/auth/auth.go           middleware JWT + allowlist + nạp/tạo User
  internal/api/server.go          NewApp(deps) *fiber.App, route
  internal/api/account.go         /account*
  internal/api/items.go           /sync, /items*
  internal/api/purge.go           PurgeTrash(db, now)
  internal/api/*_test.go          test handler trên SQLite trong bộ nhớ
  internal/testutil/jwt.go        JWKS giả + phát token
  Dockerfile
packages/core/src/
  encoding.ts                     base64url, utf8
  crypto.ts                       deriveMasterKey, encrypt, decrypt, generateKey, wrap/unwrap, deriveProof
  vault.ts                        createVault, unlockVault, changeMasterPassword, recoverVault, recovery key format
  items.ts                        kiểu ItemData, encryptItem, decryptItem
  api.ts                          ApiClient
  sync.ts                         VaultStore (cache, sync, save, delete, conflict)
  index.ts
apps/web/src/
  main.tsx, App.tsx
  i18n.ts, theme.ts
  auth.ts                         oidc-client-ts UserManager
  session.tsx                     React context: trạng thái đăng nhập/khóa, auto-lock
  screens/{Login,NotAllowed,Setup,Unlock,Vault}.tsx
  vault/{Sidebar,ItemList,ItemDetail,CategoryManager}.tsx
  components/                     Button, Input, Dialog… bọc radix-ui
deploy/
  compose.dev.yaml
  keycloak/realm-my-password.json
  mysql/init.sql                  tạo DB keycloak
e2e/smoke.spec.ts
```

---

### Task 1: Khung monorepo và API `/healthz`

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, `.env.example`
- Create: `backend/go.mod`, `backend/internal/config/config.go`, `backend/internal/store/{models.go,db.go}`, `backend/internal/api/server.go`, `backend/cmd/api/main.go`
- Test: `backend/internal/api/server_test.go`, `backend/internal/store/db_test.go`

**Interfaces:**
- Produces:
  - `config.Load() (config.Config, error)` với các trường `Port string` (`PORT`, mặc định `8080`), `DBDriver string` (`DB_DRIVER`: `mysql`|`sqlite`, mặc định `sqlite`), `DBDSN string` (`DB_DSN`, mặc định `file:data/vault.db?_pragma=foreign_keys(1)`), `OIDCIssuer string` (`OIDC_ISSUER`), `OIDCJWKSURL string` (`OIDC_JWKS_URL`, mặc định `<issuer>/protocol/openid-connect/certs`), `OIDCAudience string` (`OIDC_AUDIENCE`, mặc định `vault-api`), `AllowedEmails []string`, `CORSOrigins []string` (`CORS_ORIGINS`).
  - `store.Open(driver, dsn string) (*gorm.DB, error)` — mở và AutoMigrate.
  - `store.User{ID string; OIDCSubject string (unique); Email string; KDFSalt string; KDFParams string (JSON); ProtectedVaultKey, RecoveryProtectedVaultKey, MasterProofHash, RecoveryProofHash string; KeyRevision int64; VaultRevision int64; CreatedAt, UpdatedAt time.Time}`; `store.VaultItem{ID string (pk); UserID string (index); Data string (type text/mediumtext); Revision int64 (index); CreatedAt, UpdatedAt time.Time; DeletedAt *time.Time; PurgedAt *time.Time}`. `ID` của User là UUID v4 (`github.com/google/uuid`). Khóa chính VaultItem là cặp (`UserID`,`ID`) để hai người không đụng ID của nhau.
  - `api.Deps{DB *gorm.DB; Auth fiber.Handler; CORSOrigins []string; Now func() time.Time}` và `api.NewApp(d api.Deps) *fiber.App`.

- [ ] **Step 1:** Viết test `TestHealthz` (GET `/healthz` → 200 `{"status":"ok"}`) và `TestOpenSQLiteMigrates` (Open `sqlite` với `file::memory:` rồi `db.Migrator().HasTable(&store.VaultItem{})` là true).
- [ ] **Step 2:** `cd backend && go test ./...` → FAIL (chưa có package).
- [ ] **Step 3:** Viết config, store, server, main. Body limit Fiber 256 KiB; middleware CORS với `CORSOrigins`; `main` chạy `api.PurgeTrash` mỗi giờ (Task 4 định nghĩa — tạm thời chưa gọi).
- [ ] **Step 4:** `go test ./...` → PASS. Tạo workspace pnpm (`packages/*`, `apps/*`), `.gitignore` (node_modules, dist, data/, .env).
- [ ] **Step 5:** Commit `feat: scaffold monorepo and API healthz`.

### Task 2: Middleware xác thực

**Files:**
- Create: `backend/internal/auth/auth.go`, `backend/internal/testutil/jwt.go`
- Test: `backend/internal/auth/auth_test.go`

**Interfaces:**
- Consumes: `store.User`.
- Produces:
  - `auth.New(cfg auth.Config, db *gorm.DB) (fiber.Handler, error)` với `auth.Config{Issuer, JWKSURL, Audience string; AllowedEmails []string; Keyfunc jwt.Keyfunc (tùy chọn, cho test)}`.
  - `auth.CurrentUser(c fiber.Ctx) *store.User`.
  - `testutil.NewIssuer(t) *testutil.Issuer` với `Keyfunc() jwt.Keyfunc` và `Token(sub, email string, opts ...testutil.TokenOpt) string` (mặc định iss `https://issuer.test/realms/x`, aud `vault-api`, hết hạn sau 5 phút; opt `WithExpired()`, `WithAudience(a)`, `WithIssuer(i)`).

- [ ] **Step 1:** Test:
  - `TestMissingToken` → 401 `{"error":"unauthorized"}`.
  - `TestValidTokenCreatesUser` → 200; DB có 1 user với `OIDCSubject=sub`, `Email=email`; gọi lần hai không tạo thêm.
  - `TestRejectsExpired`, `TestRejectsWrongAudience`, `TestRejectsWrongIssuer` → 401.
  - `TestRejectsEmailNotInAllowlist` (AllowedEmails `["me@x.com"]`, token email `Other@x.com`) → 403 `{"error":"email_not_allowed"}`; `ME@x.com` → 200.
- [ ] **Step 2:** `go test ./internal/auth/` → FAIL.
- [ ] **Step 3:** Cài đặt. `aud` có thể là chuỗi hoặc mảng (jwt/v5 lo việc này); email lấy từ claim `email`. Dùng `keyfunc.NewDefault([]string{JWKSURL})` khi không truyền Keyfunc. Không log token.
- [ ] **Step 4:** `go test ./internal/auth/` → PASS.
- [ ] **Step 5:** Commit `feat(api): JWT auth middleware with email allowlist`.

### Task 3: API tài khoản

**Files:**
- Create: `backend/internal/api/account.go`
- Test: `backend/internal/api/account_test.go` (dùng `testutil` + SQLite trong bộ nhớ; helper `newTestApp(t) (*fiber.App, *testutil.Issuer, *gorm.DB)`)

**Interfaces:**
- Produces (JSON, camelCase):
  - `GET /api/v1/account` → `{"id","email","initialized":bool,"kdf":{"salt","memoryKiB","iterations","parallelism"}|null,"protectedVaultKey","recoveryProtectedVaultKey","keyRevision"}`.
  - `POST /api/v1/account/setup` body `{"kdf":{...},"protectedVaultKey","recoveryProtectedVaultKey","masterProofHash","recoveryProofHash"}` → 200 tài khoản như GET; đã khởi tạo → 409 `already_initialized`; thiếu trường → 400 `invalid_request`. `keyRevision` thành 1.
  - `PUT /api/v1/account/keys` body `{"proof","keyRevision","kdf","protectedVaultKey","masterProofHash"}` và tùy chọn `"recoveryProtectedVaultKey","recoveryProofHash"` → server kiểm tra `hex(sha256(base64url-decode(proof)))` khớp `MasterProofHash` HOẶC `RecoveryProofHash` (so sánh hằng thời gian); sai → 403 `invalid_proof`; `keyRevision` lệch → 409 `key_revision_mismatch`; đúng → cập nhật, `keyRevision++`.
  - `DELETE /api/v1/account` body `{"proof"}` → kiểm tra như trên; xóa user và mọi item; 204.

- [ ] **Step 1:** Test: `TestAccountNotInitialized`, `TestSetupThenGet`, `TestSetupTwiceConflicts`, `TestSetupValidates`, `TestChangeKeysRequiresProof` (proof sai → 403, dữ liệu không đổi), `TestChangeKeysWithRecoveryProof`, `TestChangeKeysRevisionMismatch`, `TestDeleteAccountRequiresProof`, `TestDeleteAccountRemovesItems`, `TestUsersIsolated` (user B không thấy dữ liệu của A).
- [ ] **Step 2:** `go test ./internal/api/` → FAIL.
- [ ] **Step 3:** Cài đặt; cập nhật khóa trong transaction với điều kiện `key_revision = ?`.
- [ ] **Step 4:** `go test ./internal/api/` → PASS.
- [ ] **Step 5:** Commit `feat(api): account setup, key change and deletion with proof`.

### Task 4: API mục, thùng rác, đồng bộ

**Files:**
- Create: `backend/internal/api/items.go`, `backend/internal/api/purge.go`
- Test: `backend/internal/api/items_test.go`

**Interfaces:**
- Produces (mọi route dưới yêu cầu tài khoản đã khởi tạo, nếu chưa → 409 `not_initialized`):
  - Hình dạng mục: `{"id","data","revision","createdAt","updatedAt","deletedAt"|null,"purged":bool}`; mục đã purge có `data:""`.
  - `GET /api/v1/sync?since=N` → `{"revision":<vault_revision>,"items":[...revision>N, sắp theo revision]}`.
  - `PUT /api/v1/items/:id` body `{"data","baseRevision"}`; `id` phải là UUID → không thì 400 `invalid_id`; `len(data)>65536` → 413 `item_too_large`; mục chưa tồn tại cần `baseRevision=0`; tồn tại thì `baseRevision` phải bằng `revision` hiện tại; lệch → 409 `{"error":"conflict","item":<bản server>}`. Mục đã purge → 409 `conflict`. Thành công → 200 mục mới, `revision = ++vault_revision`. Sửa một mục trong thùng rác thì giữ `deletedAt`.
  - `DELETE /api/v1/items/:id` → đặt `deletedAt`, tăng revision; 200 mục. `?purge=1` → chỉ cho mục đã ở thùng rác (không thì 409 `not_in_trash`), xóa `data`, đặt `purged_at`, tăng revision.
  - `POST /api/v1/items/:id/restore` → bỏ `deletedAt`, tăng revision; mục đã purge → 409 `purged`.
  - Không tồn tại → 404 `not_found`.
  - `api.PurgeTrash(db *gorm.DB, now time.Time) (int64, error)` — purge mọi mục có `deletedAt < now-30 ngày` và chưa purge, tăng `vault_revision` của từng user bị ảnh hưởng và gán revision mới cho mục.
- Tăng `vault_revision` dùng `UPDATE users SET vault_revision = vault_revision + 1 WHERE id = ?` rồi đọc lại trong cùng transaction (an toàn cho cả MySQL lẫn SQLite).

- [ ] **Step 1:** Test: `TestRequiresInitialized`, `TestCreateAndSync` (since=0 thấy mục, since=revision không thấy), `TestUpdateRequiresBaseRevision` (409 kèm `item`), `TestCreateWithNonZeroBaseConflicts`, `TestRejectsItemOver64KiB` (65537 byte → 413; đúng 65536 → 200), `TestRejectsInvalidID`, `TestDeleteRestore`, `TestPurgeOnlyFromTrash`, `TestPurgeTrashAfter30Days` (29 ngày → không purge; 31 ngày → purge, sync thấy `purged:true`), `TestItemsIsolatedBetweenUsers` (cùng `id` ở hai user là hai mục riêng; A không đọc/xóa được của B → 404).
- [ ] **Step 2:** `go test ./internal/api/` → FAIL.
- [ ] **Step 3:** Cài đặt; gọi `PurgeTrash` mỗi giờ trong `main`.
- [ ] **Step 4:** `go test ./...` → PASS.
- [ ] **Step 5:** Commit `feat(api): items, trash and incremental sync`.

### Task 5: Lõi mật mã (`packages/core`)

**Files:**
- Create: `packages/core/{package.json,tsconfig.json,vitest.config.ts}`, `packages/core/src/{encoding.ts,crypto.ts,index.ts}`
- Test: `packages/core/src/crypto.test.ts`

**Interfaces:**
- Produces:
  - `type KdfParams = { salt: string; memoryKiB: number; iterations: number; parallelism: number }`; `DEFAULT_KDF = { memoryKiB: 65536, iterations: 3, parallelism: 4 }`.
  - `newKdfParams(): KdfParams` (salt 16 byte b64url).
  - `deriveMasterKey(password: string, p: KdfParams): Promise<Uint8Array>` (32 byte, Argon2id qua `hash-wasm`, mật khẩu chuẩn hóa NFC).
  - `generateKey(): Uint8Array` (32 byte).
  - `encrypt(key: Uint8Array, plaintext: Uint8Array, aad: string): Promise<string>` → `v1.<nonce>.<ct>`.
  - `decrypt(key: Uint8Array, payload: string, aad: string): Promise<Uint8Array>`; ném `DecryptError` khi sai khóa/AAD/định dạng.
  - `deriveProof(key: Uint8Array): Promise<string>` (b64url 32 byte, HKDF như Global Constraints); `proofHash(proof: string): Promise<string>` (hex SHA-256 của byte proof).
  - `b64urlEncode/b64urlDecode`, `utf8Encode/utf8Decode`.

- [ ] **Step 1:** Test:
  - `argon2id matches known vector`: password `password`, salt utf8 `somesalt`, m=65536, t=3, p=4, 32 byte → hex tính trước bằng thư viện tham chiếu (`argon2` CLI hoặc `hash-wasm` cùng tham số, ghi cố định trong test).
  - `roundtrip unicode`: plaintext `"Mật khẩu 🔐 ñ"` qua encrypt/decrypt bằng cùng AAD giữ nguyên.
  - `nonce is random`: mã hóa hai lần cùng plaintext ra hai chuỗi khác nhau; cả hai bắt đầu bằng `v1.`.
  - `wrong key fails`, `wrong aad fails`, `tampered ciphertext fails`, `unknown version fails` → `DecryptError`.
  - `proof differs from key and is deterministic`: hai lần `deriveProof(k)` bằng nhau; khác `b64urlEncode(k)`; `proofHash` là 64 ký tự hex.
- [ ] **Step 2:** `pnpm --filter @my-password/core test` → FAIL.
- [ ] **Step 3:** Cài đặt bằng `crypto.subtle` (AES-GCM, HKDF, SHA-256) và `argon2id` từ `hash-wasm`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(core): crypto primitives`.

### Task 6: Kho, API client và đồng bộ (`packages/core`)

**Files:**
- Create: `packages/core/src/{vault.ts,items.ts,api.ts,sync.ts}`
- Test: `packages/core/src/{vault.test.ts,api.test.ts,sync.test.ts}` (API giả bằng hàm `fetch` tự viết giữ trạng thái trong bộ nhớ, mô phỏng đúng quy tắc revision/409 của Task 4)

**Interfaces:**
- Consumes: Task 5; hợp đồng HTTP Task 3–4.
- Produces:
  - `items.ts`: 
    - `type LoginData = { kind: 'login'; name: string; urls: { url: string; match: 'domain' | 'host' }[]; username: string; password: string; notes: string; categoryId: string | null; favorite: boolean; passwordUpdatedAt: string | null }`
    - `type CategoryData = { kind: 'category'; name: string }`
    - `type ItemData = LoginData | CategoryData` (profile, settings thêm ở giai đoạn sau; kiểu `kind` lạ thì giữ nguyên dạng `{kind:string,...}` không làm mất dữ liệu).
    - `type VaultItem = { id: string; revision: number; deletedAt: string | null; data: ItemData }`
    - `encryptItem(vaultKey, userId, id, data): Promise<string>`, `decryptItem(vaultKey, userId, id, payload): Promise<ItemData>`.
  - `vault.ts`:
    - `createVault(userId, password): Promise<{ setup: SetupRequest; vaultKey: Uint8Array; recoveryKey: string }>`.
    - `unlockVault(account: Account, password): Promise<Uint8Array>`; sai → ném `WrongPasswordError`.
    - `changeMasterPassword(account, vaultKey, oldPassword, newPassword): Promise<ChangeKeysRequest>` (proof từ khóa chính cũ).
    - `recoverVault(account, recoveryKey, newPassword): Promise<{ vaultKey; request: ChangeKeysRequest }>` (proof từ khóa khôi phục; giữ nguyên khóa khôi phục, chỉ bọc lại bản master).
    - `deleteProof(account, password): Promise<string>`.
    - Khóa khôi phục hiển thị: 32 byte → base32 RFC 4648 không padding, chia nhóm 4 ký tự bằng `-`; `parseRecoveryKey` bỏ qua khoảng trắng, `-`, không phân biệt hoa thường.
  - `api.ts`: `class ApiClient(baseUrl: string, getToken: (opts?: { forceRefresh?: boolean }) => Promise<string>, fetchImpl = fetch)` với `getAccount()`, `setup(req)`, `changeKeys(req)`, `deleteAccount(proof)`, `sync(since)`, `putItem(id, data, baseRevision)`, `deleteItem(id, purge?)`, `restoreItem(id)`. Lỗi → `ApiError { status: number; code: string; body: unknown }`. Gặp 401 thì gọi `getToken({forceRefresh:true})` và thử lại đúng một lần.
  - `sync.ts`: `class VaultStore(api, userId, vaultKey)`:
    - `items(): VaultItem[]` (đã giải mã, gồm cả mục trong thùng rác; mục purge bị bỏ), `revision: number`, `subscribe(fn): () => void`.
    - `sync(): Promise<void>`; `save(id: string | null, data: ItemData): Promise<VaultItem>` (id null → `crypto.randomUUID()`, baseRevision 0); `remove(id)`, `restore(id)`, `purge(id)`.
    - Xung đột khi `save`: nhận bản server từ 409, cập nhật cache bằng bản đó, rồi tạo mục mới với `name` = tên cũ + ` (bản xung đột)` (`LoginData`/`CategoryData`), trả về mục mới.
    - Mục không giải mã được (hỏng) → bỏ qua và đưa vào `store.errors` (không làm hỏng cả kho).
    - Cache chỉ trong bộ nhớ ở giai đoạn này.

- [ ] **Step 1:** Test:
  - `vault.test.ts`: `create then unlock` (dùng tham số KDF nhỏ qua tham số tùy chọn `kdf?: Partial<KdfParams>` để test nhanh), `unlock rejects wrong password` (`WrongPasswordError`), `recovery key roundtrip` (format → parse, có khoảng trắng và chữ thường), `recover with recovery key then unlock with new password`, `change password keeps vault key`, `setup proofs hash match` (`proofHash(deriveProof(masterKey)) === setup.masterProofHash`).
  - `api.test.ts`: `api client retries once after 401 with fresh token` (lần 2 thành công; nếu vẫn 401 thì ném `ApiError` 401, gọi fetch đúng 2 lần), `maps error body to ApiError code`.
  - `sync.test.ts`: `save then sync on second store sees item`, `incremental sync applies tombstone`, `conflict creates copy` (hai store cùng user; A và B cùng sửa mục X; B nhận 409 → X mang dữ liệu của A, có thêm mục `"<tên> (bản xung đột)"` với dữ liệu của B), `corrupt item is reported not fatal`, `unknown kind preserved` (mục `{kind:'future'}` qua sync rồi save lại không mất trường).
- [ ] **Step 2:** `pnpm --filter @my-password/core test` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** → PASS; `pnpm --filter @my-password/core typecheck` sạch.
- [ ] **Step 5:** Commit `feat(core): vault keys, API client and sync store`.

### Task 7: Môi trường dev bằng docker compose và Keycloak

**Files:**
- Create: `deploy/compose.dev.yaml`, `deploy/keycloak/realm-my-password.json`, `deploy/mysql/init.sql`, `backend/Dockerfile`, `.env.example`, `README.md`

**Interfaces:**
- Produces:
  - Service `mysql` (8.4, DB `vault` + `keycloak`, cổng 3306), `keycloak` (26.4, `start-dev --import-realm`, cổng 8081, DB MySQL), `api` (build `backend/`, cổng 8080, `DB_DRIVER=mysql`, `OIDC_ISSUER=http://localhost:8081/realms/my-password`, `OIDC_JWKS_URL=http://keycloak:8080/realms/my-password/protocol/openid-connect/certs`), `web` (`node:22-alpine`, `pnpm --filter web dev --host`, cổng 5173). Keycloak `KC_HOSTNAME=http://localhost:8081` để issuer trong token là `http://localhost:8081/...` dù API gọi JWKS qua mạng nội bộ.
  - Realm `my-password`: client `vault-web` (public, PKCE S256, redirect `http://localhost:5173/*`, web origin `http://localhost:5173`), client `vault-extension` (public, PKCE, redirect `https://*.chromiumapp.org/*`, scope tùy chọn `offline_access`); cả hai có audience mapper thêm `vault-api` vào access token; người dùng dev `dev@example.com` / `devpassword` (email đã xác minh); identity provider `google` với `clientId`/`clientSecret` từ `${GOOGLE_CLIENT_ID:}`/`${GOOGLE_CLIENT_SECRET:}`, `enabled` từ `${GOOGLE_IDP_ENABLED:false}`.
  - Biến trong `.env.example`: `ALLOWED_EMAILS`, `GOOGLE_IDP_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MYSQL_ROOT_PASSWORD`, `KEYCLOAK_ADMIN_PASSWORD`.

- [ ] **Step 1:** Viết các file trên.
- [ ] **Step 2:** `docker compose -f deploy/compose.dev.yaml up -d --build mysql keycloak api` rồi chờ healthy.
- [ ] **Step 3:** Kiểm tra: `curl localhost:8080/healthz` → `{"status":"ok"}`; kiểm tra `curl localhost:8081/realms/my-password/.well-known/openid-configuration` trả issuer `http://localhost:8081/realms/my-password`; `curl -H "Authorization: Bearer x" localhost:8080/api/v1/account` → 401. Luồng đăng nhập đầy đủ kiểm tra ở Task 10.
- [ ] **Step 4:** README: cách chạy dev, bật Google IdP (tạo OAuth client trên Google Cloud, redirect `http://localhost:8081/realms/my-password/broker/google/endpoint`), cách đặt `ALLOWED_EMAILS`.
- [ ] **Step 5:** Commit `feat(deploy): dev docker compose with Keycloak realm`.

### Task 8: Web vault — khung, đăng nhập, khởi tạo, mở khóa

**Files:**
- Create: `apps/web/{package.json,index.html,vite.config.ts,tsconfig.json}`, `apps/web/src/{main.tsx,App.tsx,index.css,i18n.ts,theme.ts,auth.ts,session.tsx}`, `apps/web/src/screens/{Login,NotAllowed,Setup,Unlock}.tsx`, `apps/web/src/components/*`
- Test: `apps/web/src/session.test.tsx` (Vitest + Testing Library, ApiClient giả)

**Interfaces:**
- Consumes: Task 6 (`ApiClient`, `createVault`, `unlockVault`, `VaultStore`, `parseRecoveryKey`).
- Produces:
  - Cấu hình runtime: `import.meta.env.VITE_API_URL` (mặc định `http://localhost:8080`), `VITE_OIDC_AUTHORITY` (mặc định `http://localhost:8081/realms/my-password`), `VITE_OIDC_CLIENT_ID` (`vault-web`).
  - `auth.ts`: `userManager` (`oidc-client-ts`, `userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() })`, `automaticSilentRenew: true`, scope `openid email profile`), `login()`, `logout()`, `getToken({forceRefresh})`, `handleCallback()` cho route `/callback`.
  - `session.tsx`: `SessionProvider`, `useSession()` trả `{ state: 'loading'|'signedOut'|'notAllowed'|'needsSetup'|'locked'|'unlocked', account, store: VaultStore|null, setup(password), unlock(password), lock(), signOut() }`. Auto-lock: 15 phút không có sự kiện `pointerdown`/`keydown` → `lock()` (xóa `vaultKey` và `store`). Khi tải lại trang đăng nhập im lặng (`signinSilent`) rồi về `locked`.
  - `i18n.ts`: `t(key)`, `setLang('vi'|'en')`, từ điển trong file; ngôn ngữ và theme lưu `localStorage` (chỉ sở thích hiển thị).
  - Màn hình Setup: hai ô master password + xác nhận, thước đo độ mạnh (`@zxcvbn-ts/core`), chặn < 12 ký tự hoặc không khớp; sau khi tạo hiển thị khóa khôi phục, nút copy/in, ô tick "Tôi đã cất khóa khôi phục" mới cho tiếp tục; cảnh báo rõ mất cả hai thì mất dữ liệu.
  - Màn hình Unlock: ô master password, báo "Sai master password" khi `WrongPasswordError`, liên kết "Quên master password" → nhập khóa khôi phục + mật khẩu mới (`recoverVault` + `changeKeys`).

- [ ] **Step 1:** Test `session.test.tsx`: `state needsSetup when account not initialized`, `setup then unlocked`, `unlock wrong password shows error and stays locked`, `auto-lock after 15 minutes idle` (fake timers), `403 email_not_allowed → notAllowed`.
- [ ] **Step 2:** `pnpm --filter web test` → FAIL.
- [ ] **Step 3:** Cài đặt; Tailwind 4 qua `@tailwindcss/vite`, dark mode theo class `dark` trên `<html>`; component bọc `radix-ui` (Dialog, DropdownMenu, Tooltip, Checkbox, Label).
- [ ] **Step 4:** `pnpm --filter web test` và `pnpm --filter web build` → PASS.
- [ ] **Step 5:** Commit `feat(web): sign-in, vault setup and unlock`.

### Task 9: Web vault — quản lý mục và category

**Files:**
- Create: `apps/web/src/screens/Vault.tsx`, `apps/web/src/vault/{Sidebar,ItemList,ItemDetail,CategoryManager,filters}.tsx|ts`, `apps/web/src/clipboard.ts`, `packages/core/src/domain.ts`
- Test: `apps/web/src/vault/filters.test.ts`, `packages/core/src/domain.test.ts`

**Interfaces:**
- Consumes: `VaultStore`, `LoginData`, `CategoryData`.
- Produces:
  - `domain.ts`: `registrableDomain(url: string): string | null` (dùng `tldts`, chấp nhận thiếu scheme bằng cách thêm `https://`).
  - `filters.ts`: `type Filter = { type: 'all' } | { type: 'favorites' } | { type: 'category'; id: string | null } | { type: 'site'; domain: string } | { type: 'trash' }`; `applyFilter(items, filter, query): VaultItem[]` (chỉ login; ngoài `trash` thì ẩn mục đã xóa; query không phân biệt hoa thường và dấu tiếng Việt, khớp `name`, mọi `urls[].url`, `username`; sắp theo `name`); `siteGroups(items): { domain: string; count: number }[]`.
  - `clipboard.ts`: `copySecret(text)` — ghi clipboard, sau 30 giây nếu clipboard vẫn là giá trị đó thì ghi chuỗi rỗng (bỏ qua nếu không đọc được).
  - UI: sidebar (Tất cả, Yêu thích, các category + "Chưa phân loại", Trang (nhóm eTLD+1), Thùng rác); ô tìm kiếm; danh sách; bảng chi tiết với chế độ xem (ẩn/hiện mật khẩu, copy username/password, mở URL) và sửa (tên, nhiều URL kèm kiểu so khớp, username, password, ghi chú, category, yêu thích); xóa → thùng rác; trong thùng rác: khôi phục, xóa vĩnh viễn (xác nhận); quản lý category (thêm, đổi tên, xóa — xóa category đưa các mục thuộc nó về "Chưa phân loại"); nút đồng bộ; đồng bộ định kỳ 5 phút khi mở khóa; nút khóa và đăng xuất; chuyển ngôn ngữ và theme.
  - Đổi `password` khi lưu thì đặt `passwordUpdatedAt = now`.

- [ ] **Step 1:** Test: `registrableDomain('https://accounts.google.com/x') === 'google.com'`, `registrableDomain('app.example.co.uk') === 'example.co.uk'`, `registrableDomain('not a url') === null`, `registrableDomain('http://192.168.1.10:8080') === '192.168.1.10'`; filters: `search ignores case and diacritics` ("mat khau" khớp "Mật Khẩu"), `trash only shows deleted`, `category null shows uncategorized`, `siteGroups counts by registrable domain`.
- [ ] **Step 2:** → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test, typecheck, build → PASS.
- [ ] **Step 5:** Commit `feat(web): vault item and category management`.

### Task 10: Kịch bản khói end-to-end

**Files:**
- Create: `e2e/{package.json,playwright.config.ts,smoke.spec.ts}`

- [ ] **Step 1:** Viết `smoke.spec.ts`: chạy trên compose dev; mở `http://localhost:5173` → bấm Đăng nhập → form Keycloak nhập `dev@example.com`/`devpassword` → màn Setup đặt master password `correct horse battery 9` → tick đã cất khóa khôi phục → tạo category "Công việc" → thêm mục "GitHub" (url `https://github.com/login`, username `me`, password `p@ss🔐`) thuộc "Công việc" → tải lại trang → màn Unlock: nhập sai → thấy "Sai master password"; nhập đúng → thấy "GitHub" dưới "Công việc" và dưới trang `github.com` → mở chi tiết, hiện mật khẩu là `p@ss🔐` → xóa → có trong Thùng rác → khôi phục.
- [ ] **Step 2:** `docker compose -f deploy/compose.dev.yaml up -d --build` rồi `pnpm --filter e2e test` (với `--trace off`) → PASS. Kịch bản cần DB sạch: chạy `docker compose -f deploy/compose.dev.yaml down -v` trước (ghi trong README).
- [ ] **Step 3:** Commit `test: end-to-end smoke for web vault`.
