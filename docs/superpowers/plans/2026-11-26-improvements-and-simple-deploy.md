# Cải thiện, tính năng tiện ích và deploy đơn giản — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy production và cập nhật chỉ bằng một lệnh; bổ sung các tính năng tiện ích quen thuộc của trình quản lý mật khẩu (bảng kiểm tra sức khỏe mật khẩu, mã 2FA/TOTP, ghi chú bảo mật, lịch sử mật khẩu); sửa các điểm yếu còn tồn đọng.

**Spec:** `docs/superpowers/specs/2026-11-25-password-manager-design.md`. Bản kế hoạch này mở rộng phạm vi của spec bằng các mục mà spec ghi là "ngoài phạm vi bản đầu" (TOTP, ghi chú bảo mật); các ràng buộc zero-knowledge của spec vẫn giữ nguyên.

## Kết quả review (lý do của kế hoạch)

**Deploy hiện tại phức tạp:** phải clone repo lên server, build image trên server (cần Node, Go, nhiều RAM), tự điền 4 mật khẩu ngẫu nhiên, tự tạo người dùng qua trang quản trị Keycloak (bị chặn theo IP), cập nhật bằng `git pull` + build lại, sao lưu là script riêng. Chưa từng build thật image production.

**Tính năng còn thiếu so với LastPass mà người dùng sẽ cần ngay:**
- Ghi chú bảo mật: file LastPass có ghi chú bảo mật bị bỏ qua khi nhập → mất dữ liệu khi chuyển sang.
- Mã 2FA (TOTP): cột `totp` của LastPass bị bỏ qua.
- Bảng kiểm tra mật khẩu yếu / dùng lại / cũ / bị lộ.
- Lịch sử mật khẩu: đổi mật khẩu là mất mật khẩu cũ.

**Lỗi nhỏ tồn đọng đáng sửa (rẻ, có hậu quả thấy được):** xem Task 7.

## Global Constraints

- Không phá zero-knowledge: mọi dữ liệu mới (TOTP secret, ghi chú, lịch sử) nằm trong bản mã của mục; server không đổi schema.
- Kiểm tra rò rỉ (HIBP) chỉ chạy khi người dùng bấm, dùng k-anonymity (chỉ gửi 5 ký tự đầu của SHA-1), có ghi rõ trên giao diện.
- Deploy: server chỉ cần Docker; không cần clone repo, không build trên server; một lệnh cài, một lệnh cập nhật; cập nhật luôn sao lưu trước.
- Image công khai trên GHCR, đa kiến trúc (amd64, arm64); tag theo phiên bản và `latest`.

## Review Focus

1. **Cài lần đầu trên server sạch** → lệnh cài tự sinh bí mật, khởi động, chờ healthy, in URL và cách tạo người dùng; chạy lại lệnh cài không phá dữ liệu. (Task 2 kiểm thử thật trên máy.)
2. **Cập nhật hỏng giữa chừng** (image mới lỗi) → dữ liệu đã được sao lưu; có lệnh quay lại phiên bản trước. (Task 2.)
3. **TOTP sai tham số** (secret không hợp lệ, otpauth URI lạ) → báo lỗi rõ, không lưu mã sai. (Task 4.)
4. **Nhập LastPass có ghi chú bảo mật và TOTP** → giữ nguyên, không bỏ qua. (Task 5.)
5. **Bảng kiểm tra với kho lớn** (vài nghìn mục) → không treo giao diện. (Task 3.)

---

### Task 1: Image production dựng sẵn và CI

**Files:** Create `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `deploy/keycloak/Dockerfile`; Modify `backend/Dockerfile`, `apps/web/Dockerfile`, `deploy/compose.prod.yaml` → `deploy/compose.yaml`.

- Image: `ghcr.io/ohmygodvt95/my-password-api`, `-web` (Caddy + web build), `-keycloak` (Keycloak 26.4 đã `kc.sh build` sẵn cho MySQL, health, `/auth`, kèm realm production).
- `ci.yml`: trên PR và push: `go test`, `pnpm test`, build web + extension.
- `release.yml`: push lên `main` → image tag `edge`; tag `v*` → image tag `vX.Y.Z` + `latest`, đa kiến trúc (buildx + QEMU), và file `my-password-extension-vX.Y.Z.zip` trong GitHub Release.
- `deploy/compose.yaml` dùng `image:` với `${MP_VERSION:-latest}`; không mount file từ repo.
- [ ] Kiểm tra: `actionlint` sạch; build thật cả ba image tại máy (dùng image nền có CA của môi trường), chạy stack production cục bộ với `DOMAIN=localhost` (Caddy cấp chứng chỉ nội bộ) và chạy kịch bản khói qua HTTPS.

### Task 2: Công cụ `mp` — cài, cập nhật, sao lưu một lệnh

**Files:** Create `deploy/install.sh`, `deploy/mp`; Test `deploy/test/mp.test.sh`; Update `docs/operations.md`, `README.md`.

- Cài: `curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/my-password/main/deploy/install.sh | sudo bash` → tải `compose.yaml` và `mp` vào `/opt/my-password`, cài `mp` vào `/usr/local/bin`, rồi chạy `mp setup`.
- `mp setup` (hỏi hoặc nhận cờ `--domain --email --google-client-id --google-client-secret --yes`): sinh bí mật bằng `openssl rand`, ghi `.env` (quyền 600), `docker compose pull && up -d`, chờ healthy, in URL. Đã có `.env` → giữ bí mật cũ.
- `mp add-user <email>`: tạo người dùng Keycloak qua `kcadm.sh` trong container, mật khẩu tạm in ra một lần, bắt đổi khi đăng nhập lần đầu.
- `mp update [--version vX.Y.Z]`: sao lưu → `pull` → `up -d` → chờ healthy → dọn image cũ; in phiên bản cũ/mới. `mp rollback`: quay về phiên bản trước (ghi trong `.env` `MP_PREVIOUS_VERSION`).
- `mp backup`, `mp restore <file>` (xác nhận trước khi ghi đè), `mp status`, `mp logs [service]`, `mp auto-update on|off` (cron hằng đêm), `mp version`.
- [ ] Test shell chạy thật trên Docker cục bộ: setup không tương tác, chạy lại setup giữ bí mật, add-user rồi đăng nhập được, backup/restore khôi phục dữ liệu, update sang tag khác rồi rollback.

### Task 3: Bảng kiểm tra sức khỏe mật khẩu

**Files:** Create `packages/core/src/health.ts` (+test), `apps/web/src/vault/HealthView.tsx`; Modify sidebar, CSP (`connect-src` thêm `https://api.pwnedpasswords.com`).

- `analyzeHealth(items, score: (pw) => number, now)`: `weak` (điểm ≤ 2), `reused` (nhóm mục cùng mật khẩu), `old` (đổi lần cuối > 365 ngày), `insecureUrl` (URL `http:`), `missing` (không có mật khẩu); điểm tổng 0–100.
- `pwnedCount(password, fetch)`: SHA-1, gửi 5 ký tự đầu tới `api.pwnedpasswords.com/range/`, header `Add-Padding: true`.
- Giao diện: điểm tổng + từng nhóm, bấm mục để mở chi tiết; nút "Kiểm tra rò rỉ" (giải thích k-anonymity), tính lần lượt để không treo.
- [ ] Test core: phân loại đúng, nhóm dùng lại, điểm; `pwnedCount` với fetch giả (kiểm tra chỉ gửi prefix, đếm đúng, bỏ dòng padding count 0). E2E: kho có mật khẩu yếu/trùng → hiện đúng.

### Task 4: Mã 2FA (TOTP)

**Files:** Create `packages/core/src/totp.ts` (+test); Modify `LoginData` (`totp?: string`), web `ItemDetail`, extension popup + menu + nhận diện ô OTP.

- `parseTotp(input)`: chấp nhận secret base32 hoặc `otpauth://totp/...` (algorithm SHA1/SHA256/SHA512, digits 6/8, period); lỗi → `TotpError`.
- `totpCode(params, now)`: RFC 6238; kiểm bằng vector của RFC.
- Web: ô "Khóa 2FA" trong form, xem chi tiết hiện mã + vòng đếm ngược + sao chép.
- Extension: popup có nút sao chép mã; ô OTP (`autocomplete="one-time-code"`, tên `otp|totp|2fa|code` có 6–8 ký tự) có biểu tượng, menu liệt kê tài khoản cùng site có TOTP → điền mã.
- [ ] Test: vector RFC 6238 (SHA1/256/512), parse otpauth, base32 có khoảng trắng/chữ thường, secret sai báo lỗi; nhận diện ô OTP (jsdom); e2e web hiện mã và extension điền ô OTP.

### Task 5: Ghi chú bảo mật, lịch sử mật khẩu, nhập đầy đủ từ LastPass

**Files:** Modify `items.ts` (`NoteData`, `LoginData.history`), importers, exporter, importPlan; web sidebar + `Notes.tsx`; `ItemDetail` (lịch sử).

- `NoteData = { kind: 'note'; name; notes; categoryId; favorite }`; web: mục "Ghi chú bảo mật" (danh sách, xem, sửa, thùng rác chung, tìm kiếm).
- Lịch sử: khi đổi mật khẩu, mật khẩu cũ được đẩy vào `history` (tối đa 10, kèm thời điểm); chi tiết hiện lịch sử (ẩn, sao chép).
- LastPass: dòng `http://sn` → ghi chú bảo mật; cột `totp` → `totp` của tài khoản. Xuất/nhập file của ứng dụng giữ ghi chú, TOTP, lịch sử.
- [ ] Test: importer LastPass giữ ghi chú + TOTP; lịch sử giới hạn 10; export roundtrip; e2e nhập LastPass thấy ghi chú.

### Task 6: Tiện ích nhỏ

- Web: phím tắt `/` để tìm, `n` để thêm mục; thanh trên gọn lại trên điện thoại (gom nút vào menu).
- Extension: menu chuột phải "Tạo mật khẩu và điền" và "Mở My Password"; popup có nút điền tài khoản vào tab hiện tại.
- [ ] Test e2e cho phím tắt và menu điền từ popup.

### Task 7: Sửa lỗi nhỏ tồn đọng

Mỗi mục có test tái hiện:
- Backend: tạo đồng thời cùng ID → 409 thay vì 500; ghi log nguyên nhân lỗi 500; GORM bỏ log "record not found" và dùng câu truy vấn tham số; request token sai cũng bị giới hạn theo IP.
- Core/web: `normalizeUrl` chỉ hạ chữ scheme+host; tên file xuất theo ngày địa phương; nút sao chép không báo "đã sao chép" khi thất bại; kiểm tra tham số KDF của file nhập (giới hạn bộ nhớ/vòng lặp); xuất cảnh báo khi có mục không giải mã được; settings xung đột chỉ ghi đè phần vừa đổi.
- Extension: điền gửi theo `documentId`; `chrome.storage.local` chỉ cho ngữ cảnh tin cậy; lệnh popup chỉ nhận từ popup/callback đúng trang; lỗi 429 khi làm mới token không xóa phiên; thanh hỏi lưu chỉ hiện tối đa 2 lần.

### Task 8: Review độc lập, sửa, chạy toàn bộ test, phát hành
