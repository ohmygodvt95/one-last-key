# Nền thiết kế và nhận diện One Last Key (giai đoạn 1a) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một bộ token và thành phần dùng chung cho web vault, extension và trang đăng nhập Keycloak; nhận diện mới (biểu tượng chìa khóa, màu mực + vàng đồng, Inter/JetBrains Mono tự host) áp lên mọi màn hình hiện có mà không đổi bố cục hay hành vi.

**Architecture:** Token ngữ nghĩa là biến CSS `--olk-*` (sáng ở `:root`, tối ở `.dark`) trong `packages/ui/src/theme.css`, đưa vào Tailwind v4 bằng `@theme inline`, nên một class dùng cho cả hai giao diện (`bg-surface-raised`, không còn `bg-white dark:bg-zinc-900`). Thành phần mới nằm trong `packages/ui`, dựng trên Radix đã cài; không có chuỗi nào trong `packages/ui` (nhãn truyền qua props). Biểu tượng có một nguồn duy nhất (`packages/ui/src/brand.ts`), mọi file ảnh sinh ra từ đó bằng script.

**Tech Stack:** React 19, Tailwind v4 (`@tailwindcss/vite`), Radix (`radix-ui`), `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-one-last-key-redesign-design.md` (mục "Ràng buộc không được phá", "Nhận diện thương hiệu", "Giai đoạn 1a").

## Global Constraints

- Không đụng mã hóa, định dạng dữ liệu, khóa `localStorage`/`chrome.storage`, API.
- Không tài nguyên bên ngoài: font đóng gói qua Vite, chỉ subset `latin` + `vietnamese`.
- Giữ role, nhãn tiếng Việt và `data-testid` mà test đang ghim. Thay đổi hành vi duy nhất được phép: `window.confirm` → hộp thoại xác nhận, ngăn kéo di động viết tay → `Drawer`; test đổi cùng commit.
- Mọi chuỗi mới có cả `vi` và `en`.
- Giai đoạn 1b/2/3 không thuộc kế hoạch này: không đổi bố cục kho, popup, không thêm tính năng.

## Review Focus

1. Mọi cặp chữ/nền của token đạt WCAG AA ở cả sáng và tối (`packages/ui/src/theme.test.ts`).
2. Chữ tiếng Việt có dấu hiển thị bằng Inter/JetBrains Mono, không rơi về font hệ thống; không có request font ra ngoài.
3. Hộp thoại xác nhận: focus mặc định ở nút Hủy, Esc = hủy, xác nhận mới gọi hành động.
4. Extension: các class `mp-*` vẫn hoạt động; icon trong ô nhập và icon manifest là biểu tượng mới.
5. Stack dev và e2e chạy được trên cổng khác mà không đổi giá trị mặc định.

---

### Task 1: Token, font và biểu tượng (`packages/ui`)

**Files:** Create `packages/ui/src/theme.css`, `fonts.css`, `brand.ts`, `contrast.ts`, `theme.test.ts`, `packages/ui/scripts/render-brand.mjs`, `packages/ui/vitest.config.ts`; Modify `packages/ui/package.json`, `apps/web/src/index.css`, `apps/extension/src/styles.css`, `apps/web/index.html`; Generate `apps/web/public/favicon.svg`, `apple-touch-icon.png`, `apps/extension/public/icons/icon-{16,32,48,128}.png`, `deploy/keycloak-prod/themes/onelastkey/login/resources/img/{logo.svg,favicon.ico}`.

**Interfaces:** Produces các utility Tailwind `bg-surface{,-raised,-sunken,-hover,-inverse}`, `text-fg{,-muted,-subtle,-inverse}`, `border-border{,-strong}`, `bg-primary`/`text-on-primary`, `bg-accent`/`text-on-accent`/`text-accent-text`/`bg-accent-soft`/`border-accent-border`, `{danger,warning,success}` cùng dạng, `ring-ring`, `rounded-{control,card,dialog}`, `shadow-{raised,overlay}`, `text-{2xs,ui,md}`, `h-row`/`h-row-compact`, `animate-*`, `focus-ring`; export `@my-password/ui/theme.css`, `@my-password/ui/brand`.

- [ ] Test `theme.test.ts`: đọc hex của token ở `:root` và `.dark`, kiểm tra từng cặp chữ/nền ≥ 4.5:1, vòng focus ≥ 3:1, hai giao diện có cùng tập token.
- [ ] Viết `theme.css` (token, thang màu nhấn 50–950, bo góc, bóng, cỡ chữ, keyframe, `mp-*`, guard `prefers-reduced-motion`) và `fonts.css` (`@font-face` trỏ vào file woff2 của fontsource).
- [ ] Hai app `@import '@my-password/ui/theme.css'`, bỏ khối `@theme` chép đôi. Build web và extension, xác nhận woff2 nằm trong `dist/assets`.
- [ ] `brand.ts` + `render-brand.mjs`; chạy script, nhìn ảnh 16 px.

### Task 2: Thành phần (`packages/ui`)

**Files:** Modify `packages/ui/src/index.tsx`; Create `cx.ts`, `display.tsx`, `inputs.tsx`, `overlays.tsx`, `toast.tsx`, `components.test.tsx`.

**Interfaces:** Produces `Logo`, `LogoMark`, `LogoTile`, `Badge`, `Kbd`, `ItemAvatar`, `EmptyState`, `Skeleton`, `SkeletonRows`, `Spinner`, `SearchInput`, `Select`, `ConfirmDialog`, `useConfirm`, `Drawer`, `Tooltip`, `Menu`, `MenuItem`, `MenuLabel`, `MenuSeparator`, `ToastProvider`, `useToast`; `Button`, `IconButton`, `Input`, `PasswordInput`, `Field`, `Checkbox`, `Dialog`, `Alert` giữ API, đổi sang token.

- [ ] Test: toast (`role=status`, tự tắt, nút hành động, cùng id thì thay thế, dừng khi rê chuột), xác nhận (đồng ý/hủy/Esc, focus ở Hủy), ngăn kéo (giữ focus, Esc, trả focus), menu, tooltip kèm phím tắt, ô tìm, select, avatar.
- [ ] Viết thành phần cho tới khi test xanh.

### Task 3: Chuyển hai app sang token và thành phần

**Files:** Modify mọi file `.tsx` trong `apps/web/src` và `apps/extension/src` có class màu viết tay; `apps/web/src/i18n.ts`, `apps/extension/src/i18n.ts`; `apps/extension/src/content/ui.ts`; test liên quan trong `apps/web/src` và `e2e/`. Create `packages/ui/src/no-raw-colors.test.ts`.

- [ ] Test chặn: không còn `zinc-*`, `red/amber/emerald/…-NNN`, `dark:` màu, `text-[NNpx]` trong `apps/*/src`.
- [ ] Thay class theo bảng ánh xạ (cặp sáng/tối → một token), rà lại tay các chỗ mang nghĩa mức độ.
- [ ] Bốn chỗ `window.confirm` → `useConfirm`; ngăn kéo di động trong `Vault.tsx` → `Drawer`; menu viết tay → `Menu`; ô tìm → `SearchInput`. Sửa test đang chặn `window.confirm`/`dialog` cùng commit.
- [ ] Icon trong ô nhập (`content/ui.ts`) dùng `tileSvg` từ `@my-password/ui/brand`.

### Task 4: Áp nhận diện

**Files:** Modify `apps/web/src/screens/Landing.tsx`, `Privacy.tsx`, `StatusScreens.tsx`, `components/AuthLayout.tsx`, `apps/extension/src/popup/App.tsx`, `frame/*.tsx`, `deploy/keycloak-prod/themes/onelastkey/login/resources/css/theme.css`.

- [ ] Landing, màn hình xác thực, màn hình trạng thái: logo mới, nút chính mực/vàng đồng, màu nhấn chỉ cho liên kết và điểm nhấn.
- [ ] CSS Keycloak: cùng bảng màu (biến CSS riêng vì theme không qua Tailwind), font hệ thống thay cho Inter (theme không có bước build), logo mới.
- [ ] Popup và khung trong trang của extension: logo, màu.

### Task 5: Cổng dev/e2e tùy biến

**Files:** Modify `deploy/compose.dev.yaml`, `apps/web/vite.config.ts`, `e2e/playwright.config.ts`, `e2e/helpers.ts`, `e2e/extension.ts`, `e2e/sites/serve.mjs`, các spec có địa chỉ site cứng, `README.md`.

**Interfaces:** Produces biến `MYSQL_PORT`, `KEYCLOAK_PORT`, `API_PORT`, `WEB_PORT` (compose, mặc định 3306/8081/8080/5173); `E2E_BASE_URL`, `E2E_API_URL`, `E2E_MYSQL_CONTAINER` (đã có), `E2E_SITE_A_PORT`, `E2E_SITE_B_PORT` (mặc định 8090/8091).

- [ ] Compose: cổng host và mọi URL suy ra từ cổng lấy từ biến; realm dev nhận `WEB_ORIGIN`.
- [ ] e2e: địa chỉ site thử lấy từ `helpers.ts`.
- [ ] Chạy stack trên cổng khác và chạy trọn bộ e2e.

### Task 6: Extension mặc định trỏ máy chủ chính thức

**Files:** Create `apps/extension/.env`, `apps/extension/src/popup/defaultServer.ts`, `defaultServer.test.ts`; Modify `apps/extension/src/popup/App.tsx`, `e2e` (build với biến rỗng), `README.md`.

- [ ] Test logic quyết định: chưa lưu máy chủ + có mặc định → tự kết nối; lỗi → màn hình máy chủ có sẵn địa chỉ và lỗi; "đổi máy chủ" → không tự kết nối lại; mặc định rỗng → như cũ.
- [ ] Cài đặt, e2e build với `VITE_DEFAULT_SERVER_URL=` rỗng, ghi tài liệu.

### Task 7: Kiểm chứng và ảnh chụp

- [ ] `go test ./...`, `pnpm install --frozen-lockfile`, `pnpm test`, build web + extension, các bước CI, `docker build deploy/keycloak-prod`, e2e trên cổng khác.
- [ ] Ảnh chụp sáng/tối 1280 px (landing, mở khóa, kho, chi tiết mục, cài đặt, đăng nhập Keycloak, popup) và 390 px (landing, kho); xem lại và sửa lỗi hiển thị.
