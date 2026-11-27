# Tính năng phía client (giai đoạn 3) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm tám tính năng của giai đoạn 3 (thẻ, trường tùy chỉnh, thẻ thanh toán, lưu trữ, nhân bản, sức khỏe kiểu Watchtower, nhập thêm định dạng, QR + đếm ngược TOTP) mà không đổi API, bảng, hay bất cứ thứ gì về mã hóa.

**Architecture:** Mọi dữ liệu mới là trường tùy chọn trong blob đã mã hóa của mục; phần đọc luôn đi qua các hàm chuẩn hóa trong `packages/core/src/items.ts` (`tagsOf`, `fieldsOf`, `isArchived`, `healthIgnores`) nên mục kiểu cũ (không có trường) đọc ra giá trị mặc định, và phần ghi luôn `{ ...mục cũ, thay đổi }` nên trường lạ không bị mất. Logic nằm trong `packages/core` (hàm thuần, có test): `health.ts` (báo cáo Watchtower), `breach.ts` (lịch kiểm tra rò rỉ), `importers.ts` + `importFormats.ts` (định dạng mới), `cards.ts`, `twofa.ts`, `qr.ts` ở web. Web và extension chỉ trình bày.

**Tech Stack:** như giai đoạn 1b/2. Phụ thuộc mới duy nhất: `jsqr` (giải mã QR thuần JS, không phụ thuộc, nạp lười bằng `import()` chỉ khi người dùng dán/chọn ảnh).

**Spec:** `docs/superpowers/specs/2026-11-28-one-last-key-redesign-design.md` (mục "Ràng buộc không được phá", "Giai đoạn 3").

## Global Constraints

- Không đổi backend, bảng, chuỗi HKDF/AAD, `EXPORT_FORMAT`/`EXPORT_VERSION`, khóa storage, tên nội bộ (`@my-password/*`, `data-mp-*`, `mp-`…).
- Trường mới đều tùy chọn và không được ghi khi rỗng (mục không dùng tính năng mới giữ nguyên hình dạng cũ). Client cũ gặp `kind: 'card'` coi là kind lạ và giữ nguyên (đã có sẵn cơ chế này).
- Kiểm tra rò rỉ chỉ gửi 5 ký tự đầu của SHA-1 tới `api.pwnedpasswords.com` (đã có trong CSP `connect-src`); không thêm host nào.
- Bộ nhập đọc tệp không tin cậy: giới hạn kích thước và số dòng, không `eval`, không chèn HTML, lỗi rõ ràng.
- Extension: điền thẻ đi đúng đường của điền hồ sơ (`frame:fillCard` qua `menuFor`, token theo tab, `documentId`, chờ 400 ms, không tự điền). Không thêm quyền manifest.
- Chỉ dùng token; mọi chuỗi có `vi` và `en`; không thêm `role=status` vào màn hình kho của popup.
- Không thuộc giai đoạn này: passkey, link chia sẻ, PWA/offline, vân tay/PIN, đính kèm, chia sẻ, truy cập khẩn cấp.

## Hình dạng dữ liệu

```ts
type CustomField = { label: string; value: string; type: 'text' | 'hidden' | 'url' };
// thêm vào LoginData, NoteData, ProfileData, CardData — tất cả tùy chọn
type ItemExtras = { tags?: string[]; fields?: CustomField[]; archived?: boolean };
// chỉ LoginData: các cảnh báo sức khỏe người dùng đã bỏ qua cho mục này
healthIgnore?: HealthCheckId[]; // 'weak' | 'reused' | 'old' | 'insecure' | 'missing' | 'breached' | 'duplicate' | 'twofa'
type CardData = { kind: 'card'; name; cardholder; number; expMonth; expYear; cvv; notes; categoryId; favorite } & ItemExtras;
// SettingsData (mục settings duy nhất, đã mã hóa)
breachCheck?: boolean;                       // mặc định bật
breach?: { at: string; revision: number; hits: Record<string /* item id */, number> };
// file xuất (vẫn version 1): thêm `cards?: […]`; logins/notes/profiles mang theo tags/fields/archived
```

## Quyết định thiết kế

| Việc | Quyết định | Lý do |
| --- | --- | --- |
| Nơi lưu kết quả rò rỉ | Trong mục settings đã mã hóa (`breach`), không ở `localStorage` | Số lần lộ của một mật khẩu có thể chỉ ra chính mật khẩu đó; không để plaintext suy ra được nằm trong bộ nhớ bền |
| Lịch kiểm tra rò rỉ | Sau khi mở khóa: kiểm tra toàn bộ nếu lần trước quá 7 ngày; mục có `revision` lớn hơn lần kiểm tra thì kiểm tra riêng. Tắt được trong Cài đặt → Bảo mật | "Theo lịch" mà không cần máy chủ hay tiến trình nền |
| Bỏ qua cảnh báo | `healthIgnore[]` trên chính mục, theo từng loại cảnh báo | Đồng bộ giữa thiết bị; bỏ qua "yếu" không che "đã lộ" |
| Trùng lặp | Cùng tên miền (hoặc URL) + username + mật khẩu | Khác "dùng lại" (cùng mật khẩu, khác tài khoản) |
| Danh sách 2FA | ~150 tên miền phổ biến đóng gói trong `core/twofa.ts` | Không gọi mạng |
| Lưu trữ | Cờ `archived`; bộ lọc `/archive`; ẩn khỏi Tất cả, loại, danh mục, thẻ, tìm kiếm, tìm nhanh, sức khỏe, popup, gợi ý điền, badge | Spec |
| Menu chi tiết | Sao, Sửa, rồi menu "Tùy chọn khác của mục" chứa Nhân bản / Lưu trữ / Chuyển vào thùng rác | Nút "Chuyển vào thùng rác" trở thành `menuitem` (test đổi cùng commit). Nhãn lưu trữ là "Lưu trữ" nên các locator "Lưu" phải `exact` |
| QR | `jsqr` nạp lười; ảnh dán (paste) hoặc tệp; không cần camera, không cần quyền | Chrome trên Linux/Windows không có `BarcodeDetector` |
| Thẻ trong extension | Menu chế độ `card` trên ô `cc-*`; popup liệt kê thẻ, hành động chính là sao chép số thẻ | Giống hồ sơ |

## Review Focus

1. Mục kiểu cũ: đọc được, sửa rồi lưu không sinh trường mới rỗng; trường lạ còn nguyên.
2. Mục lưu trữ không lọt vào gợi ý điền, badge, tìm kiếm.
3. Yêu cầu rò rỉ: chỉ tiền tố 5 ký tự; kết quả không nằm ở `localStorage`.
4. Bộ nhập: tệp hỏng, tệp quá lớn, tệp Bitwarden đã mã hóa đều báo lỗi rõ.
5. Điền thẻ: không có đường nào tới điền mà không qua cú bấm/Enter đã "armed" của người dùng.

---

### Task 1: Hình dạng dữ liệu (`core/items.ts`, `core/cards.ts`)

- [ ] Test: mục kiểu cũ → `tagsOf` = `[]`, `fieldsOf` = `[]`, `isArchived` = false; dữ liệu sai kiểu bị bỏ; `withExtras` không ghi khóa rỗng; `duplicateItem`; `normalizeCardNumber`, `cardBrand`, `maskCard`, `expiryText`.
- [ ] Viết cho tới khi xanh.

### Task 2: Thẻ (tag)

- [ ] `allTags(items)`, bộ lọc `{ type: 'tag'; tag }`, đường dẫn `/tag/<tên>`; thanh bên có nhóm Thẻ; form có ô nhập thẻ với gợi ý; chi tiết hiện thẻ; tìm được theo thẻ.

### Task 3: Trường tùy chỉnh

- [ ] Form: thêm/xóa/sửa trường (nhãn, giá trị, kiểu); chi tiết: văn bản sao chép được, ẩn có Hiện, liên kết mở được (chỉ http/https); tìm theo nhãn và giá trị không ẩn; xuất/nhập mang theo.

### Task 4: Thẻ thanh toán

- [ ] Kind `card` trong `kinds.tsx`, bộ lọc `/cards`, form, chi tiết (số che mặc định, CVV ẩn), xuất/nhập.
- [ ] Extension: `content/cardDetect.ts`, chế độ menu `card`, `frame:fillCard`, popup liệt kê thẻ.

### Task 5: Lưu trữ

- [ ] Web: bộ lọc `/archive`, menu chi tiết Lưu trữ/Bỏ lưu trữ, ẩn khỏi mọi danh sách khác, tìm kiếm, sức khỏe.
- [ ] Extension: `list()`, badge, `frame:list`, `decide()` bỏ qua mục lưu trữ.

### Task 6: Nhân bản

- [ ] `duplicateItem(data, suffix)`; menu chi tiết; mở form của bản sao sau khi tạo.

### Task 7: Sức khỏe kiểu Watchtower

- [ ] `analyzeHealth` thêm `duplicates`, `twofa`, `breached`, tôn trọng `healthIgnore` và bỏ mục lưu trữ; `issuesFor(report, id)`.
- [ ] `breach.ts`: `breachPlan`, `runBreachCheck`; hook `useBreachCheck`; công tắc trong Cài đặt.
- [ ] `HealthView`: mỗi nhóm một thẻ, mỗi dòng một hành động + Bỏ qua; `ItemView`: cảnh báo ngay trên mục.

### Task 8: Bộ nhập

- [ ] Bitwarden JSON/CSV, 1Password CSV, KeePass (2.x và KeePassXC) CSV, Firefox CSV; giới hạn 10 MB và 20 000 dòng; fixture bịa trong `e2e/fixtures` và test từng định dạng.

### Task 9: TOTP

- [ ] Web: nút "Quét mã QR" + dán ảnh vào ô khóa 2FA; `qr.ts` có test.
- [ ] Popup: đếm ngược cạnh mã 2FA trong chi tiết mục.

### Task 10: E2E, ảnh chụp, kiểm tra

- [ ] E2E cho từng tính năng (web; extension cho điền thẻ, lưu trữ, đếm ngược).
- [ ] Ảnh sáng/tối các màn hình mới; mở xem và sửa.
- [ ] `pnpm test`, `pnpm typecheck`, build web + extension, toàn bộ e2e trên cổng khác.
