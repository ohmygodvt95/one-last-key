import { parse } from 'tldts';

/** Registrable domain (eTLD+1) of a URL or bare host; IPs and single-label hosts are returned as-is. */
export function registrableDomain(input: string): string | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  let host: string;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!host) return null;
  const p = parse(host, { allowPrivateDomains: true });
  if (p.isIp) return host.replace(/^\[|\]$/g, '');
  if (p.domain) return p.domain;
  return host.includes('.') ? null : host; // e.g. localhost
}
