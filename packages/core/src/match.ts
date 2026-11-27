import { registrableDomain } from './domain';
import { type LoginData, type VaultItem, isArchived, isLogin } from './items';

function parse(url: string): URL | null {
  const raw = url.trim();
  if (!raw) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
}

/** Whether a saved login belongs to the page. `insecure`: saved for https, page is http. */
export function matchLogin(login: LoginData, pageUrl: string): { matches: boolean; insecure: boolean } {
  const page = parse(pageUrl);
  if (!page || (page.protocol !== 'http:' && page.protocol !== 'https:')) return { matches: false, insecure: false };
  const pageDomain = registrableDomain(page.href);
  let matches = false;
  let insecure = false;
  for (const u of login.urls) {
    const saved = parse(u.url);
    if (!saved || (saved.protocol !== 'http:' && saved.protocol !== 'https:')) continue;
    const ok = u.match === 'host' ? saved.hostname === page.hostname : !!pageDomain && registrableDomain(saved.href) === pageDomain;
    if (!ok) continue;
    const thisInsecure = saved.protocol === 'https:' && page.protocol === 'http:';
    // A secure match wins over an insecure one.
    if (!matches || (insecure && !thisInsecure)) insecure = thisInsecure;
    matches = true;
  }
  return { matches, insecure };
}

/** Live, unarchived logins for the page, favorites first, then by name. */
export function matchingLogins(items: VaultItem[], pageUrl: string): { item: VaultItem & { data: LoginData }; insecure: boolean }[] {
  const out: { item: VaultItem & { data: LoginData }; insecure: boolean }[] = [];
  for (const item of items) {
    if (item.deletedAt || !isLogin(item.data) || isArchived(item.data)) continue;
    const m = matchLogin(item.data, pageUrl);
    if (m.matches) out.push({ item: item as VaultItem & { data: LoginData }, insecure: m.insecure });
  }
  return out.sort((a, b) => Number(b.item.data.favorite) - Number(a.item.data.favorite) || a.item.data.name.localeCompare(b.item.data.name, 'vi'));
}
