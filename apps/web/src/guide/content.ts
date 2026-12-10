import type { GuideSection } from '../vault/route';

/**
 * The words of the user guide and of the guided tour, Vietnamese first. Both languages have the
 * same shape and are merged into the dictionaries in i18n.ts (`t.guide`, `t.tour`).
 *
 * A step may name a vault shortcut as `{k:action}` (an action of SHORTCUTS in vault/shortcuts.ts);
 * it is shown as key caps taken from that table, so the guide cannot drift from the real keys.
 * Every statement here describes something the product does today: when a feature changes,
 * change its section in both languages.
 */
export type GuideTopic = { title: string; steps: string[]; note?: string };
export type GuideSectionText = { title: string; lead: string; topics: GuideTopic[] };

export type GuideText = {
  title: string;
  intro: string;
  sectionsLabel: string;
  search: string;
  clearSearch: string;
  resultCount: (n: number) => string;
  noResults: (q: string) => string;
  noResultsHint: string;
  showAll: string;
  tourTitle: string;
  tourBody: string;
  startTour: string;
  open: (name: string) => string;
  sections: Record<GuideSection, GuideSectionText>;
  illus: {
    example: string;
    masterPassword: string;
    vault: string;
    yourDevice: string;
    readable: string;
    encrypt: string;
    server: string;
    ciphertextOnly: string;
    exampleSite: string;
    exampleTag1: string;
    exampleTag2: string;
    exampleCategory: string;
    fieldIcon: string;
    autoLockAfter: string;
  };
};

export type TourText = {
  label: string;
  replay: string;
  back: string;
  next: string;
  done: string;
  skip: string;
  step: (n: number, total: number) => string;
  steps: Record<'welcome' | 'nav' | 'add' | 'search' | 'list' | 'health' | 'authenticator' | 'account' | 'guide', { title: string; body: string }>;
};

export const guideVi: GuideText = {
  title: 'Hướng dẫn sử dụng',
  intro: 'Nhớ một. Quên phần còn lại. Mọi việc bạn có thể làm với One Last Key, từng bước một. Chọn một chủ đề hoặc gõ điều bạn cần tìm.',
  sectionsLabel: 'Chủ đề',
  search: 'Tìm trong hướng dẫn…',
  clearSearch: 'Xóa tìm kiếm',
  resultCount: (n) => `${n} mục hướng dẫn khớp`,
  noResults: (q) => `Không có hướng dẫn nào khớp “${q}”.`,
  noResultsHint: 'Thử từ ngắn hơn, ví dụ “nhập”, “2FA”, “khóa”.',
  showAll: 'Xem toàn bộ hướng dẫn',
  tourTitle: 'Vòng giới thiệu',
  tourBody: 'Một vòng ngắn chỉ từng phần chính ngay trên màn hình kho của bạn. Mất chưa tới một phút, xem lại bao nhiêu lần cũng được.',
  startTour: 'Bắt đầu vòng giới thiệu',
  open: (name) => `Mở ${name}`,
  sections: {
    start: {
      title: 'Bắt đầu: master password và khóa khôi phục',
      lead: 'One Last Key giữ mọi mật khẩu của bạn trong một kho, khóa bằng master password. Đó là mật khẩu duy nhất bạn cần nhớ.',
      topics: [
        {
          title: 'Tạo kho lần đầu',
          steps: [
            'Đăng nhập bằng tài khoản của bạn.',
            'Đặt master password, tối thiểu 12 ký tự. Thanh độ mạnh bên dưới cho biết nó đã đủ tốt chưa.',
            'Màn hình tiếp theo hiện khóa khôi phục. Bấm Sao chép hoặc In, rồi cất nó ở nơi an toàn, tách khỏi máy tính này.',
            'Đánh dấu “Tôi đã cất khóa khôi phục ở nơi an toàn” rồi bấm Tiếp tục.',
          ],
          note: 'Mất cả master password lẫn khóa khôi phục thì không ai lấy lại được dữ liệu, kể cả chúng tôi.',
        },
        {
          title: 'Mở khóa kho',
          steps: ['Mỗi lần mở trang, hoặc sau khi kho tự khóa, nhập master password rồi bấm Mở khóa.'],
        },
        {
          title: 'Quên master password',
          steps: ['Ở màn hình mở khóa, bấm “Quên master password?”.', 'Nhập khóa khôi phục và đặt master password mới.'],
        },
        {
          title: 'Quên master password khi extension vẫn đang mở',
          steps: [
            'Cần bật trước: Cài đặt → Bảo mật → “Authenticator để khôi phục”, nhập master password, quét mã QR bằng app authenticator rồi nhập mã 6 số.',
            'Khi quên master password: mở popup extension (kho phải còn đang mở) → menu tài khoản → “Quên master password?”.',
            'Nhập mã từ app authenticator và master password mới hai lần. Web và các máy khác dùng mật khẩu mới từ lần mở khóa sau; khóa khôi phục vẫn dùng được.',
          ],
          note: 'Máy chủ không giữ thứ gì mở được kho: chính extension đang mở đặt lại master password. Nếu mọi thiết bị đều đã khóa, chỉ còn khóa khôi phục.',
        },
        {
          title: 'Đổi master password hoặc khóa khôi phục',
          steps: [
            'Mở Cài đặt → Bảo mật.',
            'Nhập master password hiện tại, rồi master password mới hai lần.',
            'Muốn thay cả khóa khôi phục, đánh dấu “Tạo luôn khóa khôi phục mới”. Khóa cũ hết hiệu lực; khóa mới chỉ hiện một lần, hãy cất ngay.',
          ],
        },
      ],
    },
    items: {
      title: 'Thêm và sửa mục',
      lead: 'Kho có bốn loại mục: Đăng nhập, Thẻ thanh toán, Ghi chú bảo mật và Hồ sơ.',
      topics: [
        {
          title: 'Thêm một mục',
          steps: [
            'Bấm Thêm ở góc trên bên phải, hoặc nhấn {k:new}. Trong danh sách “Tất cả”, mục mới là một tài khoản đăng nhập; trong danh sách của một loại, mục mới thuộc loại đó.',
            'Muốn chọn loại, bấm mũi tên cạnh nút Thêm.',
            'Điền thông tin rồi bấm Lưu.',
          ],
        },
        {
          title: 'Tài khoản đăng nhập',
          steps: [
            'Nhập tên, địa chỉ trang, username và mật khẩu. Bỏ trống tên thì tên được lấy theo trang.',
            'Mỗi địa chỉ khớp theo “Cả tên miền” hoặc “Đúng host”; extension dựa vào đó để gợi ý đúng trang. Bấm “Thêm địa chỉ” nếu tài khoản dùng cho nhiều trang.',
            'Bấm nút cây đũa cạnh ô mật khẩu để tạo một mật khẩu mạnh.',
          ],
        },
        {
          title: 'Thẻ, ghi chú và hồ sơ',
          steps: [
            'Thẻ thanh toán: chủ thẻ, số thẻ, hạn dùng và mã CVV.',
            'Ghi chú bảo mật: tiêu đề và nội dung, hợp cho mật khẩu Wi-Fi hay mã khôi phục.',
            'Hồ sơ: họ tên, email, số điện thoại, địa chỉ. Extension dùng hồ sơ để điền các form.',
          ],
        },
        {
          title: 'Xem và sao chép',
          steps: [
            'Chọn một mục trong danh sách để xem chi tiết.',
            'Bấm vào một dòng (username, mật khẩu, số thẻ…) để sao chép giá trị của nó.',
            'Mật khẩu, số thẻ, CVV và trường kiểu Ẩn đã sao chép tự bị xóa khỏi clipboard sau 30 giây.',
            'Bấm biểu tượng con mắt để hiện mật khẩu; “Chữ lớn” hiện từng ký tự thật to để đọc cho dễ.',
          ],
        },
        {
          title: 'Sửa một mục',
          steps: [
            'Mở mục rồi bấm Sửa, hoặc nhấn {k:edit}.',
            'Khi bạn đổi mật khẩu, mật khẩu cũ được giữ trong “Lịch sử mật khẩu” của mục (10 mật khẩu gần nhất).',
            'Rời form khi chưa lưu, ứng dụng sẽ hỏi lại trước khi bỏ thay đổi.',
          ],
        },
      ],
    },
    organize: {
      title: 'Sắp xếp: danh mục, nhãn, yêu thích, trường tùy chỉnh',
      lead: 'Vài cách để tìm lại một mục nhanh hơn khi kho đã lớn.',
      topics: [
        {
          title: 'Danh mục',
          steps: [
            'Ở thanh bên, bấm biểu tượng cạnh chữ “Danh mục” để thêm, đổi tên hoặc xóa danh mục.',
            'Chọn danh mục cho một mục trong form sửa.',
            'Xóa một danh mục không xóa các mục bên trong: chúng chuyển về “Chưa phân loại”.',
          ],
        },
        {
          title: 'Nhãn',
          steps: [
            'Trong form sửa, gõ nhãn rồi nhấn Enter hoặc dấu phẩy. Một mục có thể mang nhiều nhãn.',
            'Các nhãn đang dùng hiện ở thanh bên; bấm một nhãn để lọc.',
          ],
        },
        {
          title: 'Yêu thích',
          steps: ['Mở một tài khoản, thẻ hoặc ghi chú rồi bấm ngôi sao ở đầu trang chi tiết.', 'Mục đó hiện trong “Yêu thích” ở thanh bên và trong tab Yêu thích của extension.'],
        },
        {
          title: 'Trường tùy chỉnh',
          steps: [
            'Trong form sửa, bấm “Thêm trường” để lưu thêm thông tin, ví dụ câu hỏi bảo mật hay mã khách hàng.',
            'Chọn kiểu: Văn bản, Ẩn (được che như mật khẩu) hoặc Liên kết (mở được).',
          ],
        },
        {
          title: 'Sắp xếp và cách hiển thị',
          steps: [
            'Bấm nút “Sắp xếp và hiển thị” ở đầu danh sách để xếp theo tên hoặc theo mục mới sửa, và chọn mật độ Thoải mái hoặc Gọn.',
            '“Trang web” ở thanh bên gom các tài khoản theo từng trang.',
          ],
        },
      ],
    },
    search: {
      title: 'Tìm kiếm và Tìm nhanh',
      lead: 'Hai cách tìm: lọc danh sách đang xem, hoặc Tìm nhanh từ bất cứ đâu.',
      topics: [
        {
          title: 'Tìm trong danh sách',
          steps: [
            'Gõ vào ô tìm ở trên cùng; nhấn {k:search} để nhảy tới ô đó.',
            'Tìm kiếm xem cả tên, địa chỉ trang, username, nhãn, ghi chú và trường tùy chỉnh. Gõ không dấu vẫn tìm ra chữ có dấu.',
            'Nhấn ↓ để xuống kết quả, Enter để mở kết quả đầu tiên, Esc để xóa ô tìm.',
          ],
          note: 'Mật khẩu và các giá trị bí mật khác không bao giờ được dùng để tìm.',
        },
        {
          title: 'Tìm nhanh',
          steps: [
            'Nhấn {k:quickFind} ở bất cứ đâu trong kho.',
            'Gõ để tìm một mục hoặc một lệnh: thêm mục, tạo mật khẩu, kiểm tra mật khẩu, đồng bộ, cài đặt, phím tắt, khóa.',
            'Enter để mở. Nhấn → trên một mục để xem các thao tác với nó, ví dụ sao chép mật khẩu.',
            'Khi chưa gõ gì, Tìm nhanh hiện các mục bạn mở gần đây.',
          ],
        },
      ],
    },
    shortcuts: {
      title: 'Phím tắt',
      lead: 'Nhấn {k:help} ở bất cứ đâu trong kho để xem bảng này.',
      topics: [
        {
          title: 'Lưu ý',
          steps: [
            'Các phím đơn (như {k:new}, {k:edit}, {k:search}) không chạy khi bạn đang gõ trong một ô nhập.',
            'Các tổ hợp sao chép ({k:copyUsername}, {k:copyPassword}) áp dụng cho tài khoản đang mở.',
          ],
        },
      ],
    },
    generator: {
      title: 'Tạo mật khẩu',
      lead: 'Để trình tạo nghĩ mật khẩu thay bạn: mỗi tài khoản một mật khẩu riêng, đủ dài và ngẫu nhiên.',
      topics: [
        {
          title: 'Mở trình tạo',
          steps: ['Bấm “Tạo mật khẩu” ở cuối thanh bên.', 'Hoặc khi đang sửa một tài khoản, bấm nút cây đũa cạnh ô mật khẩu rồi bấm “Dùng mật khẩu này”.'],
        },
        {
          title: 'Chọn kiểu mật khẩu',
          steps: [
            'Ký tự: chọn độ dài và các loại ký tự (chữ hoa, chữ thường, chữ số, ký hiệu); có thể tránh các ký tự dễ nhầm như 0 và O.',
            'Cụm từ: vài từ ngẫu nhiên nối với nhau, dễ gõ và dễ nhớ hơn; chọn số từ, ký tự ngăn cách, viết hoa chữ đầu, thêm một chữ số.',
            'Bấm Tạo lại để lấy mật khẩu khác, Sao chép để dùng ngay.',
          ],
          note: 'Lựa chọn của bạn được lưu trong kho, nên extension cũng tạo mật khẩu theo đúng cách đó.',
        },
      ],
    },
    health: {
      title: 'Kiểm tra mật khẩu và rò rỉ',
      lead: '“Kiểm tra mật khẩu” chỉ ra những tài khoản nên đổi mật khẩu trước.',
      topics: [
        {
          title: 'Xem tình trạng kho',
          steps: [
            'Bấm “Kiểm tra mật khẩu” ở thanh bên.',
            'Trang này cho điểm an toàn và xếp các tài khoản theo vấn đề: mật khẩu đã lộ, yếu, dùng lại, hơn một năm chưa đổi, trang không dùng HTTPS, chưa có mật khẩu, mục trùng lặp, có thể bật xác thực hai bước.',
            'Bấm một tài khoản để mở nó, hoặc dùng nút bên cạnh (Đổi mật khẩu, Sửa địa chỉ…) để sửa ngay.',
            'Cảnh báo nào không cần, bấm “Bỏ qua”. Bấm “Hiện lại tất cả” để xem lại các cảnh báo đã bỏ qua.',
          ],
        },
        {
          title: 'Kiểm tra rò rỉ tự động',
          steps: [
            'Khi kho đang mở, mật khẩu được so với cơ sở dữ liệu các vụ rò rỉ của Have I Been Pwned: mỗi tuần một lần, và mỗi khi một mật khẩu thay đổi.',
            'Muốn kiểm tra ngay, bấm “Kiểm tra rò rỉ” trong trang Kiểm tra mật khẩu.',
          ],
          note: 'Mật khẩu không rời khỏi máy: chỉ 5 ký tự đầu của mã băm SHA-1 được gửi đi. Kết quả được lưu trong kho, đã mã hóa.',
        },
        {
          title: 'Tắt kiểm tra tự động',
          steps: ['Mở Cài đặt → Bảo mật.', 'Bỏ đánh dấu “Tự động kiểm tra rò rỉ”. Các kết quả đã lưu cũng bị xóa.'],
        },
      ],
    },
    '2fa': {
      title: 'Mã 2FA và quét mã QR',
      lead: 'Lưu khóa xác thực hai bước cạnh mật khẩu, One Last Key sẽ tạo mã cho bạn.',
      topics: [
        {
          title: 'Mọi mã 2FA ở một chỗ',
          steps: [
            'Bấm Authenticator trên thanh bên để xem mã 2FA của mọi tài khoản, mỗi mã kèm vòng đếm ngược.',
            'Bấm vào một mã để sao chép; mã tự xóa khỏi bộ nhớ tạm sau 30 giây. Còn vài giây thì mã kế tiếp hiện bên cạnh.',
            'Trong extension, tab Authenticator của cửa sổ extension cũng liệt kê các mã này.',
          ],
        },
        {
          title: 'Thêm mã 2FA không kèm mật khẩu',
          steps: [
            'Trên màn hình Authenticator, bấm “Thêm mã 2FA”.',
            'Nhập khóa, chọn ảnh mã QR hoặc dán ảnh vào ô khóa. Để trống tên thì mục lấy tên của dịch vụ trong mã QR.',
            'Cần thêm mật khẩu hay địa chỉ trang thì bấm “Thêm trường khác”.',
          ],
        },
        {
          title: 'Chuyển từ Google Authenticator',
          steps: [
            'Trong Google Authenticator, chọn Chuyển tài khoản → Xuất tài khoản và chụp màn hình từng mã QR.',
            'Trong One Last Key, mở Cài đặt → Nhập dữ liệu → “Nhập từ Google Authenticator” và chọn các ảnh đó.',
            'Xem trước rồi bấm Nhập. Mã dạng đếm (HOTP) chưa được hỗ trợ và sẽ bị bỏ qua.',
          ],
        },
        {
          title: 'Lưu khóa 2FA',
          steps: [
            'Sửa tài khoản đăng nhập và tìm ô “Khóa 2FA (TOTP)”.',
            'Dán mã bí mật hoặc liên kết otpauth:// lấy từ trang thiết lập xác thực hai bước.',
            'Hoặc bấm “Quét mã QR” rồi chọn ảnh chụp mã QR; cũng có thể dán ảnh (Ctrl+V) vào ô này.',
            'Bấm Lưu.',
          ],
          note: 'Không cần camera hay cấp quyền gì: mã QR được đọc từ ảnh, ngay trên máy bạn.',
        },
        {
          title: 'Dùng mã',
          steps: [
            'Mở tài khoản: mã hiện cùng vòng đếm ngược số giây còn hiệu lực.',
            'Bấm vào dòng mã để sao chép.',
            'Với extension, bấm biểu tượng One Last Key trong ô nhập mã xác thực trên trang để điền mã.',
          ],
        },
      ],
    },
    archive: {
      title: 'Lưu trữ, thùng rác và nhân bản',
      lead: 'Ba thao tác này nằm trong nút “Tùy chọn khác” (ba chấm) ở đầu trang chi tiết của mỗi mục.',
      topics: [
        {
          title: 'Lưu trữ',
          steps: [
            'Mở mục, bấm “Tùy chọn khác” → Lưu trữ.',
            'Mục lưu trữ được giữ lại nhưng không hiện trong danh sách, tìm kiếm và gợi ý điền.',
            'Xem lại trong “Lưu trữ” ở thanh bên; mở mục rồi chọn “Bỏ lưu trữ” để đưa nó trở lại.',
          ],
        },
        {
          title: 'Thùng rác',
          steps: [
            'Mở mục, bấm “Tùy chọn khác” → Chuyển vào thùng rác. Lỡ tay thì bấm Hoàn tác trên thông báo vừa hiện.',
            'Mục nằm trong thùng rác 30 ngày rồi bị xóa vĩnh viễn.',
            'Trong “Thùng rác”, mở mục để Khôi phục hoặc Xóa vĩnh viễn.',
          ],
        },
        {
          title: 'Nhân bản',
          steps: ['Mở mục, bấm “Tùy chọn khác” → Nhân bản.', 'Một bản sao tên “… (bản sao)” được tạo và mở ra để bạn sửa.'],
        },
      ],
    },
    'import-export': {
      title: 'Nhập và xuất dữ liệu',
      lead: 'Chuyển dữ liệu từ trình quản lý mật khẩu khác sang, và giữ một bản sao lưu cho riêng bạn.',
      topics: [
        {
          title: 'Nhập',
          steps: [
            'Xuất dữ liệu từ ứng dụng cũ ra file: JSON của One Last Key hoặc Bitwarden, hoặc CSV của Bitwarden, 1Password, KeePass, Firefox, LastPass, Chrome.',
            'Mở Cài đặt → Nhập dữ liệu và bấm “Chọn file…” (tối đa 10 MB).',
            'Xem trước: số tài khoản sẽ nhập, mục trùng với mục đã có (được bỏ qua), danh mục mới.',
            'Bấm Nhập.',
          ],
          note: 'File được đọc và mã hóa ngay trên máy này. File Bitwarden đã mã hóa không đọc được: hãy xuất lại ở dạng .json không mã hóa hoặc .csv. Nhập xong nhớ xóa file.',
        },
        {
          title: 'Xuất',
          steps: [
            'Mở Cài đặt → Xuất dữ liệu.',
            'Chọn “JSON mã hóa (khuyên dùng)” và đặt một mật khẩu riêng cho file. File này nhập lại được vào One Last Key.',
            'Chỉ chọn “JSON không mã hóa” khi thật cần: ai có file cũng đọc được mọi mật khẩu.',
            'Bấm “Xuất file”.',
          ],
          note: 'File xuất không gồm các mục trong thùng rác. Nên xuất một bản sao lưu mã hóa theo định kỳ.',
        },
      ],
    },
    extension: {
      title: 'Extension trình duyệt',
      lead: 'Extension điền và lưu tài khoản ngay trên trang web. Dùng được trên Chrome và các trình duyệt nhân Chromium như Edge, Brave.',
      topics: [
        {
          title: 'Cài đặt và đăng nhập',
          steps: [
            'Bấm “Cài extension” bên dưới để tải file zip mới nhất, rồi giải nén.',
            'Mở chrome://extensions, bật Developer mode, chọn Load unpacked và trỏ tới thư mục vừa giải nén.',
            'Bấm biểu tượng One Last Key trên thanh công cụ, đăng nhập, rồi nhập master password để mở khóa.',
          ],
          note: 'Kho phải được tạo trong web vault trước.',
        },
        {
          title: 'Điền tài khoản',
          steps: [
            'Bấm vào ô đăng nhập trên trang, rồi bấm biểu tượng chìa khóa hiện trong ô (hoặc nhấn Ctrl+Shift+L).',
            'Chọn tài khoản: username và mật khẩu được điền. Nếu kho đang khóa, nhập master password ngay trong menu này để mở khóa.',
            'Menu này cũng điền thẻ thanh toán, hồ sơ và mã 2FA vào các ô phù hợp.',
          ],
          note: 'Extension không bao giờ tự điền khi trang vừa tải: luôn là bạn chọn. Trên trang http:// không mã hóa, bạn phải bấm thêm một lần nữa để xác nhận.',
        },
        {
          title: 'Lưu tài khoản mới',
          steps: [
            'Sau khi bạn đăng nhập hoặc đăng ký ở một trang, thanh “Lưu tài khoản cho …?” hiện ra.',
            'Bấm Lưu, “Để sau”, hoặc “Không bao giờ với trang này”.',
            'Khi bạn đổi mật khẩu ở một trang đã lưu, thanh này đề nghị Cập nhật.',
            'Khi đăng ký tài khoản mới hoặc đổi mật khẩu, bấm biểu tượng trong ô mật khẩu và chọn “Tạo mật khẩu mạnh”, rồi “Dùng mật khẩu này” để điền, hoặc nút sao chép để dán ở chỗ khác. Nút tùy chọn bên cạnh đổi độ dài và loại ký tự ngay tại đó.',
          ],
        },
        {
          title: 'Cửa sổ extension',
          steps: [
            'Bấm biểu tượng One Last Key trên thanh công cụ (hoặc nhấn Ctrl+Shift+K).',
            'Tab “Trang này” liệt kê tài khoản của trang đang mở; các tab còn lại là Yêu thích, Gần đây, Tất cả và Tạo mật khẩu.',
            'Gõ để tìm trong cả kho. Dùng ↑ ↓ để chọn, Enter để điền hoặc sao chép.',
            'Nút + thêm tài khoản mới; nút ổ khóa khóa kho.',
          ],
        },
      ],
    },
    security: {
      title: 'Khóa kho và mẹo an toàn',
      lead: 'Khi kho đã khóa, không ai đọc được dữ liệu nếu không có master password.',
      topics: [
        {
          title: 'Khóa kho',
          steps: [
            'Bấm ổ khóa cạnh tên bạn ở đầu thanh bên, hoặc chọn Khóa trong menu tài khoản.',
            'Kho tự khóa sau một thời gian không dùng, mặc định là 15 phút.',
            'Đổi thời gian trong Cài đặt → Bảo mật → “Tự khóa sau khi không dùng” (từ 1 phút tới 4 giờ). Thời gian này áp dụng cho web vault.',
            'Extension có thời gian riêng cho từng máy: bấm tên bạn trong cửa sổ extension và chọn “Tự khóa sau” (từ 15 phút tới 30 ngày, mặc định 30 ngày). Từ 1 ngày trở lên, extension vẫn mở khóa sau khi bạn tắt trình duyệt, vì khóa kho được lưu trên máy đó: chỉ nên dùng trên máy của riêng bạn.',
          ],
        },
        {
          title: 'Mẹo an toàn',
          steps: [
            'Đặt master password dài, tốt nhất là một cụm vài từ chỉ bạn biết, và đừng dùng nó ở bất cứ nơi nào khác.',
            'Cất khóa khôi phục trên giấy hoặc một nơi an toàn khác, không để chung với máy tính.',
            'Khóa kho khi rời máy. Trên máy dùng chung, hãy đăng xuất khi xong.',
            'Mỗi tài khoản một mật khẩu riêng do trình tạo sinh ra, và bật xác thực hai bước ở những nơi có hỗ trợ.',
            'Thỉnh thoảng xuất một bản sao lưu mã hóa.',
          ],
        },
        {
          title: 'Xóa tài khoản',
          steps: ['Cài đặt → Tài khoản → “Xóa tài khoản” xóa vĩnh viễn kho của bạn trên máy chủ. Hãy xuất dữ liệu trước nếu còn cần.'],
        },
      ],
    },
    sync: {
      title: 'Đồng bộ và máy chủ thấy gì',
      lead: 'Kho của bạn nằm trên máy chủ ở dạng đã mã hóa, nên dùng được trên nhiều thiết bị.',
      topics: [
        {
          title: 'Đồng bộ',
          steps: [
            'Mỗi thay đổi được gửi lên máy chủ ngay khi bạn bấm Lưu.',
            'Kho tự lấy thay đổi từ các thiết bị khác khi mở khóa và cứ 5 phút một lần. Muốn lấy ngay, mở menu tài khoản → Đồng bộ.',
            'Nếu cùng một mục được sửa ở hai nơi, bản của bạn được lưu thành một mục riêng nên không mất gì.',
          ],
        },
        {
          title: 'Máy chủ thấy gì và không thấy gì',
          steps: [
            'Thấy: email đăng nhập của bạn, số lượng mục, thời điểm thay đổi, và bản mã của từng mục.',
            'Không thấy: master password, mật khẩu, tên mục, ghi chú, mã 2FA hay bất cứ nội dung nào trong kho.',
            'Mọi thứ được mã hóa ngay trên máy bạn trước khi gửi đi, kể cả chúng tôi cũng chỉ thấy dữ liệu vô nghĩa.',
          ],
          note: 'Vì máy chủ không có master password, không ai đặt lại nó giúp bạn được. Hãy giữ khóa khôi phục.',
        },
      ],
    },
  },
  illus: {
    example: 'Ví dụ minh họa',
    masterPassword: 'Master password',
    vault: 'Kho của bạn',
    yourDevice: 'Máy của bạn',
    readable: 'đọc được',
    encrypt: 'Mã hóa',
    server: 'Máy chủ',
    ciphertextOnly: 'chỉ bản mã',
    exampleSite: 'Thư điện tử',
    exampleTag1: 'công việc',
    exampleTag2: 'gia đình',
    exampleCategory: 'Ngân hàng',
    fieldIcon: 'Biểu tượng trong ô nhập',
    autoLockAfter: 'Tự khóa sau',
  },
};

export const guideEn: GuideText = {
  title: 'User guide',
  intro: 'Remember one. Forget the rest. Everything you can do with One Last Key, one step at a time. Pick a topic or type what you are looking for.',
  sectionsLabel: 'Topics',
  search: 'Search the guide…',
  clearSearch: 'Clear search',
  resultCount: (n) => (n === 1 ? '1 matching topic' : `${n} matching topics`),
  noResults: (q) => `Nothing in the guide matches “${q}”.`,
  noResultsHint: 'Try a shorter word, such as “import”, “2FA” or “lock”.',
  showAll: 'Show the whole guide',
  tourTitle: 'Guided tour',
  tourBody: 'A short tour that points at each main part on your own vault screen. It takes less than a minute and you can replay it as often as you like.',
  startTour: 'Start the tour',
  open: (name) => `Open ${name}`,
  sections: {
    start: {
      title: 'Getting started: master password and recovery key',
      lead: 'One Last Key keeps all your passwords in one vault, locked with your master password. It is the only password you have to remember.',
      topics: [
        {
          title: 'Creating your vault',
          steps: [
            'Sign in with your account.',
            'Choose a master password of at least 12 characters. The strength bar below it tells you whether it is good enough.',
            'The next screen shows your recovery key. Press Copy or Print, then keep it somewhere safe, away from this computer.',
            'Tick “I have stored my recovery key somewhere safe” and press Continue.',
          ],
          note: 'If you lose both the master password and the recovery key, nobody can get your data back, not even us.',
        },
        {
          title: 'Unlocking',
          steps: ['Each time you open the page, or after the vault has locked itself, type your master password and press Unlock.'],
        },
        {
          title: 'If you forget the master password',
          steps: ['On the unlock screen, press “Forgot master password?”.', 'Enter your recovery key and choose a new master password.'],
        },
        {
          title: 'If you forget the master password while an extension is still unlocked',
          steps: [
            'Turn it on beforehand: Settings → Security → “Recovery authenticator”, enter your master password, scan the QR code with your authenticator app, then type the 6-digit code.',
            'When you forget the master password: open the extension popup (the vault must still be unlocked) → account menu → “Forgot master password?”.',
            'Enter the code from your authenticator app and the new master password twice. The web and your other devices use the new password from the next unlock; your recovery key still works.',
          ],
          note: 'The server holds nothing that opens your vault: the unlocked extension itself sets the new master password. If every device is locked, only the recovery key is left.',
        },
        {
          title: 'Changing the master password or the recovery key',
          steps: [
            'Open Settings → Security.',
            'Enter your current master password, then the new one twice.',
            'To replace the recovery key as well, tick “Also create a new recovery key”. The old key stops working; the new one is shown once, so store it right away.',
          ],
        },
      ],
    },
    items: {
      title: 'Adding and editing items',
      lead: 'A vault holds four kinds of items: Logins, Payment cards, Secure notes and Profiles.',
      topics: [
        {
          title: 'Adding an item',
          steps: [
            'Press New in the top right corner, or press {k:new}. In “All items” the new item is a login; in the list of one kind it is of that kind.',
            'To pick the kind, press the arrow next to New.',
            'Fill it in and press Save.',
          ],
        },
        {
          title: 'Logins',
          steps: [
            'Enter a name, the site address, the username and the password. If you leave the name empty it is taken from the site.',
            'Each address matches either the “Whole domain” or the “Exact host”; the extension uses this to suggest the login on the right site. Press “Add address” when one login is used on several sites.',
            'Press the wand button next to the password field to generate a strong password.',
          ],
        },
        {
          title: 'Cards, notes and profiles',
          steps: [
            'Payment card: cardholder, card number, expiry and security code (CVV).',
            'Secure note: a title and text, good for a Wi-Fi password or recovery codes.',
            'Profile: name, email, phone and address. The extension fills forms from a profile.',
          ],
        },
        {
          title: 'Viewing and copying',
          steps: [
            'Pick an item in the list to see its details.',
            'Click a row (username, password, card number…) to copy its value.',
            'A copied password, card number, CVV or Hidden field is cleared from the clipboard after 30 seconds.',
            'Press the eye to show a password; “Large type” shows it character by character, big enough to read aloud.',
          ],
        },
        {
          title: 'Editing an item',
          steps: [
            'Open the item and press Edit, or press {k:edit}.',
            'When you change a password, the old one is kept in the item’s “Password history” (the last 10 passwords).',
            'If you leave a form without saving, the app asks before dropping your changes.',
          ],
        },
      ],
    },
    organize: {
      title: 'Organising: categories, tags, favourites, custom fields',
      lead: 'A few ways to find an item faster once the vault has grown.',
      topics: [
        {
          title: 'Categories',
          steps: [
            'In the sidebar, press the icon next to “Categories” to add, rename or delete categories.',
            'Choose an item’s category in its edit form.',
            'Deleting a category does not delete its items: they move to “Uncategorized”.',
          ],
        },
        {
          title: 'Tags',
          steps: ['In the edit form, type a tag and press Enter or a comma. An item can carry several tags.', 'Tags in use are listed in the sidebar; press one to filter.'],
        },
        {
          title: 'Favourites',
          steps: ['Open a login, card or note and press the star at the top of its details.', 'It then shows under “Favorites” in the sidebar and on the Favorites tab of the extension.'],
        },
        {
          title: 'Custom fields',
          steps: [
            'In the edit form, press “Add field” to keep extra information, such as a security question or a customer number.',
            'Choose its type: Text, Hidden (masked like a password) or Link (can be opened).',
          ],
        },
        {
          title: 'Sorting and density',
          steps: [
            'Press “Sort and display” at the top of the list to sort by name or by most recently changed, and to choose the Comfortable or Compact density.',
            '“Sites” in the sidebar groups your logins by site.',
          ],
        },
      ],
    },
    search: {
      title: 'Search and Quick Find',
      lead: 'Two ways to find things: filter the list you are looking at, or use Quick Find from anywhere.',
      topics: [
        {
          title: 'Searching the list',
          steps: [
            'Type in the search box at the top; press {k:search} to jump to it.',
            'Search looks at names, site addresses, usernames, tags, notes and custom fields. Accents do not matter.',
            'Press ↓ to move into the results, Enter to open the first one, Esc to clear the box.',
          ],
          note: 'Passwords and other secret values are never searched.',
        },
        {
          title: 'Quick Find',
          steps: [
            'Press {k:quickFind} anywhere in the vault.',
            'Type to find an item or a command: add an item, generate a password, password health, sync, settings, shortcuts, lock.',
            'Enter opens it. Press → on an item to see what you can do with it, such as copying its password.',
            'Before you type, Quick Find lists the items you opened last.',
          ],
        },
      ],
    },
    shortcuts: {
      title: 'Keyboard shortcuts',
      lead: 'Press {k:help} anywhere in the vault to see this table.',
      topics: [
        {
          title: 'Good to know',
          steps: [
            'Single keys (such as {k:new}, {k:edit}, {k:search}) do nothing while you are typing in a field.',
            'The copy chords ({k:copyUsername}, {k:copyPassword}) act on the login that is open.',
          ],
        },
      ],
    },
    generator: {
      title: 'Password generator',
      lead: 'Let the generator think of passwords for you: one per account, long and random.',
      topics: [
        {
          title: 'Opening the generator',
          steps: ['Press “Generate password” at the bottom of the sidebar.', 'Or, while editing a login, press the wand button next to the password field and then “Use this password”.'],
        },
        {
          title: 'Choosing the kind of password',
          steps: [
            'Characters: choose the length and the character types (upper case, lower case, digits, symbols); look-alikes such as 0 and O can be left out.',
            'Passphrase: a few random words joined together, easier to type and remember; choose the number of words, the separator, capitals and an added digit.',
            'Press Regenerate for another one and Copy to use it.',
          ],
          note: 'Your choices are saved in the vault, so the extension generates passwords the same way.',
        },
      ],
    },
    health: {
      title: 'Password health and breach check',
      lead: '“Password health” shows which accounts need a new password first.',
      topics: [
        {
          title: 'Checking your vault',
          steps: [
            'Press “Password health” in the sidebar.',
            'The page gives a safety score and groups your logins by problem: breached, weak, reused, unchanged for over a year, sites without HTTPS, missing passwords, duplicate items, and sites where two-factor sign-in could be turned on.',
            'Press a login to open it, or use the button next to it (Change password, Fix address…) to fix it right there.',
            'Press “Ignore” on a warning you do not need. “Show all again” brings ignored warnings back.',
          ],
        },
        {
          title: 'Automatic breach check',
          steps: [
            'While the vault is open, passwords are compared with the Have I Been Pwned database of known breaches: once a week, and whenever a password changes.',
            'To check right now, press “Check for breaches” on the Password health page.',
          ],
          note: 'Passwords never leave your device: only the first 5 characters of the SHA-1 hash are sent. Results are stored in the vault, encrypted.',
        },
        {
          title: 'Turning the automatic check off',
          steps: ['Open Settings → Security.', 'Untick “Check for breaches automatically”. Stored results are removed as well.'],
        },
      ],
    },
    '2fa': {
      title: '2FA codes and QR scanning',
      lead: 'Keep the two-factor key next to the password and One Last Key makes the codes for you.',
      topics: [
        {
          title: 'Every 2FA code in one place',
          steps: [
            'Click Authenticator in the sidebar to see the 2FA codes of all your accounts, each with its countdown.',
            'Click a code to copy it; it leaves the clipboard after 30 seconds. In the last few seconds the next code shows next to it.',
            'In the extension, the Authenticator tab of the extension window lists the same codes.',
          ],
        },
        {
          title: 'Add a 2FA code without a password',
          steps: [
            'On the Authenticator screen, click “Add 2FA code”.',
            'Enter the key, choose a picture of the QR code, or paste the picture into the key field. Leave the name empty to use the service named in the QR code.',
            'To add a password or a site address, click “More fields”.',
          ],
        },
        {
          title: 'Move from Google Authenticator',
          steps: [
            'In Google Authenticator, choose Transfer accounts → Export accounts and take a screenshot of each QR code.',
            'In One Last Key, open Settings → Import → “Import from Google Authenticator” and choose those pictures.',
            'Check the preview, then click Import. Counter-based (HOTP) codes are not supported yet and are skipped.',
          ],
        },
        {
          title: 'Saving a 2FA key',
          steps: [
            'Edit the login and find the “2FA key (TOTP)” field.',
            'Paste the secret or the otpauth:// link from the site’s two-factor setup page.',
            'Or press “Scan QR code” and choose a picture of the QR code; you can also paste an image (Ctrl+V) into the field.',
            'Press Save.',
          ],
          note: 'No camera and no permission needed: the QR code is read from the picture, on your device.',
        },
        {
          title: 'Using a code',
          steps: [
            'Open the login: the code is shown with a ring counting down the seconds it stays valid.',
            'Click the code row to copy it.',
            'With the extension, press the One Last Key icon in the code field on the page to fill the code.',
          ],
        },
      ],
    },
    archive: {
      title: 'Archive, trash and duplicate',
      lead: 'These three live under “More options” (the three dots) at the top of every item’s details.',
      topics: [
        {
          title: 'Archive',
          steps: [
            'Open the item and press “More options” → Archive.',
            'An archived item is kept, but it no longer shows in lists, search or fill suggestions.',
            'Find it under “Archive” in the sidebar; open it and choose “Unarchive” to bring it back.',
          ],
        },
        {
          title: 'Trash',
          steps: [
            'Open the item and press “More options” → Move to trash. If that was a slip, press Undo on the message that appears.',
            'An item stays in the trash for 30 days and is then deleted for good.',
            'Under “Trash”, open an item to Restore it or Delete it forever.',
          ],
        },
        {
          title: 'Duplicate',
          steps: ['Open the item and press “More options” → Duplicate.', 'A copy named “… (copy)” is created and opened for you to edit.'],
        },
      ],
    },
    'import-export': {
      title: 'Import and export',
      lead: 'Bring your data over from another password manager, and keep a backup of your own.',
      topics: [
        {
          title: 'Importing',
          steps: [
            'Export your data from the old app to a file: JSON from One Last Key or Bitwarden, or CSV from Bitwarden, 1Password, KeePass, Firefox, LastPass or Chrome.',
            'Open Settings → Import and press “Choose file…” (10 MB at most).',
            'Check the preview: how many logins will be imported, which ones already exist (skipped), and new categories.',
            'Press Import.',
          ],
          note: 'The file is read and encrypted on this device. An encrypted Bitwarden file cannot be read: export it again as unencrypted .json or .csv. Delete the file once the import is done.',
        },
        {
          title: 'Exporting',
          steps: [
            'Open Settings → Export.',
            'Choose “Encrypted JSON (recommended)” and give the file its own password. This file can be imported back into One Last Key.',
            'Choose “Unencrypted JSON” only when you really need it: anyone who has the file can read every password.',
            'Press Export.',
          ],
          note: 'The export leaves out items in the trash. Export an encrypted backup from time to time.',
        },
      ],
    },
    extension: {
      title: 'Browser extension',
      lead: 'The extension fills and saves logins right on the web page. It works in Chrome and other Chromium browsers such as Edge and Brave.',
      topics: [
        {
          title: 'Installing and signing in',
          steps: [
            'Press “Get the extension” below to download the latest zip file, and unpack it.',
            'Open chrome://extensions, turn on Developer mode, choose Load unpacked and point it at the unpacked folder.',
            'Press the One Last Key icon in the toolbar, sign in, then type your master password to unlock.',
          ],
          note: 'The vault has to be created in the web vault first.',
        },
        {
          title: 'Filling a login',
          steps: [
            'Click a sign-in field on the page, then press the key icon that appears in it (or press Ctrl+Shift+L).',
            'Pick a login: the username and password are filled in. If the vault is locked, type your master password right in this menu to unlock it.',
            'The same menu fills payment cards, profiles and 2FA codes into matching fields.',
          ],
          note: 'The extension never fills by itself when a page loads: you always choose. On an unencrypted http:// page you have to press once more to confirm.',
        },
        {
          title: 'Saving a new login',
          steps: [
            'After you sign in or sign up on a site, the bar “Save login for …?” appears.',
            'Press Save, “Not now”, or “Never for this site”.',
            'When you change the password of a saved site, the bar offers to Update it.',
            'When signing up or changing a password, press the icon in any password field and choose “Generate a strong password”, then “Use this password” to fill it, or the copy button to paste it elsewhere. The options button next to it changes the length and the kinds of characters right there.',
          ],
        },
        {
          title: 'The extension window',
          steps: [
            'Press the One Last Key icon in the toolbar (or press Ctrl+Shift+K).',
            'The “This page” tab lists the logins for the site you are on; the other tabs are Favorites, Recent, All items and Generator.',
            'Type to search the whole vault. Use ↑ ↓ to choose and Enter to fill or copy.',
            'The + button adds a login; the padlock locks the vault.',
          ],
        },
      ],
    },
    security: {
      title: 'Locking and staying safe',
      lead: 'Once the vault is locked, nobody can read it without the master password.',
      topics: [
        {
          title: 'Locking the vault',
          steps: [
            'Press the padlock next to your name at the top of the sidebar, or choose Lock in the account menu.',
            'The vault locks itself after a while without use: 15 minutes unless you change it.',
            'Change the time under Settings → Security → “Lock after inactivity” (from 1 minute to 4 hours). It applies to the web vault.',
            'The extension has its own time on each computer: press your name in the extension window and choose “Lock after” (from 15 minutes to 30 days; 30 days unless you change it). From 1 day up, the extension stays unlocked after you close the browser, because the vault key is kept on that computer: use it only on a computer of your own.',
          ],
        },
        {
          title: 'Safety tips',
          steps: [
            'Make the master password long, ideally a few words only you know, and never use it anywhere else.',
            'Keep the recovery key on paper or in another safe place, not with the computer.',
            'Lock the vault when you step away. On a shared computer, sign out when you are done.',
            'Give every account its own generated password, and turn on two-factor sign-in wherever a site offers it.',
            'Export an encrypted backup now and then.',
          ],
        },
        {
          title: 'Deleting your account',
          steps: ['Settings → Account → “Delete account” removes your vault from the server for good. Export your data first if you still need it.'],
        },
      ],
    },
    sync: {
      title: 'Sync and what the server sees',
      lead: 'Your vault is stored on the server in encrypted form, so you can use it on several devices.',
      topics: [
        {
          title: 'Sync',
          steps: [
            'Every change is sent to the server as soon as you press Save.',
            'The vault fetches changes from your other devices when you unlock and every 5 minutes. To fetch them now, open the account menu → Sync.',
            'If the same item is edited in two places, your version is saved as a separate item, so nothing is lost.',
          ],
        },
        {
          title: 'What the server can and cannot see',
          steps: [
            'It sees: your sign-in email, how many items you have, when they changed, and the ciphertext of each item.',
            'It does not see: your master password, passwords, item names, notes, 2FA codes or anything else inside the vault.',
            'Everything is encrypted on your device before it is sent; even we see only meaningless data.',
          ],
          note: 'Because the server does not have your master password, nobody can reset it for you. Keep your recovery key.',
        },
      ],
    },
  },
  illus: {
    example: 'Illustration',
    masterPassword: 'Master password',
    vault: 'Your vault',
    yourDevice: 'Your device',
    readable: 'readable',
    encrypt: 'Encrypt',
    server: 'Server',
    ciphertextOnly: 'ciphertext only',
    exampleSite: 'Email',
    exampleTag1: 'work',
    exampleTag2: 'family',
    exampleCategory: 'Banking',
    fieldIcon: 'The icon in the field',
    autoLockAfter: 'Locks after',
  },
};

export const tourVi: TourText = {
  label: 'Vòng giới thiệu',
  replay: 'Xem lại vòng giới thiệu',
  back: 'Quay lại',
  next: 'Tiếp',
  done: 'Xong',
  skip: 'Bỏ qua',
  step: (n, total) => `Bước ${n} trên ${total}`,
  steps: {
    welcome: { title: 'Chào mừng bạn đến One Last Key', body: 'Một vòng ngắn qua những phần chính của kho. Bạn có thể bỏ qua bây giờ và xem lại bất cứ lúc nào.' },
    nav: { title: 'Thanh bên', body: 'Lọc kho theo loại mục, danh mục và nhãn. Yêu thích, Lưu trữ và Thùng rác cũng ở đây. Trên màn hình hẹp, thanh bên mở bằng nút menu ở góc trên bên trái.' },
    add: { title: 'Thêm mục', body: 'Bấm Thêm để lưu một tài khoản. Mũi tên bên cạnh cho bạn chọn thẻ thanh toán, ghi chú, hồ sơ, hoặc mở trình tạo mật khẩu.' },
    search: { title: 'Tìm kiếm và Tìm nhanh', body: 'Gõ vào đây để lọc danh sách. Nhấn {k:quickFind} ở bất cứ đâu để tìm một mục hoặc chạy một lệnh.' },
    list: { title: 'Danh sách và chi tiết', body: 'Chọn một mục để xem chi tiết. Trong trang chi tiết, bấm vào một dòng như username hay mật khẩu để sao chép.' },
    health: { title: 'Kiểm tra mật khẩu', body: 'Mục “Kiểm tra mật khẩu” trong thanh bên tìm mật khẩu yếu, dùng lại hoặc đã lộ trong các vụ rò rỉ, để bạn đổi ngay.' },
    authenticator: { title: 'Authenticator', body: 'Mục “Authenticator” trong thanh bên hiện mã 2FA của mọi tài khoản. Bấm vào mã để sao chép, hoặc thêm mã 2FA mới và nhập từ Google Authenticator.' },
    account: { title: 'Menu tài khoản', body: 'Khóa kho, đồng bộ, đổi giao diện sáng hoặc tối, đổi ngôn ngữ và mở cài đặt.' },
    guide: { title: 'Hướng dẫn sử dụng', body: 'Mọi tính năng được giải thích từng bước ở đây. Muốn xem lại vòng giới thiệu này, mở Hướng dẫn sử dụng hoặc menu tài khoản.' },
  },
};

export const tourEn: TourText = {
  label: 'Guided tour',
  replay: 'Replay the tour',
  back: 'Back',
  next: 'Next',
  done: 'Done',
  skip: 'Skip',
  step: (n, total) => `Step ${n} of ${total}`,
  steps: {
    welcome: { title: 'Welcome to One Last Key', body: 'A short tour of the main parts of your vault. You can skip it now and replay it whenever you like.' },
    nav: { title: 'The sidebar', body: 'Filter the vault by kind, category and tag. Favorites, the Archive and the Trash are here too. On a narrow screen, the sidebar opens with the menu button in the top left corner.' },
    add: { title: 'Adding items', body: 'Press New to save a login. The arrow next to it lets you pick a payment card, a note or a profile, or open the password generator.' },
    search: { title: 'Search and Quick Find', body: 'Type here to filter the list. Press {k:quickFind} anywhere to find an item or run a command.' },
    list: { title: 'The list and the details', body: 'Pick an item to see its details. On the details page, click a row such as the username or the password to copy it.' },
    health: { title: 'Password health', body: '“Password health” in the sidebar finds passwords that are weak, reused or exposed in a breach, so you can change them.' },
    authenticator: { title: 'Authenticator', body: '“Authenticator” in the sidebar shows the 2FA codes of all your accounts. Click a code to copy it, add a new 2FA code, or import from Google Authenticator.' },
    account: { title: 'The account menu', body: 'Lock the vault, sync, switch between light and dark, change the language and open the settings.' },
    guide: { title: 'User guide', body: 'Every feature is explained step by step here. To see this tour again, open the User guide or the account menu.' },
  },
};
