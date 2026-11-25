# Giai đoạn 2: Sinh mật khẩu, nhập/xuất — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web vault sinh được mật khẩu mạnh theo nhiều tùy chọn (nhớ lựa chọn gần nhất), nhập dữ liệu từ LastPass/Chrome/file xuất của chính ứng dụng, và xuất kho ra JSON thường hoặc JSON mã hóa.

**Architecture:** Toàn bộ logic nằm trong `packages/core` (không phụ thuộc DOM) để extension dùng lại ở giai đoạn 3–5: bộ sinh, bộ phân tích CSV/JSON, định dạng xuất, kế hoạch nhập (khử trùng, tạo danh mục), và mục `settings`. Web vault thêm hộp sinh mật khẩu (độc lập và ngay trong form sửa) và màn Cài đặt có phần Nhập/Xuất. Không đổi API backend.

**Tech Stack:** như giai đoạn 0–1; danh sách từ EFF large (7776 từ, CC-BY 3.0) vendored vào `packages/core/src/wordlist-eff.ts`; Playwright Chromium cho e2e.

**Spec:** `docs/superpowers/specs/2026-11-25-password-manager-design.md` (§7 settings, §11 nhập/xuất, §12 sinh mật khẩu)

## Global Constraints

- Ngẫu nhiên chỉ từ `crypto.getRandomValues`, lấy mẫu loại bỏ (rejection sampling) để không lệch.
- Kiểu ký tự: độ dài 8–128, mặc định 20; bật/tắt chữ hoa, chữ thường, số, ký hiệu; tối thiểu số và ký hiệu; loại ký tự dễ nhầm `0O1lI`; tập ký hiệu tùy chỉnh. Mặc định ký hiệu: `!@#$%^&*()-_=+[]{};:,.?/~`.
- Kiểu cụm từ: 3–10 từ (mặc định 5), ký tự ngăn cách (mặc định `-`), viết hoa chữ đầu (tùy chọn), thêm một chữ số (tùy chọn); danh sách EFF large.
- Mục `settings` duy nhất cho mỗi người dùng, mã hóa như mục khác: `{ kind: 'settings', neverSave: string[], generator: GeneratorOptions }`.
- Nhập xử lý hoàn toàn phía client; luôn tạo mục mới với ID mới; bỏ qua mục trùng hoàn toàn (cùng URL, username, password) với mục đã có hoặc đã nhập trước đó trong cùng file.
- Xuất mã hóa: Argon2id (tham số mặc định như master password) + AES-256-GCM, AAD `export:v1`, có trường phiên bản định dạng.
- Mật khẩu xuất tối thiểu 12 ký tự. Xuất JSON thường phải qua một bước xác nhận cảnh báo.
- Mọi file xuất/nhập không bao giờ đi qua server.

## Review Focus

1. **CSV có ký tự đặc biệt** (dấu phẩy, dấu nháy, xuống dòng trong ghi chú, BOM, CRLF, tiếng Việt) → giữ nguyên từng trường. (Task 2: `parses quoted fields with commas, quotes and newlines`, `strips BOM and handles CRLF`.)
2. **File không đúng định dạng** (CSV thiếu cột, JSON hỏng, file xuất của phiên bản lạ, sai mật khẩu file mã hóa) → báo lỗi rõ, không nhập gì. (Task 2: `rejects csv without required columns`; Task 3: `rejects unknown version`, `wrong password fails`.)
3. **Nhập cùng một file hai lần** → lần hai không tạo bản trùng. (Task 4: `reimport skips duplicates`.)
4. **Tùy chọn sinh mật khẩu mâu thuẫn** (tắt hết loại ký tự, tối thiểu vượt độ dài) → không treo, không trả mật khẩu sai yêu cầu; giao diện chặn hoặc tự điều chỉnh. (Task 1: `rejects impossible options`.)
5. **Nhập lỗi giữa chừng** (mạng rớt, một mục quá 64 KiB) → các mục đã nhập vẫn còn, báo rõ mục nào lỗi, nhập lại không tạo trùng. (Task 4: `continues past failing items and reports them`.)

---

### Task 1: Bộ sinh mật khẩu (`packages/core`)

**Files:** Create `packages/core/src/wordlist-eff.ts` (dữ liệu), `packages/core/src/generator.ts`; Test `packages/core/src/generator.test.ts`

**Interfaces — Produces:**
- `type CharsetOptions = { mode: 'chars'; length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; minDigits: number; minSymbols: number; avoidAmbiguous: boolean; symbolSet: string }`
- `type PassphraseOptions = { mode: 'words'; words: number; separator: string; capitalize: boolean; includeNumber: boolean }`
- `type GeneratorOptions = { mode: 'chars' | 'words'; chars: Omit<CharsetOptions,'mode'>; words: Omit<PassphraseOptions,'mode'> }`; `DEFAULT_GENERATOR: GeneratorOptions`
- `randomInt(max: number): number` (0 ≤ n < max, rejection sampling trên Uint32)
- `generatePassword(o: Omit<CharsetOptions,'mode'>): string` — ném `GeneratorError` khi không có loại ký tự nào, độ dài ngoài 8–128, hoặc `minDigits + minSymbols` (chỉ tính loại đang bật) > length, hoặc tập ký hiệu rỗng sau khi lọc khi bật ký hiệu.
- `generatePassphrase(o: Omit<PassphraseOptions,'mode'>): string` — ném `GeneratorError` khi words ngoài 3–10.
- `generate(o: GeneratorOptions): string`
- `estimateEntropyBits(o: GeneratorOptions): number` (chars: length·log2(|pool|) xấp xỉ; words: words·log2(7776) + (includeNumber ? log2(10)+log2(words+1) : 0))
- `EFF_WORDS: readonly string[]` (7776)

- [ ] Test: `wordlist has 7776 unique sorted words`; `default password has length 20 and every enabled class`; `respects length bounds and classes` (chỉ số → chỉ `[0-9]`); `meets minimum digits and symbols` (length 8, minDigits 4, minSymbols 4 → đúng 4/4, lặp 200 lần); `avoids ambiguous characters` (không chứa `0O1lI` trong 200 lần); `uses custom symbol set`; `rejects impossible options` (không loại nào; min 5+5 > 8; length 7 và 129; ký hiệu bật nhưng tập rỗng); `randomInt is roughly uniform` (max 6, 60 000 mẫu, mỗi giá trị trong ±5% của 10 000); `randomInt rejects bad max`; `passphrase has N words from the list with separator`; `passphrase capitalize and number` (đúng một chữ số được thêm vào cuối một từ); `entropy estimate` (mặc định chars ≥ 120 bit; 5 từ ≈ 64.6 bit).
- [ ] Chạy → FAIL. Cài đặt. Chạy → PASS. Commit `feat(core): password and passphrase generator`.

### Task 2: Phân tích CSV và nguồn nhập (`packages/core`)

**Files:** Create `packages/core/src/csv.ts`, `packages/core/src/importers.ts`; Test `packages/core/src/csv.test.ts`, `packages/core/src/importers.test.ts`

**Interfaces — Produces:**
- `parseCsv(text: string): string[][]` — RFC 4180: nháy kép, `""` thoát, xuống dòng trong trường, bỏ BOM, CRLF/LF, bỏ dòng trống cuối.
- `type ImportedLogin = { name: string; url: string; username: string; password: string; notes: string; favorite: boolean; categoryName: string | null }`
- `type ParsedImport = { source: 'lastpass' | 'chrome' | 'my-password'; logins: ImportedLogin[]; categories: string[]; skipped: { row: number; reason: 'secure_note' | 'empty' }[] }`
- `class ImportFormatError extends Error { code: 'unknown_format' | 'missing_columns' | 'invalid_json' | 'unsupported_version' | 'encrypted' }`
- `detectAndParse(text: string): ParsedImport` — JSON thường của ứng dụng (Task 3 định nghĩa `parsePlainExport`), hoặc CSV theo tiêu đề (không phân biệt hoa thường, thứ tự tùy ý):
  - LastPass: cần `url,username,password,name`; tùy chọn `extra`→notes, `grouping`→categoryName (`\` → ` / `, rỗng → null), `fav`=`1`→favorite, `totp` bỏ qua. `url === 'http://sn'` → skipped `secure_note`.
  - Chrome: cần `name,url,username,password`; `note` → notes.
  - Dòng mà url, username, password đều rỗng → skipped `empty`.
  - JSON mã hóa → ném `ImportFormatError('encrypted')` để giao diện hỏi mật khẩu.
- [ ] Test csv: `parses quoted fields with commas, quotes and newlines`, `strips BOM and handles CRLF`, `keeps empty fields`. Test importers: `lastpass csv with grouping, fav, notes and secure note`, `chrome csv`, `header order and case do not matter`, `rejects csv without required columns` (`missing_columns`), `unknown text is unknown_format`, `vietnamese text survives`.
- [ ] FAIL → cài đặt → PASS. Commit `feat(core): CSV parser and LastPass/Chrome importers`.

### Task 3: Định dạng xuất (`packages/core`)

**Files:** Create `packages/core/src/exporter.ts`; Test `packages/core/src/exporter.test.ts`

**Interfaces — Produces:**
- `type PlainExport = { format: 'my-password-export'; version: 1; encrypted: false; exportedAt: string; categories: { id: string; name: string }[]; logins: (Omit<LoginData,'kind'|'categoryId'> & { category: string | null })[] }` — `category` là tên danh mục (không phải id) để nhập lại độc lập với ID.
- `type EncryptedExport = { format: 'my-password-export'; version: 1; encrypted: true; kdf: KdfParams; data: string }`
- `buildPlainExport(items: VaultItem[], now?: Date): PlainExport` — chỉ login và category chưa xóa (không xuất thùng rác, không xuất settings).
- `encryptExport(plain: PlainExport, password: string, kdf?: Partial<...>): Promise<EncryptedExport>`; `decryptExport(e: EncryptedExport, password: string): Promise<PlainExport>` (sai mật khẩu → `WrongPasswordError`).
- `parseExportJson(text: string): PlainExport | EncryptedExport` (ném `ImportFormatError` `invalid_json` / `unknown_format` / `unsupported_version`).
- `plainExportToImport(p: PlainExport): ParsedImport` (dùng trong `detectAndParse`).
- [ ] Test: `plain export excludes trash and settings and maps category names`, `encrypted roundtrip`, `wrong password fails`, `ciphertext does not contain plaintext` (tìm username/password trong JSON mã hóa → không thấy), `rejects unknown version`, `rejects garbage json`, `plain export converts back to import`.
- [ ] FAIL → cài đặt → PASS. Commit `feat(core): plain and encrypted export format`.

### Task 4: Thực thi nhập và mục settings (`packages/core`)

**Files:** Create `packages/core/src/importPlan.ts`, `packages/core/src/settings.ts`; Modify `packages/core/src/items.ts` (thêm `SettingsData`, `isSettings`); Test `packages/core/src/importPlan.test.ts`, `packages/core/src/settings.test.ts`

**Interfaces — Produces:**
- `type ImportPlan = { newCategories: string[]; logins: ImportedLogin[]; duplicates: number }`
- `planImport(existing: VaultItem[], parsed: ParsedImport): ImportPlan` — khóa trùng: `normalizeUrl(url)|username|password` (`normalizeUrl` = trim, bỏ `/` cuối, hạ chữ scheme+host); so với login chưa xóa hiện có và với các dòng trước trong cùng file. Danh mục so tên không phân biệt hoa thường với danh mục hiện có; chỉ tạo tên chưa có và có ít nhất một login cần nhập dùng nó.
- `runImport(store: VaultStore, plan: ImportPlan, onProgress?: (done: number, total: number) => void): Promise<{ imported: number; failed: { name: string; error: string }[] }>` — tạo danh mục trước, rồi từng login (`urls: url ? [{url, match:'domain'}] : []`, `passwordUpdatedAt: null`); lỗi của một mục không dừng cả lượt.
- `type SettingsData = { kind: 'settings'; neverSave: string[]; generator: GeneratorOptions }`
- `getSettings(items: VaultItem[]): { id: string | null; data: SettingsData }` — mục settings chưa xóa có id nhỏ nhất; không có thì mặc định (`id: null`). Trường thiếu được điền mặc định (tương thích về sau).
- `saveGeneratorOptions(store: VaultStore, o: GeneratorOptions): Promise<void>` — cập nhật mục hiện có hoặc tạo mới.
- [ ] Test (FakeServer): `plan skips duplicates against vault and within file`, `plan creates only missing categories case-insensitively`, `run imports logins into categories`, `reimport skips duplicates` (chạy lại cùng file → duplicates = tất cả, imported 0), `continues past failing items and reports them` (một mục > 64 KiB → failed 1, còn lại vẫn có), `progress reports every item`; settings: `defaults when absent`, `save then read back`, `fills missing fields`, `picks lowest id when two exist`.
- [ ] FAIL → cài đặt → PASS. Commit `feat(core): import execution and settings item`.

### Task 5: Giao diện sinh mật khẩu (web)

**Files:** Create `apps/web/src/generator/GeneratorPanel.tsx`, `apps/web/src/generator/GeneratorDialog.tsx`; Modify `apps/web/src/vault/ItemDetail.tsx` (nút sinh cạnh ô mật khẩu), `apps/web/src/screens/Vault.tsx` (nút sinh ở thanh trên), `apps/web/src/i18n.ts`; Test `apps/web/src/generator/GeneratorPanel.test.tsx`

**Interfaces:**
- `GeneratorPanel({ value: GeneratorOptions, onChange(o), onUse?(password) })`: hiển thị mật khẩu sinh ra (font mono, tô màu số/ký hiệu), nút sinh lại, sao chép (`copySecret`), "Dùng mật khẩu này" khi có `onUse`; chọn chế độ Ký tự/Cụm từ; thanh trượt + ô số độ dài 8–128; công tắc từng loại; tối thiểu số/ký hiệu (bị giới hạn để tổng ≤ độ dài; tắt loại nào thì ô tối thiểu của nó bị vô hiệu); loại ký tự dễ nhầm; tập ký hiệu; với cụm từ: số từ 3–10, ký tự ngăn cách, viết hoa, thêm số; hiển thị entropy (bit) và nhãn độ mạnh. Không bao giờ để tất cả loại ký tự cùng tắt (công tắc cuối cùng bị khóa).
- Tùy chọn được nạp từ `getSettings` và lưu bằng `saveGeneratorOptions` khi người dùng bấm Dùng/Sao chép (không lưu mỗi lần kéo thanh trượt).
- [ ] Test: `regenerates when options change and respects length`, `last character class cannot be disabled`, `minimums are clamped to length`, `use passes the password`, `passphrase mode shows words`.
- [ ] FAIL → cài đặt → PASS; build sạch. Commit `feat(web): password generator`.

### Task 6: Màn Cài đặt — Nhập/Xuất (web)

**Files:** Create `apps/web/src/settings/SettingsView.tsx`, `apps/web/src/settings/ImportSection.tsx`, `apps/web/src/settings/ExportSection.tsx`, `apps/web/src/download.ts`; Modify `apps/web/src/screens/Vault.tsx` (mục "Cài đặt" ở sidebar mở view này ở vùng chính), `apps/web/src/i18n.ts`

**Behavior:**
- Nhập: chọn file (`.csv,.json`) → `detectAndParse`; nếu `encrypted` → hỏi mật khẩu file → `decryptExport` → `plainExportToImport`. Hiện xem trước: nguồn, số tài khoản sẽ nhập, số trùng bỏ qua, danh mục mới, số dòng bỏ qua (ghi chú bảo mật/trống). Nút Nhập → thanh tiến độ → kết quả (đã nhập, lỗi kèm tên mục). Lỗi định dạng hiển thị thông điệp dễ hiểu theo `code`.
- Xuất: hai lựa chọn. JSON mã hóa (mặc định): mật khẩu + nhập lại (≥ 12 ký tự, có thước đo độ mạnh) → tải `my-password-export-YYYY-MM-DD.json`. JSON thường: hộp cảnh báo ("file này chứa mọi mật khẩu ở dạng đọc được") + tick xác nhận → tải `my-password-export-YYYY-MM-DD-plain.json`.
- `download.ts`: `downloadJson(filename, obj)` qua Blob + `URL.createObjectURL`, thu hồi URL sau khi bấm.
- [ ] Không có test đơn vị riêng cho UI này (logic đã ở core); e2e Task 7 phủ luồng thật. Build + test sạch. Commit `feat(web): import and export settings`.

### Task 7: Kiểm thử bằng Chrome (Playwright Chromium)

**Files:** Create `e2e/fixtures/lastpass.csv`, `e2e/fixtures/chrome.csv`, `e2e/phase2.spec.ts`; Modify `e2e/smoke.spec.ts` (tách bước đăng nhập + tạo kho thành helper dùng chung `e2e/helpers.ts`)

- [ ] `lastpass.csv`: 4 tài khoản (một có grouping `Ngân hàng`, một `fav=1`, một có ghi chú nhiều dòng chứa dấu phẩy và dấu nháy, một tiếng Việt), 1 ghi chú bảo mật (`http://sn`), 1 dòng trùng với một dòng khác. `chrome.csv`: 2 tài khoản, một trùng với LastPass.
- [ ] Kịch bản (mỗi test tự tạo kho trên DB sạch):
  1. **Sinh mật khẩu:** mở hộp sinh từ thanh trên; mặc định dài 20; đổi độ dài 32 → kết quả dài 32; tắt chữ hoa/thường/ký hiệu → chỉ số; công tắc số bị khóa; chuyển Cụm từ 6 từ, ngăn cách `.` → 6 từ; sao chép → clipboard có đúng giá trị. Trong form thêm mục: bấm nút sinh cạnh ô mật khẩu → Dùng → lưu → mở lại, hiện mật khẩu = giá trị đã sinh. Tải lại trang, mở khóa, mở hộp sinh → tùy chọn gần nhất được nhớ (Cụm từ, 6 từ).
  2. **Nhập LastPass + Chrome:** nhập `lastpass.csv` → xem trước 4 nhập, 1 trùng, 1 ghi chú bảo mật bỏ qua, danh mục mới "Ngân hàng" → Nhập → thấy các mục, ghi chú nhiều dòng giữ nguyên, mục `fav` trong Yêu thích, mục grouping trong danh mục "Ngân hàng". Nhập `chrome.csv` → 1 nhập, 1 trùng. Nhập lại `lastpass.csv` → 0 nhập, 4 trùng.
  3. **Xuất/nhập lại:** xuất JSON mã hóa với mật khẩu → file tải về có `encrypted: true`, không chứa username/password nào dạng rõ; xuất JSON thường (qua bước cảnh báo) → file có đủ tài khoản. Xóa sạch DB, tạo kho mới, nhập file mã hóa: sai mật khẩu → báo lỗi; đúng → đủ tài khoản và danh mục.
  4. **Ảnh chụp kiểm tra giao diện** (cho người xem, `deviceScaleFactor: 2`): hộp sinh mật khẩu, màn Nhập với xem trước, ở giao diện sáng, tối và khổ điện thoại (390×844); xem lại từng ảnh.
- [ ] Chạy toàn bộ e2e (cả smoke) → PASS. Commit `test: phase 2 end-to-end in Chromium`.
