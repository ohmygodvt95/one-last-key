import { rpc } from './shared/messages';

// Redirect target of the sign-in flow: hand the code to the service worker, then close.
document.body.textContent = 'Đang đăng nhập…';
rpc({ type: 'authCallback', url: location.href })
  .then(() => {
    document.body.textContent = 'Đã đăng nhập. Bạn có thể đóng tab này và mở lại extension.';
    setTimeout(() => window.close(), 600);
  })
  .catch((e: Error) => {
    document.body.textContent = `Đăng nhập thất bại: ${e.message}`;
  });
