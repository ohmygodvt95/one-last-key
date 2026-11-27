// The One Last Key mark: a key whose bow is a disc with a keyhole (an "O" on top of a "1").
// One colour, drawn on a 32×32 grid. No imports, so the content script can bundle it without React.

export const BRAND_INK = '#131821';
export const BRAND_GOLD = '#d6ad4d';

/** Bow: a disc with a keyhole cut out (fill-rule evenodd). */
export const MARK_BOW = 'M16 2a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17zM13.7 14.9L14.6 10.8A2.6 2.6 0 1 1 17.4 10.8L18.3 14.9z';
/** Shaft with two bits. */
export const MARK_SHAFT = 'M13.6 17h4.8v4h4.4v3h-4.4v1.6h3v3h-3V29a1.2 1.2 0 0 1-1.2 1.2h-2.4a1.2 1.2 0 0 1-1.2-1.2z';

/** The bare mark in one colour. */
export function markSvg(color = 'currentColor', attrs = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" ${attrs}><g fill="${color}"><path fill-rule="evenodd" d="${MARK_BOW}"/><path d="${MARK_SHAFT}"/></g></svg>`;
}

/** The mark's colour on the toolbar icon while the vault is locked: the key without its brass. */
export const BRAND_LOCKED = '#8d97a7';

/** The app icon: the gold mark on a rounded ink tile. `scale` is the mark's share of the tile. */
export function tileSvg(attrs = '', scale = 0.74, mark = BRAND_GOLD): string {
  const offset = (16 * (1 - scale)).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" ${attrs}><rect width="32" height="32" rx="7" fill="${BRAND_INK}"/><g fill="${mark}" transform="translate(${offset} ${offset}) scale(${scale})"><path fill-rule="evenodd" d="${MARK_BOW}"/><path d="${MARK_SHAFT}"/></g></svg>`;
}
