# Làm lại extension (giai đoạn 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popup, menu trong trang và thanh lưu của extension dùng được hoàn toàn bằng bàn phím, trông cùng một sản phẩm với web vault, và báo trạng thái qua badge; không nới lỏng bất kỳ cơ chế an toàn nào.

**Architecture:** Logic quyết định nằm trong các hàm thuần có test (`popup/rows.ts`, `background/badge.ts`, `content/keys.ts`, `content/place.ts`, `frame/menuState.ts`, `popup/generatorSettings.ts`); React chỉ trình bày. Phím trong trang đi theo một đường duy nhất: content script (chỉ nhận sự kiện `isTrusted`) → service worker (kiểm tra tab, frame, `documentId` của menu đang mở) → `chrome.tabs.sendMessage` tới đúng `frameId` + `documentId` của khung menu (khung tự khai báo khi trình token ở `frame:list`), kèm token để khung đối chiếu. Khung không bao giờ nhận phím qua `window.postMessage`, nên trang không giả được. Cài đặt generator chỉ có một nguồn là mục settings của kho; khóa `localStorage` cũ `mp.generator` trở thành hàng đợi "chưa lưu được" và bị xóa sau khi ghi vào kho.

**Tech Stack:** React 19, Tailwind v4 với token giai đoạn 1a, thành phần chung của `packages/ui`, Vitest, Playwright (Chromium có nạp extension).

**Spec:** `docs/superpowers/specs/2026-11-28-one-last-key-redesign-design.md` (mục "Ràng buộc không được phá", "Giai đoạn 2", "Những gì test đang ghim").

## Global Constraints

- Không tự điền khi tải trang. Giữ token theo tab, kiểm tra `documentId`, chờ 400 ms, bấm hai lần cho tài khoản https trên trang http. `chrome.storage.local` chỉ có ciphertext; khóa kho chỉ ở `chrome.storage.session`. Content script chỉ nhận dữ liệu qua service worker.
- Phím chỉ được tính khi `isTrusted`; Enter trong menu chịu cùng lớp chắn 400 ms và cùng lần xác nhận thứ hai như cú bấm chuột.
- Không có ô master password nào nằm trong trang: "Mở khóa" từ trang chỉ mở popup thật của extension.
- Content script vẫn là một IIFE không phụ thuộc React.
- Chỉ dùng token (`no-raw-colors.test.ts`); `packages/ui` không chứa chuỗi; mọi chuỗi có `vi` và `en`.
- Không thuộc giai đoạn này: thẻ (tag), trường tùy chỉnh, thẻ thanh toán, lưu trữ, Watchtower, nhập thêm định dạng, QR, đếm ngược TOTP.
- Giữ role, nhãn tiếng Việt và `data-testid` đang ghim. Chỗ buộc phải đổi (đổi cùng test, cùng commit) ghi trong báo cáo.

## Quyết định thiết kế

| Việc | Quyết định | Lý do |
| --- | --- | --- |
| Hành động chính của dòng | `fill` khi mục khớp trang hiện tại và không phải https-trên-http; còn lại `copyPassword` | Trường hợp không an toàn cần xác nhận trong trang, popup không tự điền |
| Chuyển phím vào khung | content → service worker → `tabs.sendMessage` tới đúng tài liệu của khung | `postMessage` vào khung thì trang cũng gửi được; không cần giữ cổng sống cùng service worker |
| Mở khóa từ trang | `chrome.action.openPopup()`, lỗi thì mở `popup.html?unlock=1` trong cửa sổ nhỏ | Không cần quyền mới; mật khẩu chỉ gõ trong giao diện của extension |
| Badge | Số mục khớp URL của tab (chỉ khung trên cùng), xóa khi khóa/đăng xuất/điều hướng; khi khóa đổi sang icon chìa xám | Chỉ lộ một con số; trạng thái khóa nhìn ra ngay |
| Tự xóa clipboard | `chrome.alarms` + offscreen document (`offscreen`, `clipboardWrite`) | Service worker không chạm được clipboard; không xin `clipboardRead` |
| Phím tắt mở popup | `Ctrl+Shift+K` / `Command+Shift+K` | Chrome không dùng tổ hợp này |
| Quyền `scripting` | Bỏ | Không có lời gọi `chrome.scripting` nào |

## Review Focus

1. Trang không thể kích hoạt điền: sự kiện phím giả (`isTrusted=false`) bị bỏ; không có đường `postMessage` nào dẫn tới điền; `cs:menuKey` từ frame/tài liệu khác bị từ chối.
2. Enter khi menu chưa "armed" không làm gì; tài khoản https trên trang http vẫn cần hai lần.
3. Badge về rỗng khi khóa, đăng xuất, đổi trang; không ghi gì ngoài con số.
4. Cài đặt generator cũ trong `localStorage` không mất: được ghi vào kho rồi mới xóa; offline thì giữ lại.
5. Nhìn: popup, menu, thanh lưu, trang callback nhất quán với web vault ở sáng/tối.

---

### Task 1: Logic danh sách popup (`popup/rows.ts`)

**Files:** Create `apps/extension/src/popup/rows.ts`, `rows.test.ts`.

**Interfaces:** `fillableIds(data)`; `primaryAction(item, fillable) → 'fill' | 'copyPassword'`; `buildView(data, { tab, category, query }, labels) → View` (các `Section` có `id`, `title`, `count`, `items`, `groups`); `entriesOf(view)`; `moveIndex(index, count, key)`; `defaultTab`; `fold`.

- [ ] Test: khớp trang → `fill`; khớp nhưng insecure → `copyPassword`; không khớp → `copyPassword`.
- [ ] Test: tìm bỏ dấu; kết quả trong tab trước, phần còn lại của kho sau, không trùng; tab mặc định; nhóm danh mục.
- [ ] Test: `moveIndex` với ArrowDown/Up (quay vòng) và PageDown/PageUp (dừng ở hai đầu), danh sách rỗng.
- [ ] Viết cho tới khi xanh.

### Task 2: Badge (`background/badge.ts`)

**Files:** Create `apps/extension/src/background/badge.ts`, `badge.test.ts`; Modify `background/index.ts`, `background/vault.ts` (gọi `refreshBadges` khi mở khóa/khóa/đăng xuất/lưu), `test/fakeChrome.ts`; Create `public/icons/icon-locked-{16,32}.png` (từ `packages/ui/scripts/render-brand.mjs`).

**Interfaces:** `badgeState(status, count) → { text, locked }`; `refreshBadge(tabId, url?)`; `refreshBadges()`.

- [ ] Test: 0 → rỗng; 3 → "3"; >99 → "99+"; khóa/đăng xuất → rỗng và icon khóa; URL không phải http(s) → rỗng; sau `lock()` mọi tab về rỗng.
- [ ] Viết cho tới khi xanh.

### Task 3: Phím trong trang (`content/keys.ts`, `frame/menuState.ts`, cổng trong `background/content.ts`)

**Files:** Create `apps/extension/src/content/keys.ts`, `keys.test.ts`, `apps/extension/src/frame/menuState.ts`, `menuState.test.ts`; Modify `background/content.ts` (+ `content.test.ts`), `background/router.ts` (+ test), `content/index.ts`, `frame/Menu.tsx`.

**Interfaces:** `keyIntent(press, { menuOpen, onField, ownPopup }) → { do: 'pass' | 'open' } | { do: 'close'; consume } | { do: 'forward'; key: MenuKey }` với `MenuKey = 'down' | 'up' | 'enter'`; `menuStep(state, action, options, armed) → { state, run }`; message `cs:menuKey`, `menu:key`, `frame:openUnlock`.

- [ ] Test `keyIntent`: sự kiện không trusted → `pass`; ArrowDown trên ô nhận diện mở menu; có phím bổ trợ, đang gõ IME, ô có `list`/combobox → `pass`; menu mở: mũi tên/Enter chuyển tiếp, Esc/Tab đóng, gõ chữ thì đóng để Enter sau đó thuộc về form.
- [ ] Test `menuStep`: mục đầu được tô; lên/xuống quay vòng; Enter khi chưa armed không sinh hành động; insecure cần hai lần; đổi mục thì hủy xác nhận.
- [ ] Test service worker: `cs:menuKey` chỉ tới khung đã trình token của đúng tab/frame/`documentId`; phím lạ bị từ chối; trước khi khung khai báo hoặc sau khi menu đã dùng thì bỏ.
- [ ] Viết cho tới khi xanh.

### Task 4: Vị trí menu và icon (`content/place.ts`)

**Files:** Create `apps/extension/src/content/place.ts`, `place.test.ts`; Modify `content/ui.ts`.

**Interfaces:** `menuPlacement({ anchor, height, viewport, width }) → { left, top, side: 'below' | 'above', maxHeight }`; `iconInset(input, toggles) → number`.

- [ ] Test: đủ chỗ dưới → dưới; thiếu dưới, đủ trên → trên; thiếu cả hai → phía rộng hơn và giới hạn chiều cao; không tràn mép phải/trái.
- [ ] Test: nút hiện mật khẩu nằm trong mép phải của ô → icon dịch sang trái; phần tử ở xa hoặc quá to → không dịch; ô quá hẹp → giữ nguyên.
- [ ] Viết cho tới khi xanh.

### Task 5: Một nguồn cài đặt generator (`popup/generatorSettings.ts`)

**Files:** Create `apps/extension/src/popup/generatorSettings.ts`, `generatorSettings.test.ts`; Modify `popup/Generator.tsx`, `background/vault.ts`, `background/index.ts`, `shared/messages.ts`.

- [ ] Test: có khóa cũ → dùng nó, ghi vào kho, xóa khóa; ghi lỗi → giữ khóa, vẫn dùng giá trị đó; không có khóa → lấy của kho; khóa hỏng → bỏ qua; đổi tùy chọn khi offline → nằm lại ở khóa cũ để lần sau ghi.
- [ ] Viết cho tới khi xanh. Thêm RPC `setGeneratorOptions`, `fillGenerated`.

### Task 6: Popup

**Files:** Modify `popup/App.tsx` (tách `popup/Vault.tsx`, `popup/ItemDetail.tsx`, `popup/AccountMenu.tsx`, `popup/clipboard.ts`), `popup/Generator.tsx`, `popup/main.tsx`, `i18n.ts`.

- [ ] Ô tìm luôn hiện, tự focus, gõ ở đâu cũng vào ô tìm; mũi tên chọn dòng, Enter chạy hành động chính, → mở chi tiết, Esc xóa ô tìm / quay lại.
- [ ] Dòng: cả dòng là nút; hành động phụ hiện khi rê chuột/focus; khung chi tiết dùng `DetailHeader`/`FieldGroup`/`FieldRow`/`PasswordText`.
- [ ] Header: Thêm, Khóa; menu tài khoản: Đồng bộ, Mở web vault, Đăng xuất (có `useConfirm`).
- [ ] Skeleton khi tải; lỗi có nút đóng; mọi lời gọi clipboard trong try/catch; toast dùng `ToastProvider`.
- [ ] Generator: đọc/ghi qua Task 5; nút "Điền vào trang".

### Task 7: Menu trong trang và thanh lưu

**Files:** Modify `frame/Menu.tsx`, `frame/SaveBar.tsx`, `frame/main.tsx`, `content/index.ts`, `content/ui.ts`, `background/content.ts`.

- [ ] Menu: tô sẵn mục đầu, phím từ cổng, vạch "đang kích hoạt" 400 ms và lời nhắc khi bấm sớm, nút "Mở khóa" khi khóa/chưa đăng nhập, lật lên trên.
- [ ] Thanh lưu: avatar, tên và username sửa được, mật khẩu che mặc định có nút Hiện, màn xác nhận "Đã lưu" rồi tự đóng.
- [ ] Khung theo sáng/tối (nghe thay đổi) và đặt `lang`.

### Task 8: Phần còn lại

**Files:** Modify `public/manifest.json`, `callback.html`, `src/callback.tsx`, `background/index.ts`, `vite.config.ts`; Create `public/_locales/{vi,en}/messages.json`, `offscreen.html`, `src/offscreen.ts`, `background/clipboard.ts` (+ test).

- [ ] Trang callback có giao diện (đang xử lý / xong / lỗi).
- [ ] `_execute_action` có phím tắt; mô tả manifest và lệnh qua `_locales`; menu chuột phải qua i18n.
- [ ] Tự xóa clipboard sau khi popup đóng; bỏ `scripting`.
- [ ] Không còn chuỗi tiếng Việt viết cứng ngoài `i18n.ts` và `_locales`.

### Task 9: E2E và ảnh chụp

**Files:** Create `e2e/ext-keyboard.spec.ts`, `e2e/ext-phase2.spec.ts`, `e2e/sites/low.html`, `e2e/sites/toggle.html`; Modify `e2e/review-screenshots.spec.ts`, `e2e/ext-save.spec.ts` (username giờ là ô nhập).

- [ ] Popup bằng bàn phím (gõ, mũi tên, Enter điền/sao chép); menu trong trang bằng bàn phím; phím giả từ trang không điền; menu lật lên; nút mở khóa; thanh lưu sửa được; xác nhận đăng xuất; badge.
- [ ] Ảnh sáng/tối của mọi màn hình trong danh sách của người duyệt; mở xem và sửa.
- [ ] `pnpm test`, `pnpm typecheck`, build web và extension, toàn bộ e2e.
