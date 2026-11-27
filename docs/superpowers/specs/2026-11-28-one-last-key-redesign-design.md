# One Last Key: nhận diện mới, làm lại giao diện, tính năng mới

Ngày: 2026-11-28. Chủ sản phẩm đã duyệt phạm vi và thứ tự (giai đoạn 1 → 2 → 3) trong hội thoại.

## Mục tiêu

Sản phẩm đổi tên thành One Last Key (đã xong phần chữ, tên miền và realm). Việc còn lại:

1. Nhận diện thương hiệu riêng và một bộ token thiết kế dùng chung cho web, extension, trang đăng nhập Keycloak.
2. Web vault và extension đẹp, hiện đại, dễ dùng. Học bố cục và cách tương tác của 1Password (ba cột, thao tác ngay trên dòng, tìm nhanh, phím tắt), không sao chép màu, logo hay hình ảnh của họ.
3. Thêm các tính năng mà 1Password, Bitwarden, LastPass có và không đòi đổi máy chủ.

Tiêu chí thành công: mọi luồng chính (tìm, điền, sao chép, thêm, sửa, lưu từ trang) ít bước hơn hoặc bằng hiện tại; dùng được hoàn toàn bằng bàn phím; không còn class màu `zinc-*` viết tay ngoài `packages/ui`; toàn bộ test hiện có vẫn xanh.

## Ràng buộc không được phá

- Không đổi gì liên quan mã hóa hay dữ liệu đã lưu: chuỗi HKDF/AAD, định dạng ciphertext và file xuất, khóa `localStorage`/`chrome.storage`, tên bảng. Trường mới của mục nằm trong blob đã mã hóa và phải tùy chọn, để bản cũ đọc bản mới không hỏng (kind lạ vẫn round-trip như hiện nay).
- Không tự điền khi tải trang. Không lưu khóa hay plaintext vào bộ nhớ bền của trình duyệt.
- Giữ các cơ chế an toàn của extension: token theo tab, kiểm tra `documentId`, chờ 400 ms chống clickjacking, bấm hai lần trên trang http.
- CSP: không script/style/font/ảnh từ bên ngoài. Font phải tự host. Không tải favicon từ xa.
- Test ghim role và nhãn tiếng Việt (xem danh sách ở cuối). Đổi nhãn nào thì đổi test cùng commit; không xóa test để cho qua.
- Mọi chuỗi có cả `vi` và `en`.
- Không thêm phụ thuộc nặng. Radix đã có sẵn (Tooltip, Popover, AlertDialog, DropdownMenu, Dialog).

## Nhận diện thương hiệu

- **Ý tưởng:** "chiếc chìa cuối cùng bạn cần nhớ". Điềm tĩnh, chính xác, đáng tin; không màu mè.
- **Biểu tượng:** một chiếc chìa khóa tối giản mà phần đầu chìa là vòng tròn có lỗ khóa (đọc được như số 1 và chữ O). Vẽ bằng SVG một màu, rõ ở 16 px. Dùng cho favicon, icon extension (16/32/48/128), nút trong ô nhập, logo Keycloak, landing.
- **Màu:** nền và chữ trung tính hơi lạnh (dải slate). Một màu nhấn duy nhất là vàng đồng (màu của chìa khóa), dùng cho logo, trạng thái đang chọn, vòng focus, liên kết. Nút chính: nền mực đậm chữ trắng ở giao diện sáng; nền vàng đồng chữ mực ở giao diện tối. Đỏ/hổ phách/xanh lá chỉ dành cho mức độ cảnh báo. Mọi cặp chữ/nền đạt WCAG AA.
- **Chữ:** Inter (variable, tự host) cho giao diện; JetBrains Mono (tự host) cho mật khẩu, mã TOTP, khóa khôi phục. Mật khẩu khi hiện tô màu chữ số và ký hiệu khác chữ cái.
- **Hình khối:** bo góc 3 mức (ô nhập/nút 8 px, thẻ 12 px, hộp thoại 16 px). Hai mức đổ bóng. Mật độ gọn: dòng danh sách 52 px, có chế độ "gọn" 40 px.
- **Chuyển động:** 120–200 ms, ease-out; chỉ cho vào/ra của hộp thoại, ngăn kéo, toast, dòng được chọn. Tôn trọng `prefers-reduced-motion`.

## Giai đoạn 1a: nền thiết kế

- `packages/ui/src/theme.css`: token ngữ nghĩa (surface, surface-raised, surface-sunken, border, border-strong, text, text-muted, text-subtle, accent + on-accent, danger, warning, success), bo góc, bóng, cỡ chữ, keyframe và guard reduced-motion. Cả hai app `@import` file này; bỏ khối `@theme` chép đôi. Định nghĩa đủ thang màu nhấn (hiện `accent-200` bị dùng mà chưa có).
- Thành phần mới hoặc chuẩn hóa trong `packages/ui`: Toast (có nút hành động, `role=status`), AlertDialog xác nhận (thay `window.confirm`), Tooltip (kèm gợi ý phím tắt), Menu, Drawer (Radix Dialog), SearchInput, Select, Badge, Kbd, Avatar mục (chữ cái + màu băm), EmptyState, Skeleton, Logo.
- Thay toàn bộ class màu viết tay ở hai app bằng token. Áp nhận diện mới cho landing, các màn hình xác thực, trang đăng nhập Keycloak (`deploy/keycloak-prod/themes/onelastkey`), icon extension, favicon.
- Cho phép chạy stack dev và e2e trên cổng khác (biến môi trường, mặc định giữ nguyên) để kiểm thử được trên máy đang bận cổng.

## Giai đoạn 1b: web vault

- **Khung:** ba cột. Thanh bên: menu tài khoản ở trên (email, khóa, đăng xuất, giao diện, ngôn ngữ, cài đặt), rồi Tất cả, Yêu thích, Sức khỏe, loại mục, danh mục, thẻ (tag), Lưu trữ, Thùng rác. Header chỉ còn ô tìm và nút Thêm. Ngăn kéo di động dùng Drawer.
- **Danh sách hợp nhất:** "Tất cả" và tìm kiếm gồm mọi loại mục (đăng nhập, ghi chú, hồ sơ, và các loại mới), có icon loại, đầu danh sách dính với số lượng và sắp xếp (tên, mới sửa), nhóm theo chữ cái, điều hướng bằng mũi tên. Tìm cả trong ghi chú của mục; tô đậm phần khớp.
- **Chi tiết:** đầu trang dính gồm icon, tên, Yêu thích, Sửa, menu thêm (nhân bản, lưu trữ, chuyển vào thùng rác). Trường gom thành thẻ; bấm cả dòng để sao chép; mật khẩu có Hiện, Chữ lớn, độ mạnh, lịch sử. Một `DetailShell`/`FieldRow` chung thay ba bản gần giống nhau (`ItemDetail`, `Notes`, `Profiles`). Form sửa cảnh báo khi rời đi mà chưa lưu.
- **Phản hồi:** toast cho sao chép ("Đã sao chép, tự xóa sau 30 giây"), lưu, lỗi đồng bộ; "Đã chuyển vào thùng rác · Hoàn tác". Lỗi API hiện câu dễ hiểu, không hiện mã thô.
- **Tìm nhanh (Ctrl/Cmd+K):** hộp tìm giữa màn hình; chưa gõ thì gợi ý mục dùng gần đây và lệnh (thêm mục, tạo mật khẩu, khóa, cài đặt); mũi tên chọn, Enter mở, phím phải hiện hành động theo trường.
- **Phím tắt:** giữ `/` và `n`; thêm Ctrl/Cmd+K, mũi tên trong danh sách, `e` sửa, Ctrl/Cmd+Shift+C sao chép mật khẩu, Ctrl/Cmd+Shift+U sao chép username, `?` hiện bảng phím tắt.
- **URL:** trạng thái màn hình, bộ lọc và mục đang mở nằm trong URL (History API), nên Back và tải lại giữ nguyên vị trí. Không thêm thư viện router.
- **Trạng thái trống và lần đầu:** khung trống có minh họa và ba hành động (thêm tài khoản, nhập dữ liệu, cài extension). Màn hình mở khóa có avatar và email, hiệu ứng rung khi sai, spinner khi đang dẫn xuất khóa. Màn hình tải dùng skeleton.
- **Cài đặt:** có điều hướng con (Bảo mật, Nhập, Xuất, Tài khoản); vùng xóa tài khoản thu gọn; khóa khôi phục mới có nút sao chép và in.

## Giai đoạn 2: extension

- **Popup:** ô tìm luôn hiện và tự focus; gõ là lọc; mũi tên để chọn. Cả dòng là hành động chính (điền nếu khớp trang, ngược lại sao chép mật khẩu); hành động phụ hiện khi rê chuột hoặc trong khung chi tiết của mục. Header chỉ còn Thêm và Khóa; Đồng bộ, Mở web vault, Đăng xuất vào menu tài khoản, Đăng xuất có xác nhận. Skeleton khi tải, lỗi tắt được.
- **Menu trong trang:** mở bằng ArrowDown hoặc phím tắt khi ô đang focus; mũi tên/Enter/Esc hoạt động (content script chuyển phím vào khung); mục đầu được tô sẵn; lật lên trên khi thiếu chỗ; thấy rõ trạng thái "đang kích hoạt" trong 400 ms. Khi kho khóa: nút mở cửa sổ mở khóa thay vì chỉ có dòng chữ.
- **Thanh lưu/cập nhật:** sửa được tên và username, xem được mật khẩu (che mặc định), avatar mục, xác nhận sau khi lưu.
- **Badge:** số tài khoản khớp trang hiện tại; biểu tượng khác khi kho khóa.
- **Generator:** một nguồn cài đặt dùng chung với kho; "Điền vào trang" từ popup.
- **Khác:** trang callback có giao diện; `_execute_action` có phím tắt; bỏ chuỗi tiếng Việt viết cứng; khung trong trang theo giao diện sáng/tối và đặt `lang`.

## Giai đoạn 3: tính năng phía client

Không đổi API hay bảng. Mỗi tính năng là một commit riêng, có test.

1. **Thẻ (tag):** `tags[]` trên mọi mục; lọc ở thanh bên; nhập có gợi ý.
2. **Trường tùy chỉnh:** `fields[]` (nhãn, giá trị, kiểu: văn bản/ẩn/liên kết) trên mọi mục; tìm được; có trong nhập/xuất.
3. **Thẻ thanh toán:** kind mới `card` (chủ thẻ, số, hạn, CVV, ghi chú); extension nhận diện ô `cc-*` và điền theo yêu cầu của người dùng.
4. **Lưu trữ:** cờ `archived`; mục lưu trữ ẩn khỏi danh sách, tìm kiếm và gợi ý điền.
5. **Nhân bản mục.**
6. **Sức khỏe kiểu Watchtower:** tự kiểm tra rò rỉ (k-anonymity, có nút tắt trong cài đặt) theo lịch thay vì chỉ bấm tay; mỗi nhóm cảnh báo là một thẻ có một hành động; cảnh báo hiện ngay trên mục; bỏ qua được từng mục; thêm nhóm "trùng lặp" và "trang hỗ trợ 2FA mà chưa bật" (danh sách tên miền đóng gói sẵn).
7. **Nhập thêm định dạng:** Bitwarden (JSON và CSV), 1Password (CSV), KeePass (CSV), Firefox CSV.
8. **TOTP:** quét mã QR từ ảnh dán hoặc tệp; đếm ngược trong popup.

Để lại sau (ngoài phạm vi tài liệu này): passkey, link chia sẻ một lần, PWA/offline, vân tay/PIN, file đính kèm, chia sẻ giữa người dùng, truy cập khẩn cấp.

## Kiểm thử

- Vitest cho logic và component mới; e2e Playwright hiện có phải qua; thêm e2e cho tìm nhanh, hoàn tác thùng rác, URL, popup dùng bàn phím, menu trong trang dùng bàn phím.
- Mỗi giai đoạn kết thúc bằng ảnh chụp các màn hình chính (sáng và tối, 1280 px và 390 px) để người duyệt nhìn thấy kết quả.

## Những gì test đang ghim (giữ hoặc đổi cùng test)

- Web: `role=navigation` với nút `aria-current="page"`; `role=banner` chứa nút "Thêm"; `searchbox` rộng ≥ 150 px ở 390 px; `region` tên "Tất cả"; tên mục là `heading`; nút "Sửa", "Lưu", "Chuyển vào thùng rác", "Khôi phục", "Thêm thao tác"; menuitem "Khóa"; nhãn trường ("Tên", "Địa chỉ trang 1", "Username", "Mật khẩu", "Khóa 2FA (TOTP)"); "Sao chép" → "Đã sao chép"; `data-testid`: `password-value`, `totp-code`, `health-score`, `health-count-*`, `pwned-results`, `recovery-key`, `generated-password`, `entropy`, `import-preview`, `count-*`; phím `/` và `n`.
- Extension: `[data-mp-icon]`, `iframe[data-mp-menu]`, `iframe[data-mp-savebar]`; `popup-item`, `popup-category`, `popup-generator`, `generated-password`, `inpage-generated`; `section` có heading "Trang này · host" hoặc "Tất cả"; `searchbox` hiện sau khi mở khóa; toast `role=status`; tên nút "Sao chép mật khẩu: {tên}", "Sửa: {tên}", "Khóa", "Thêm tài khoản", "Tạo mật khẩu", "Lưu", "Cập nhật", "Không bao giờ với trang này", "Tạo mật khẩu mạnh", "Dùng mật khẩu này"; menu trong khung lồng có đúng hai nút.
