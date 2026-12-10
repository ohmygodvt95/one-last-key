import { afterEach, describe, expect, it } from 'vitest';
import { boxBetween, pickArea } from './areaPick';

afterEach(() => document.querySelectorAll('my-password-area').forEach((e) => e.remove()));

describe('area pick', () => {
  it('makes a box from two corners in any direction', () => {
    expect(boxBetween({ x: 50, y: 80 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 20, width: 40, height: 60 });
  });

  it('is cancelled with Escape and leaves nothing behind', async () => {
    const picking = pickArea('Drag around the QR code');
    expect(document.querySelector('my-password-area')).toBeTruthy();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(await picking).toBeNull();
    expect(document.querySelector('my-password-area')).toBeNull();
  });
});
