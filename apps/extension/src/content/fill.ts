/** Sets a field's value the way frameworks (React, Vue, Angular) notice. */
export function setFieldValue(input: HTMLInputElement, value: string) {
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase().trim();

/** Picks the option whose value or text matches (accent- and case-insensitive). */
export function setSelectValue(select: HTMLSelectElement, value: string): boolean {
  const want = fold(value);
  if (!want) return false;
  const opts = [...select.options];
  const hit = opts.find((o) => fold(o.value) === want || fold(o.text) === want) ?? opts.find((o) => fold(o.text).includes(want) || (want.length > 2 && want.includes(fold(o.text)) && fold(o.text).length > 2));
  if (!hit) return false;
  select.value = hit.value;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}
