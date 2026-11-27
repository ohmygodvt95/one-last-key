# Landing page và mở dịch vụ cho mọi người — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người lạ vào `/` hiểu My Password và đăng nhập Google một chạm; server an toàn khi mở cho mọi người (giới hạn số mục, điều khoản, `mp setup --open`); theme Keycloak hiển thị đúng.

**Architecture:** Landing và trang điều khoản là màn hình trong app React (chọn theo `session.state` và `location.pathname`). Server báo `googleLogin` qua `/api/v1/config`; web thêm `kc_idp_hint=google`. Giới hạn số mục kiểm tra trong transaction của `putItem`.

**Tech Stack:** Go Fiber + GORM; React 19 + Tailwind + oidc-client-ts; Keycloak 26 theme CSS; bash (`mp`).

**Spec:** `docs/superpowers/specs/2026-11-27-landing-and-open-signup-design.md`

## Global Constraints

- `MAX_ITEMS_PER_USER` mặc định `5000`; `0` = không giới hạn; vượt mức khi tạo mới → HTTP 403, `{"error":"item_limit"}`.
- Mục trong thùng rác (chưa purge) vẫn tính; sửa mục đã có luôn được phép.
- Landing/điều khoản: không tài nguyên bên ngoài; vi + en; sáng/tối; ≥ 360px không cuộn ngang.
- Không hứa khôi phục master password, không hứa uptime.

## Review Focus

1. Hai lần tạo đồng thời khi còn đúng 1 chỗ → chỉ một thành công (kiểm tra sau khóa `bumpRevision`). Test trong Task 1.
2. Người dùng đã đầy sửa / chuyển vào thùng rác / khôi phục mục → vẫn được. Test trong Task 1.
3. Server tắt Google (`googleLogin=false`) → nút landing là "Đăng nhập" thường, không gửi `kc_idp_hint`. Test trong Task 2.
4. Người đã đăng nhập mở `/privacy` → thấy trang điều khoản, có đường quay lại kho; tải lại `/` vẫn vào kho. Test trong Task 3.
5. Nhập file vượt giới hạn → các mục thất bại hiện "đã đạt giới hạn", không phải mã thô. Test trong Task 2.

---

### Task 1: Giới hạn số mục mỗi người (backend)

**Files:** Modify `backend/internal/config/config.go`, `backend/internal/api/server.go` (Deps, server), `backend/internal/api/items.go` (`putItem`), `backend/cmd/api/main.go`, `deploy/compose.yaml`, `deploy/compose.dev.yaml`; Test `backend/internal/api/limit_test.go`.

**Interfaces:** Produces `api.Deps.MaxItemsPerUser int` (0 = không giới hạn), `config.Config.MaxItemsPerUser int` từ env `MAX_ITEMS_PER_USER` (mặc định 5000), lỗi `403 item_limit`.

- [ ] Test `TestItemLimit`: với `MaxItemsPerUser: 2`, tạo 2 mục → 200; mục thứ 3 → 403 `item_limit`; sửa mục 1 (baseRevision đúng) → 200; trash mục 1 rồi tạo mới → vẫn 403; purge mục 1 rồi tạo mới → 200. `TestItemLimitConcurrent` (MySQL + SQLite): còn 1 chỗ, 2 goroutine tạo 2 ID khác nhau → đúng một 200, một 403.
- [ ] Chạy → FAIL.
- [ ] Trong transaction của `putItem`, sau `bumpRevision` và khi `!exists && limit > 0`: đếm `vault_items` của user có `purged_at IS NULL`; `>= limit` → lỗi `errItemLimit` → 403.
- [ ] Chạy SQLite + MySQL → PASS. Compose: `MAX_ITEMS_PER_USER: ${MAX_ITEMS_PER_USER:-5000}` cho api.

### Task 2: Đăng nhập Google một chạm + thông báo giới hạn (web/core)

**Files:** Modify backend `PublicConfig` (`GoogleLogin bool json:"googleLogin"`, từ env `GOOGLE_IDP_ENABLED`), compose (api nhận `GOOGLE_IDP_ENABLED`), `apps/web/src/config.ts` (`RuntimeConfig.googleLogin: boolean`, env dev `VITE_GOOGLE_LOGIN`), `apps/web/src/auth.ts` (`login()` thêm `extraQueryParams: { kc_idp_hint: 'google' }` khi bật), `ItemDetail.tsx` + `ImportSection.tsx` + `i18n.ts` (`itemLimit`).

- [ ] Test `config.test.ts`: `/api/v1/config` trả `googleLogin: true` → `googleLogin === true`; thiếu trường → `false`. Test Go: `/api/v1/config` có `googleLogin`.
- [ ] Test hàm thuần `signinArgs(googleLogin: boolean)` trong `auth.ts` → `{ extraQueryParams: { kc_idp_hint: 'google' } }` hoặc `{}`.
- [ ] Hiển thị `item_limit` → `t.itemLimit` ("Đã đạt giới hạn {n} mục của máy chủ này." — không biết n ở client nên dùng câu không số) ở form lưu và danh sách lỗi nhập.
- [ ] PASS + typecheck.

### Task 3: Landing page và trang điều khoản (web)

**Files:** Create `apps/web/src/screens/Landing.tsx`, `apps/web/src/screens/Privacy.tsx`, test `apps/web/src/screens/Landing.test.tsx`; Modify `App.tsx` (`/privacy` trước switch; `signedOut` → `Landing`), `i18n.ts`.

- [ ] Test: `Landing` có heading chính, nút đăng nhập gọi `login`, nhãn nút là "Đăng nhập bằng Google" khi `googleLogin` và "Đăng nhập" khi không; có link `/privacy`; có câu cảnh báo quên master password. `App` với pathname `/privacy` render trang điều khoản ở mọi trạng thái session.
- [ ] Landing: header (logo, Preferences, nút đăng nhập nhỏ), hero (tiêu đề, mô tả, CTA, link extension `https://github.com/ohmygodvt95/my-password/releases/latest`), lưới 6 tính năng, 3 bước zero-knowledge, hộp cảnh báo master password, footer (điều khoản, mã nguồn).
- [ ] Privacy: nội dung theo spec, nút quay về `/`.
- [ ] e2e `e2e/landing.spec.ts`: chưa đăng nhập thấy landing; bấm đăng nhập → trang Keycloak; đăng nhập xong vào kho; `/privacy` mở được. Ảnh chụp sáng/tối/điện thoại để tự kiểm tra.

### Task 4: Sửa theme Keycloak

**Files:** Modify `deploy/keycloak-prod/themes/my-password/login/resources/css/my-password.css`.

- [ ] Script Playwright đo bề rộng `.pf-v5-c-login__main` ở 1280px: hiện ~250px (FAIL). Mục tiêu 448px (28rem); ở 390px ≤ 390 − 32.
- [ ] Sửa layout lưới; kiểm tra lại sáng/tối/điện thoại/có lỗi; thêm kiểm tra bề rộng vào `e2e/landing.spec.ts`.

### Task 5: `mp setup --open` và tài liệu

**Files:** Modify `deploy/mp`, `deploy/test/mp.test.sh`, `docs/operations.md`, `README.md`.

- [ ] Test container: `mp setup --yes --open` → `.env` có `OPEN_SIGNUP=true`, `ALLOWED_EMAILS=` rỗng, không in cảnh báo; `mp setup --yes --email a@b` sau đó → `OPEN_SIGNUP=false`.
- [ ] Docs: mục "Mở cho mọi người" (bật Google, `--open`, `MAX_ITEMS_PER_USER`, trang điều khoản).

### Task 6: Review, chạy toàn bộ test, commit, push
