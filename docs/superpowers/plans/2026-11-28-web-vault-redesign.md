# Làm lại web vault (giai đoạn 1b) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web vault ba cột dùng được hoàn toàn bằng bàn phím: một danh sách cho mọi loại mục, một khung chi tiết chung, tìm nhanh Ctrl/Cmd+K, trạng thái nằm trong URL, phản hồi bằng toast có Hoàn tác, màn hình trống và mở khóa tử tế. Không đổi gì về mã hóa, định dạng dữ liệu hay API.

**Architecture:** `screens/Vault.tsx` chỉ còn điều phối: đọc `Route` từ URL (`vault/route.ts`, History API, không thư viện), lấy danh sách hợp nhất từ `vault/unified.ts` (mọi loại mục đăng ký trong `vault/kinds.tsx`), và chuyển phím tắt (`vault/shortcuts.ts`) thành hành động. Phần trình bày dùng lại được (khung chi tiết, dòng trường bấm-để-sao-chép, mật khẩu tô màu, bảng lệnh) nằm trong `packages/ui`, nhận nhãn qua props. Tùy chọn theo thiết bị (mật độ, sắp xếp, mục dùng gần đây — chỉ id) nằm trong `localStorage` với khóa mới `olk.*`; không có plaintext nào được lưu.

**Tech Stack:** React 19, Tailwind v4 với token của giai đoạn 1a, Radix (`radix-ui`) đã cài, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-one-last-key-redesign-design.md` (mục "Ràng buộc không được phá", "Giai đoạn 1b", "Những gì test đang ghim").

## Global Constraints

- Không đụng `packages/core` (mã hóa, đồng bộ, kiểu dữ liệu), khóa `localStorage` đã có (`theme`, `lang`), API. Không thêm trường cho mục.
- Token chỉ ở trong bộ nhớ; không lưu plaintext hay khóa. Khóa `localStorage` mới chỉ chứa tùy chọn và id mục.
- Mọi chuỗi có `vi` và `en` trong `apps/web/src/i18n.ts`; `packages/ui` không chứa chuỗi.
- Chỉ dùng token (`no-raw-colors.test.ts` vẫn xanh). Extension vẫn build và test xanh.
- Thẻ (tag), Lưu trữ, Nhân bản, loại mục mới thuộc giai đoạn 3: chừa chỗ trong cấu trúc (bảng đăng ký loại mục, `Filter`, `Route`), không thêm nút chết.
- Giữ role, nhãn tiếng Việt, `data-testid` đang ghim. Những chỗ buộc phải đổi (đổi cùng test, cùng commit):
  1. "Tất cả" gồm cả ghi chú và hồ sơ → `phase2.spec.ts` đếm 6 mục thay vì 5 và thấy ghi chú "Wifi nhà" trong "Tất cả".
  2. Header chỉ còn ô tìm và nút Thêm → nút "Tạo mật khẩu" chuyển xuống thanh bên; `phase2.spec.ts` tìm nó trong `navigation` thay vì `banner`.
  3. Vùng xóa tài khoản thu gọn → `account.spec.ts` mở vùng đó trước khi điền.
  4. `CopyRow`/`ItemDetail` bị thay bằng `FieldRow`/`ItemView` → `ItemDetail.test.tsx` thành `ItemView.test.tsx`, giữ nguyên ba hành vi được kiểm.

## Review Focus

1. URL: mọi `Route` đi một vòng `routePath` → `parseRoute` không đổi; đường dẫn lạ về "Tất cả"; `/callback`, `/silent`, `/privacy` không bị coi là màn hình của kho.
2. Tìm kiếm bỏ dấu tiếng Việt và phần tô đậm chỉ đúng đoạn khớp trong chuỗi gốc (kể cả khi chuỗi có dấu tổ hợp).
3. Phím đơn không bắn khi đang gõ trong ô nhập; không phím nào bắn khi hộp thoại hay menu đang mở (tổ hợp Ctrl/Cmd vẫn chạy khi đang ở ô tìm).
4. Hoàn tác thùng rác gọi `restore` đúng mục; lỗi mạng hiện câu dễ hiểu, không có mã thô.
5. Form đang sửa dở: đổi bộ lọc, chọn mục khác, Back, tải lại đều hỏi trước.
6. Nhìn: thứ bậc, khoảng cách, căn hàng nhất quán ở sáng/tối, 1280 px và 390 px.

---

### Task 1: URL của kho (`vault/route.ts`)

**Files:** Create `apps/web/src/vault/route.ts`, `route.test.ts`, `useRoute.ts`; Modify `apps/web/src/vault/filters.ts` (thêm `{ type: 'logins' }`).

**Interfaces:** Produces `type Route = { view: 'list'; filter: Filter; itemId: string | null } | { view: 'sites' } | { view: 'health' } | { view: 'settings'; section: SettingsSection | null }`, `parseRoute(pathname): Route`, `routePath(route): string`, `useRoute(guard?)` → `{ route, navigate(route, { replace? }) }`.

Đường dẫn: `/` (Tất cả), `/favorites`, `/logins`, `/notes`, `/profiles`, `/category/<id>`, `/category/none`, `/site/<domain>`, `/trash`, mỗi cái có thể thêm `/i/<itemId>`; `/sites`, `/health`, `/settings[/security|import|export|account]`.

- [ ] Test: vòng `routePath`/`parseRoute` cho từng dạng; mã hóa phần trăm; đường dẫn lạ → Tất cả; `useRoute` đẩy/thay history và nghe `popstate`, guard chặn được.
- [ ] Viết cho tới khi xanh.

### Task 2: Danh sách hợp nhất, tô đậm, sắp xếp, nhóm (`vault/unified.ts`, `vault/kinds.tsx`, `vault/highlight.tsx`)

**Files:** Create `apps/web/src/vault/kinds.tsx`, `unified.ts`, `unified.test.ts`, `highlight.tsx`, `highlight.test.tsx`, `prefs.ts`, `prefs.test.ts`.

**Interfaces:** Produces `KINDS` (bảng đăng ký: `kind`, icon, nhãn, `subtitle`, `searchFields`, `empty()`), `listEntries(items, filter, query, sort): Entry[]` (mỗi `Entry` có `item`, `kind`, `title`, `subtitle`, `match` khi khớp ở trường không hiện), `groupByLetter(entries)`, `vaultCounts(items)`, `matchRanges(text, query)`, `<Highlight>`, `usePref('density' | 'sort')`, `recentIds`/`touchRecent`.

- [ ] Test: mọi loại mục trong "Tất cả"/"Yêu thích"/danh mục/thùng rác; tìm trong ghi chú của tài khoản và nội dung ghi chú, trường hồ sơ; sắp xếp theo tên (`vi`) và theo revision giảm dần; nhóm chữ cái bỏ dấu (`Đ` → `D`, số/ký hiệu → `#`); đoạn khớp được trích kèm ngữ cảnh.
- [ ] Test `matchRanges`: không dấu khớp có dấu, nhiều lần khớp, chuỗi rỗng, ký tự tổ hợp (NFD) vẫn trả đúng vị trí trong chuỗi gốc.
- [ ] Viết cho tới khi xanh.

### Task 3: Phím tắt, lỗi dễ hiểu, hoàn tác (`vault/shortcuts.ts`, `errors.ts`, `vault/trash.ts`)

**Files:** Create `apps/web/src/vault/shortcuts.ts`, `shortcuts.test.ts`, `apps/web/src/errors.ts`, `errors.test.ts`, `apps/web/src/vault/trash.ts`, `trash.test.ts`; Modify `apps/web/src/saveError.ts` (gọi `friendlyError`).

**Interfaces:** Produces `resolveShortcut(event, { typing, modal }): ShortcutAction | null`, `SHORTCUTS` (danh sách cho bảng phím tắt và tooltip), `friendlyError(t, err): string`, `trashWithUndo({ store, id, toast, t, onError })`.

- [ ] Test `resolveShortcut`: `/`, `n`, `e`, `?`, mũi tên, Home/End, Ctrl/Cmd+K và Ctrl/Cmd+Shift+C/U (cả khi đang gõ); phím đơn không bắn khi đang gõ; không gì bắn khi có hộp thoại; Alt bị bỏ qua.
- [ ] Test `friendlyError`: mất mạng, 429, 5xx, `item_limit`, `item_too_large`, `not_found`, lỗi lạ → không chứa mã thô. `saveError.test.ts` giữ nguyên.
- [ ] Test `trashWithUndo`: gọi `remove`, hiện toast có nút Hoàn tác, bấm → `restore` cùng id; lỗi → `onError`.

### Task 4: Thành phần dùng chung mới (`packages/ui`)

**Files:** Create `packages/ui/src/detail.tsx`, `command.tsx`, `detail.test.tsx`, `command.test.tsx`; Modify `packages/ui/src/index.tsx`, `theme.css` (keyframe/tiện ích còn thiếu).

**Interfaces:** Produces `DetailShell`, `DetailHeader`, `FieldGroup`, `FieldRow` (bấm cả dòng để chạy `onActivate`, hành động phụ bên phải), `PasswordText` (chữ số/ký hiệu khác màu), `StrengthBar`, `CommandPalette` (`role=combobox` + `listbox`, nhóm, mũi tên/Enter/→ hành động/Esc).

- [ ] Test: `FieldRow` gọi `onActivate` khi bấm dòng, nút phụ không kích hoạt dòng; `PasswordText` giữ nguyên `textContent` (kể cả emoji); `CommandPalette` di chuyển bằng mũi tên, Enter chọn, → mở hành động, ← quay lại, Esc đóng.
- [ ] Viết cho tới khi xanh; `pnpm --filter extension build` vẫn chạy.

### Task 5: Khung ba cột, thanh bên, danh sách (`screens/Vault.tsx`, `vault/Sidebar.tsx`, `vault/ListPane.tsx`)

**Files:** Rewrite `apps/web/src/screens/Vault.tsx`, `vault/Sidebar.tsx`; Create `vault/ListPane.tsx`, `vault/AccountMenu.tsx`, `vault/EmptyStates.tsx`; Delete `vault/ItemList.tsx`; Modify `vault/useVault.ts`, `vault/SitesView.tsx`, `vault/HealthView.tsx`, `i18n.ts`, `main.tsx`.

- [ ] Thanh bên cao hết màn hình: menu tài khoản (email, đồng bộ, giao diện, ngôn ngữ, phím tắt, cài đặt, khóa, đăng xuất) + nút Khóa; Tất cả, Yêu thích, Kiểm tra mật khẩu; Loại (Đăng nhập, Ghi chú bảo mật, Hồ sơ điền form, Trang web); Danh mục; Thùng rác; cuối: Tạo mật khẩu, Cài đặt.
- [ ] Header (`banner`): ô tìm (gợi ý `/`), nút Thêm (kèm menu chọn loại). Dưới 768 px thêm nút mở ngăn kéo và menu tài khoản.
- [ ] Danh sách: đầu danh sách (tên bộ lọc, số mục, menu sắp xếp/mật độ) nằm ngoài `region`; nhóm chữ cái dính; dòng 52/40 px; mũi tên, Home/End; tô đậm phần khớp; trạng thái trống theo bộ lọc; lần đầu có ba hành động.
- [ ] Toast cho lỗi đồng bộ (có Thử lại), lưu, xung đột.

### Task 6: Khung chi tiết và form chung (`vault/ItemView.tsx`, `vault/ItemForm.tsx`)

**Files:** Create `apps/web/src/vault/ItemView.tsx`, `ItemForm.tsx`, `LargeType.tsx`, `ItemView.test.tsx`; Delete `vault/ItemDetail.tsx`, `ItemDetail.test.tsx`, `Notes.tsx`, `Profiles.tsx`.

- [ ] Xem: đầu trang dính (quay lại trên di động, icon, tên, danh mục, Yêu thích, Sửa, Chuyển vào thùng rác; trong thùng rác: Khôi phục, Xóa vĩnh viễn). Trường gom thành thẻ; bấm dòng để sao chép kèm toast; mật khẩu có Hiện, Chữ lớn, độ mạnh, lịch sử.
- [ ] Sửa: một `FormShell` (đầu trang dính có Hủy/Lưu, báo lỗi, theo dõi thay đổi) cho ba loại; cảnh báo khi rời đi mà chưa lưu (đổi bộ lọc, chọn mục khác, Back, `beforeunload`).
- [ ] Test giữ ba hành vi cũ: chỉ báo "Đã sao chép" khi ghi clipboard thành công; mã TOTP không dùng lại cho khóa mới; xóa vĩnh viễn hỏi trước.

### Task 7: Tìm nhanh và bảng phím tắt (`vault/QuickFind.tsx`, `vault/ShortcutsDialog.tsx`)

- [ ] Ctrl/Cmd+K: chưa gõ → mục dùng gần đây + lệnh (thêm mục, tạo mật khẩu, đồng bộ, khóa, cài đặt, phím tắt); gõ → kết quả mọi loại mục; → hiện hành động theo trường (sao chép username/mật khẩu/mã 2FA, mở trang, sửa).
- [ ] `?` mở bảng phím tắt lấy từ `SHORTCUTS`.

### Task 8: Mở khóa, tải, cài đặt

**Files:** Modify `apps/web/src/screens/Unlock.tsx`, `StatusScreens.tsx`, `settings/SettingsView.tsx`, `SecuritySection.tsx`, `AccountSection.tsx`, `index.css`.

- [ ] Mở khóa: avatar + email, rung khi sai, spinner khi đang dẫn xuất khóa. Màn hình tải là skeleton của khung kho.
- [ ] Cài đặt: điều hướng con (Bảo mật, Nhập, Xuất, Tài khoản) dạng neo trong một trang cuộn, phần đang xem nằm trong URL; vùng xóa tài khoản thu gọn; khóa khôi phục mới có Sao chép và In (CSS in chỉ in khóa).

### Task 9: e2e và ảnh chụp

**Files:** Create `e2e/quick-find.spec.ts`, `e2e/trash-undo.spec.ts`, `e2e/url-state.spec.ts`, `e2e/keyboard-nav.spec.ts`; Modify `e2e/phase2.spec.ts`, `e2e/account.spec.ts`, `e2e/review-screenshots.spec.ts`.

- [ ] Bốn spec mới; sửa ba chỗ test ghim đã nêu ở trên.
- [ ] `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm typecheck`, build web + extension, e2e trên cổng khác.
- [ ] Ảnh chụp sáng/tối 1280 px (kho có mục đang chọn, form sửa, tìm nhanh, bảng phím tắt, kho trống lần đầu, mở khóa, cài đặt, sức khỏe, thùng rác có toast Hoàn tác) và 390 px (danh sách, chi tiết); xem lại và sửa.
