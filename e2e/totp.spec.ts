import { createHmac } from 'node:crypto';
import { addLogin, expect, setUpExtension, test, unlockPopup } from './extension';
import { resetDb, SITE_A } from './helpers';

const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // base32("12345678901234567890")
/** Independent RFC 6238 implementation for checking the app's codes. */
function expectedCodes(): string[] {
  const key = Buffer.from('12345678901234567890');
  const step = Math.floor(Date.now() / 30_000);
  return [step, step + 1].map((counter) => {
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(counter));
    const mac = createHmac('sha1', key).update(msg).digest();
    const off = mac[mac.length - 1]! & 15;
    return String((mac.readUInt32BE(off) & 0x7fffffff) % 1_000_000).padStart(6, '0');
  });
}

test.beforeEach(() => resetDb());

test('2FA: the web vault shows the code and the extension fills it into an OTP field', async ({ context }) => {
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Bank', SITE_A, 'me', 'pw');
      await web.getByRole('button', { name: 'Sửa' }).click();
      await web.getByLabel('Khóa 2FA (TOTP)').fill('not a secret');
      await web.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(web.getByText('Khóa 2FA không hợp lệ.')).toBeVisible();
      await web.getByLabel('Khóa 2FA (TOTP)').fill(SECRET.toLowerCase());
      await web.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(web.getByTestId('totp-code')).toBeVisible();
      const shown = (await web.getByTestId('totp-code').textContent())!.replace(/\s/g, '');
      expect(expectedCodes()).toContain(shown);
    },
  });
  await unlockPopup(popup);
  const page = await context.newPage();
  await page.goto(`${SITE_A}/otp.html`);
  await page.locator('[data-mp-icon]').first().click();
  await page.frameLocator('iframe[data-mp-menu]').getByRole('button', { name: /Bank/ }).click();
  await expect(page.locator('#code')).toHaveValue(/^\d{6}$/);
  expect(expectedCodes()).toContain(await page.locator('#code').inputValue());
});
