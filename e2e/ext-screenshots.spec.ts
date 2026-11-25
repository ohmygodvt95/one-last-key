import { resetDb } from './helpers';
import { addLogin, expect, openPopup, setUpExtension, test, unlockPopup } from './extension';

// Visual review only: runs when SHOT_DIR is set.
test('extension screenshots for visual review', async ({ context }) => {
  const dir = process.env.SHOT_DIR;
  test.skip(!dir, 'set SHOT_DIR to capture screenshots');
  resetDb();
  const popup = await setUpExtension(context, {
    addItems: async (web) => {
      await addLogin(web, 'Site A', 'http://127.0.0.1:8090', 'alice', 'pw-A');
      await addLogin(web, 'Site A admin', 'http://127.0.0.1:8090', 'admin', 'pw-admin');
      await addLogin(web, 'GitHub', 'https://github.com', 'octo', 'gh');
    },
  });
  await unlockPopup(popup);
  const site = await context.newPage();
  await site.setViewportSize({ width: 900, height: 640 });
  await site.goto('http://127.0.0.1:8090/login.html');
  const p = await openPopup(context);
  await p.setViewportSize({ width: 360, height: 480 });
  await p.reload();
  await expect(p.getByTestId('popup-item').first()).toBeVisible();
  await p.screenshot({ path: `${dir}/popup.png` });

  await site.bringToFront();
  await site.locator('[data-mp-icon]').first().click();
  await expect(site.frameLocator('iframe[data-mp-menu]').getByText('Site A admin')).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/inpage-menu.png` });

  await site.keyboard.press('Escape');
  await site.locator('#user').fill('new-person');
  await site.locator('#pass').fill('new-pw');
  await site.locator('#submit').click();
  await expect(site.frameLocator('iframe[data-mp-savebar]').getByRole('button', { name: 'Lưu', exact: true })).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/save-bar.png` });

  await site.goto('http://127.0.0.1:8090/signup.html');
  await site.locator('[data-mp-icon]').nth(1).click();
  await site.frameLocator('iframe[data-mp-menu]').getByRole('button', { name: 'Tạo mật khẩu mạnh' }).click();
  await expect(site.frameLocator('iframe[data-mp-menu]').getByTestId('inpage-generated')).toBeVisible();
  await site.waitForTimeout(300);
  await site.screenshot({ path: `${dir}/inpage-generator.png` });
});
