import { render } from '@testing-library/react';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { QrCode, qrMatrix } from './QrCode';

/** Paints the matrix as RGBA pixels (with the 4-module quiet zone scanners need) and reads it back. */
function decode(matrix: boolean[][], scale = 4): string | null {
  const quiet = 4;
  const n = matrix.length + quiet * 2;
  const size = n * scale;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  matrix.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (!dark) return;
      for (let y = 0; y < scale; y++)
        for (let x = 0; x < scale; x++) {
          const i = (((r + quiet) * scale + y) * size + (c + quiet) * scale + x) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
    }),
  );
  return jsQR(px, size, size)?.data ?? null;
}

const URI = 'otpauth://totp/One%20Last%20Key:a@x.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=One%20Last%20Key&algorithm=SHA1&digits=6&period=30';

describe('QrCode', () => {
  it('encodes text a scanner reads back exactly', () => {
    expect(decode(qrMatrix(URI))).toBe(URI);
  });

  it('draws one square per dark module, labelled for screen readers', () => {
    const { container } = render(<QrCode value={URI} label="QR" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('QR');
    const dark = qrMatrix(URI).flat().filter(Boolean).length;
    expect(svg.querySelector('path')!.getAttribute('d')!.match(/M/g)).toHaveLength(dark);
  });
});
