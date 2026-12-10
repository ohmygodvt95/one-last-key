/**
 * Google Tag Manager, when the server names a container (GTM_ID; see docs/operations.md). The
 * operator chose to run it on every page, the vault included: whatever the container's tags load
 * runs next to the decrypted vault, and the CSP (deploy/Caddyfile, GTM_CSP) lets in Google's
 * tag and analytics hosts only.
 */
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };

export function loadGtm(id: string | null | undefined, doc: Document = document, win: W = window): void {
  if (!id || !/^GTM-[A-Z0-9]{4,12}$/.test(id) || doc.querySelector('script[data-gtm]')) return;
  const dl = (win.dataLayer = win.dataLayer || []);
  win.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params -- gtag expects the arguments object itself
    dl.push(arguments);
  };
  dl.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  win.gtag('js', new Date());
  const s = doc.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${id}`;
  s.dataset.gtm = '';
  doc.head.append(s);
}
