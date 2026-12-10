// The words of the landing page, in both languages. Every claim here is something the product does
// today (see README.md and the code): keep it that way when editing. In particular:
//  - filling in happens in the browser extension for desktop Chromium browsers, nowhere else;
//  - there is no sharing between people, and no mobile app;
//  - an account holds a limited number of items (MAX_ITEMS_PER_USER, 5000 by default), so "thousands", never "unlimited";
//  - the importers are the ones in packages/core/src/importers.ts.
// The two slogans (`title`, `ctaTitle`) are also used inside the app (i18n.ts: sloganKey, sloganRemember).

export const landingVi = {
  nav: { features: 'Tính năng', how: 'Cách hoạt động', extension: 'Extension', security: 'Bảo mật', free: 'Miễn phí' },
  navLabel: 'Các phần của trang',
  noScript: 'Trang này đọc được khi tắt JavaScript, nhưng để đăng nhập và mở kho bạn cần bật JavaScript: mật khẩu được giải mã ngay trong trình duyệt của bạn.',
  metaTitle: 'Chiếc chìa khóa cuối cùng bạn cần',
  eyebrow: 'Trình quản lý mật khẩu miễn phí',
  title: 'Chiếc chìa khóa cuối cùng bạn cần.',
  lead: 'One Last Key nhớ mọi mật khẩu, điền giúp bạn và khóa chúng lại để chỉ mình bạn mở được. Bạn nhớ một chìa khóa. Phần còn lại để chúng tôi lo.',
  cta: 'Nhận chìa khóa của bạn',
  seeHow: 'Xem cách hoạt động',
  free: 'Miễn phí. Không cần thẻ thanh toán.',
  shots: {
    vault: 'Kho One Last Key: danh sách tài khoản, thẻ và ghi chú bên trái; bên phải là một tài khoản đang mở với mật khẩu được che và mã 2FA.',
    autofill: 'Trang đăng nhập của một cửa hàng: menu One Last Key mở ngay dưới ô email, gợi ý hai tài khoản đã lưu cho trang này.',
    health: 'Màn hình Kiểm tra mật khẩu: điểm an toàn 64 trên 100, một mật khẩu đã bị lộ, hai mật khẩu yếu và một mật khẩu dùng lại.',
    generator: 'Trình tạo mật khẩu: một mật khẩu ngẫu nhiên 20 ký tự, được đánh giá rất mạnh.',
    popup: 'Cửa sổ extension One Last Key: ô tìm kiếm và danh sách tài khoản trong kho.',
    authenticator: 'Màn hình Authenticator: mã 2FA đang chạy của sáu tài khoản, mỗi mã kèm thời gian còn lại; bấm vào mã để sao chép.',
    codes: 'Tab Authenticator trong cửa sổ extension: danh sách mã 2FA và nút Thêm mã 2FA.',
  },
  benefits: [
    { title: 'Chỉ bạn giữ chìa khóa', body: 'Kho của bạn được mã hóa ngay trên thiết bị trước khi gửi đi. Chúng tôi không đọc được, và cũng không ai khác đọc được.', note: '' },
    { title: 'Đăng nhập không cần gõ', body: 'One Last Key điền sẵn tài khoản của bạn trên mọi trang web, ngay trong trình duyệt.', note: 'Tự điền có trong extension cho Chrome, Edge, Brave trên máy tính.' },
    { title: 'Mạnh ngay từ đầu', body: 'Mỗi tài khoản một mật khẩu riêng do One Last Key tạo. Mật khẩu nào yếu, dùng lại hay đã bị lộ, bạn được báo ngay.', note: '' },
    { title: 'Mã 2FA ở ngay cạnh mật khẩu', body: 'Mọi mã xác thực hai bước hiện trên một màn hình, bấm là chép. Khi một trang web hiện mã QR để bật 2FA, extension quét nó ngay trên trang và gắn vào đúng tài khoản. Mã từ Google Authenticator nhập vào chỉ một lần.', note: 'Khóa 2FA được mã hóa trong kho của bạn, như mật khẩu.' },
  ],
  onDevice: 'Trên thiết bị của bạn',
  onServer: 'Trên máy chủ của chúng tôi',
  cipherItem: 'Ngân hàng',
  howTitle: 'Cách hoạt động',
  how: [
    { title: 'Tạo một chìa khóa duy nhất', body: 'Chọn một master password. Đó là thứ duy nhất bạn cần nhớ.' },
    { title: 'Mang mật khẩu của bạn sang', body: 'Nhập từ Chrome, Firefox, Bitwarden, 1Password, KeePass hoặc LastPass, và mã 2FA từ Google Authenticator, chỉ với vài cú bấm.' },
    { title: 'Đăng nhập ở mọi trang', body: 'Cài extension, mở trang bạn cần, và One Last Key điền nốt phần còn lại.' },
  ],
  extTitle: 'Extension điền giúp bạn, ngay trong ô đăng nhập',
  extLead: 'Cho Chrome, Edge, Brave và các trình duyệt nhân Chromium trên máy tính. Biểu tượng chìa khóa hiện trong ô đăng nhập; bấm vào, hoặc dùng phím tắt, để chọn tài khoản.',
  extPoints: ['Điền tên đăng nhập, mật khẩu, mã 2FA, thẻ và hồ sơ', 'Đề nghị lưu khi bạn đăng ký hoặc đổi mật khẩu', 'Chỉ gợi ý tài khoản khớp tên miền của trang', 'Quét mã QR 2FA ngay trên trang, cả trang hoặc vùng bạn chọn'],
  getExtension: 'Tải extension',
  installTitle: 'Cách cài',
  installSteps: [
    'Tải file zip về và giải nén.',
    'Mở chrome://extensions, bật Developer mode, chọn Load unpacked rồi trỏ tới thư mục vừa giải nén.',
    'Bấm biểu tượng One Last Key, đăng nhập và mở khóa.',
  ],
  securityTitle: 'Được xây để chúng tôi không bao giờ thấy bí mật của bạn.',
  securityLead: 'Mọi thứ trong kho được mã hóa bằng chìa khóa của bạn trước khi tới máy chủ của chúng tôi. Chìa khóa không bao giờ rời thiết bị của bạn, nên nếu máy chủ bị xâm nhập, kẻ tấn công chỉ lấy được dữ liệu đã mã hóa, không phải mật khẩu của bạn.',
  facts: ['Mã hóa AES-256-GCM ngay trên thiết bị', 'Khóa tạo từ master password bằng Argon2id', 'Máy chủ chỉ giữ bản mã'],
  warningTitle: 'Điều cần biết trước khi bắt đầu',
  warning: 'Nếu quên master password, không ai lấy lại được dữ liệu giúp bạn, kể cả chúng tôi. Khi tạo kho, bạn nhận một khóa khôi phục: hãy cất nó ở nơi an toàn. Bật thêm authenticator để khôi phục thì một extension còn đang mở khóa cũng đặt được master password mới.',
  freeTitle: 'Miễn phí, đủ mọi tính năng.',
  freeLead: 'Không có gói trả phí, không dùng thử có thời hạn, không cần thẻ. Đăng nhập là dùng.',
  freePoints: [
    { title: 'Không cần thẻ', body: 'Chúng tôi không hỏi thông tin thanh toán, và không có bản dùng thử nào hết hạn.' },
    { title: 'Đăng nhập bằng Google', body: 'Dùng tài khoản Google bạn đã có, không phải tạo thêm tài khoản mới.' },
    { title: 'Đủ chỗ cho mọi thứ', body: 'Lưu hàng nghìn mật khẩu, thẻ và ghi chú, với đầy đủ mọi tính năng.' },
  ],
  // Shown in place of the Google point on a server that has no Google sign-in.
  freeNoGoogle: { title: 'Đăng nhập là dùng', body: 'Đăng nhập, đặt master password, và kho của bạn đã sẵn sàng.' },
  faqTitle: 'Câu hỏi thường gặp',
  faq: [
    {
      q: 'Nếu tôi quên chìa khóa của mình thì sao?',
      a: 'Chúng tôi không đặt lại giúp bạn được, vì chúng tôi chưa bao giờ có nó. Khi tạo kho, bạn nhận một khóa khôi phục: hãy cất ở nơi an toàn để đặt master password mới khi cần. Nếu đã bật authenticator để khôi phục, một extension còn đang mở khóa trên máy bạn cũng đặt được master password mới bằng mã từ app authenticator. Mất cả master password lẫn khóa khôi phục, và không còn thiết bị nào đang mở khóa, thì dữ liệu không thể lấy lại.',
    },
    {
      q: 'Tôi chuyển từ trình quản lý mật khẩu khác sang được không?',
      a: 'Được. Xuất mật khẩu từ công cụ bạn đang dùng rồi nhập vào One Last Key. Hỗ trợ file của Chrome, Firefox, Bitwarden, 1Password, KeePass và LastPass, cùng ảnh mã QR chuyển tài khoản của Google Authenticator; bạn được xem trước rồi mới nhập.',
    },
    {
      q: 'Có dùng được trên mọi thiết bị của tôi không?',
      a: 'Kho mở được trong trình duyệt trên điện thoại, máy tính bảng và máy tính, và luôn được đồng bộ. Tự điền hiện có trong extension cho Chrome, Edge, Brave trên máy tính; chưa có ứng dụng di động.',
    },
    {
      q: 'Chỉ lưu được mật khẩu thôi sao?',
      a: 'Không. Bạn còn lưu được ghi chú bảo mật, thẻ thanh toán, hồ sơ cá nhân để điền biểu mẫu và mã xác thực hai bước (2FA).',
    },
  ],
  ctaTitle: 'Nhớ một. Quên phần còn lại.',
  terms: 'Điều khoản & quyền riêng tư',
  contact: 'Liên hệ',
};

export const landingEn: typeof landingVi = {
  nav: { features: 'Features', how: 'How it works', extension: 'Extension', security: 'Security', free: 'Free' },
  navLabel: 'Sections of this page',
  noScript: 'You can read this page without JavaScript, but signing in and opening a vault need it: passwords are decrypted in your own browser.',
  metaTitle: 'The last key you’ll ever need',
  eyebrow: 'A free password manager',
  title: 'The last key you’ll ever need.',
  lead: 'One Last Key remembers every password, fills it in for you, and keeps it locked so only you can open it. You remember one key. We handle the rest.',
  cta: 'Get your last key',
  seeHow: 'See how it works',
  free: 'Free. No card needed.',
  shots: {
    vault: 'The One Last Key vault: logins, cards and notes listed on the left; on the right, an open login with its password hidden and its 2FA code.',
    autofill: 'A shop’s sign-in page: the One Last Key menu is open under the email field, offering the two logins saved for this site.',
    health: 'The password check: a safety score of 64 out of 100, one leaked password, two weak ones and one reused.',
    generator: 'The password generator: a random 20-character password, rated very strong.',
    popup: 'The One Last Key extension popup: a search box and the logins in the vault.',
    authenticator: 'The Authenticator screen: the live 2FA codes of six accounts, each with the seconds it has left; a click copies a code.',
    codes: 'The Authenticator tab of the extension popup: the list of 2FA codes and the Add 2FA code button.',
  },
  benefits: [
    { title: 'Only you hold the key', body: 'Your vault is encrypted on your device before it leaves. We can’t read it, and neither can anyone else.', note: '' },
    { title: 'Sign in without typing', body: 'One Last Key fills in your logins on every site, right in your browser.', note: 'Filling in comes with the extension for Chrome, Edge and Brave on a computer.' },
    { title: 'Strong by default', body: 'It creates a unique password for each account, and warns you when one is weak, reused or leaked.', note: '' },
    { title: '2FA codes right next to your passwords', body: 'Every two-step verification code on one screen, a click to copy. When a site shows a QR code to turn on 2FA, the extension scans it right on the page and attaches it to the right login. Codes from Google Authenticator come over in one import.', note: '2FA keys are encrypted in your vault, like your passwords.' },
  ],
  onDevice: 'On your device',
  onServer: 'On our servers',
  cipherItem: 'Bank',
  howTitle: 'How it works',
  how: [
    { title: 'Create your one key', body: 'Choose a single master password. It’s the only one you’ll need to remember.' },
    { title: 'Bring your passwords in', body: 'Import from Chrome, Firefox, Bitwarden, 1Password, KeePass or LastPass, and 2FA codes from Google Authenticator, in a few clicks.' },
    { title: 'Sign in on any site', body: 'Add the extension, open the site you need, and One Last Key fills in the rest.' },
  ],
  extTitle: 'The extension fills it in, right inside the field',
  extLead: 'For Chrome, Edge, Brave and other Chromium browsers on a computer. A key icon appears in sign-in fields; click it, or use the shortcut, to pick a login.',
  extPoints: ['Fills usernames, passwords, 2FA codes, cards and profiles', 'Offers to save when you sign up or change a password', 'Only offers logins that match the site’s domain', 'Scans 2FA QR codes right on the page, all of it or an area you pick'],
  getExtension: 'Download the extension',
  installTitle: 'How to install',
  installSteps: [
    'Download the zip file and unpack it.',
    'Open chrome://extensions, turn on Developer mode, choose Load unpacked and point it at the unpacked folder.',
    'Click the One Last Key icon, sign in and unlock.',
  ],
  securityTitle: 'Built so we never see your secrets.',
  securityLead: 'Everything in your vault is encrypted with your key before it reaches our servers. Your key never leaves your devices, so a breach on our side would give an attacker encrypted data, not your passwords.',
  facts: ['AES-256-GCM encryption on your device', 'Key derived from your master password with Argon2id', 'Our servers keep ciphertext only'],
  warningTitle: 'Know this before you start',
  warning: 'If you forget your master password, nobody can recover your data for you, not even us. When you create your vault you get a recovery key: keep it somewhere safe. Turn on the recovery authenticator too, and an extension that is still unlocked can also set a new master password.',
  freeTitle: 'Free, with everything included.',
  freeLead: 'No paid plan, no trial that runs out, no card. Sign in and it’s yours.',
  freePoints: [
    { title: 'No card needed', body: 'We don’t ask for payment details, and there is no trial to run out.' },
    { title: 'Sign in with Google', body: 'Use the Google account you already have. No new account to create.' },
    { title: 'Room for everything', body: 'Store thousands of passwords, cards and notes, with every feature included.' },
  ],
  freeNoGoogle: { title: 'Sign in and go', body: 'Sign in, choose a master password, and your vault is ready.' },
  faqTitle: 'Common questions',
  faq: [
    {
      q: 'What if I forget my one key?',
      a: 'We can’t reset it for you, because we never have it. When you create your vault you get a recovery key: keep it somewhere safe, and you can use it to set a new master password. With the recovery authenticator on, an extension still unlocked on your computer can also set a new master password with a code from your authenticator app. Lose both the master password and the recovery key, with no device still unlocked, and your data cannot be recovered.',
    },
    {
      q: 'Can I move from another password manager?',
      a: 'Yes. Export your passwords from your current tool and import them into One Last Key. Files from Chrome, Firefox, Bitwarden, 1Password, KeePass and LastPass are supported, as are Google Authenticator transfer QR codes, and you see a preview before anything is imported.',
    },
    {
      q: 'Does it work on all my devices?',
      a: 'Your vault opens in the browser on your phone, tablet and computer, and stays in sync. Filling in is currently in the extension for Chrome, Edge and Brave on a computer; there is no mobile app yet.',
    },
    {
      q: 'Is it only for passwords?',
      a: 'No. You can also store secure notes, payment cards, personal profiles for filling forms, and two-factor (2FA) codes.',
    },
  ],
  ctaTitle: 'Remember one. Forget the rest.',
  terms: 'Terms & privacy',
  contact: 'Contact',
};
