// The language and theme of the contact page (contact.html), chosen like the app does
// (src/langs.ts, src/boot/hint.ts): the saved choice, else the browser's, else Vietnamese.
(function () {
  var T = {
    vi: { title: 'Liên hệ', back: '← Về One Last Key', lead: 'Gửi câu hỏi, góp ý hoặc báo lỗi. Chúng tôi trả lời qua email.', warn: 'Đừng bao giờ gửi master password hay bất kỳ mật khẩu nào qua form này.' },
    en: { title: 'Contact', back: '← Back to One Last Key', lead: 'Send us a question, feedback or a bug report. We reply by email.', warn: 'Never send your master password, or any password, through this form.' },
    ja: { title: 'お問い合わせ', back: '← One Last Key に戻る', lead: 'ご質問、ご意見、不具合のご報告をお送りください。メールで返信します。', warn: 'このフォームでマスターパスワードやその他のパスワードを送信しないでください。' },
    ko: { title: '문의하기', back: '← One Last Key로 돌아가기', lead: '질문, 의견, 버그 신고를 보내 주세요. 이메일로 답변드립니다.', warn: '이 양식으로 마스터 비밀번호나 다른 비밀번호를 절대 보내지 마세요.' },
    es: { title: 'Contacto', back: '← Volver a One Last Key', lead: 'Envíanos una pregunta, una sugerencia o un informe de error. Te respondemos por correo.', warn: 'Nunca envíes tu contraseña maestra ni ninguna otra contraseña por este formulario.' },
    zh: { title: '联系我们', back: '← 返回 One Last Key', lead: '发送问题、建议或错误报告。我们会通过电子邮件回复。', warn: '切勿通过此表单发送主密码或任何其他密码。' },
  };
  function stored(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  var lang = stored('lang');
  if (!T[lang]) {
    lang = 'vi';
    var prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < prefs.length; i++) {
      var base = String(prefs[i]).toLowerCase().split(/[-_]/)[0];
      if (T[base]) { lang = base; break; }
    }
  }
  var theme = stored('theme');
  var dark = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var html = document.documentElement;
  html.lang = lang;
  html.classList.toggle('dark', dark);
  document.title = T[lang].title + ' — One Last Key';
  document.addEventListener('DOMContentLoaded', function () {
    var els = document.querySelectorAll('[data-t]');
    for (var j = 0; j < els.length; j++) els[j].textContent = T[lang][els[j].getAttribute('data-t')];
  });
})();
