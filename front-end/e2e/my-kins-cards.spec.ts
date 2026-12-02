import { test, expect, type Page } from '@playwright/test';

const kins = Array.from({ length: 5 }, (_, index) => ({
  _id: `kin-${index}`,
  firstName: index === 4 ? 'Alexandertheverylongunbrokennamenotobeclipped' : 'Sender',
  lastName: String(index + 1),
  photo: index === 2 ? 'https://fe065.test/photo.svg' : undefined,
  homeCountry: 'France',
  currentProvince: index === 4 ? 'A very long province name with multiple words' : 'Ontario',
  currentCountry: 'Canada',
  languages: index === 4
    ? ['English', 'French', 'Spanish', 'Portuguese', 'Italian', 'German', 'Arabic', 'Japanese']
    : ['English'],
  interests: [],
  lookingFor: [],
}));

test.beforeEach(async ({ page }) => {
  // Exercise the real app without creating accounts or changing the database.
  await page.addInitScript(() => {
    localStorage.setItem('token', 'frontend-test-session');
    localStorage.setItem('user', JSON.stringify({ id: 'viewer', firstName: 'Viewer', lastName: 'Test', profileComplete: true }));
  });
  await page.route('**/socket.io/**', route => route.abort());
  await page.route('https://fe065.test/photo.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56"><rect width="56" height="56" fill="#dbe7e5"/><circle cx="28" cy="28" r="14" fill="#4f7a72"/></svg>',
  }));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/connections') return route.fulfill({ json: { success: true, connections: kins } });
    if (path === '/api/connections/requests') return route.fulfill({ json: { success: true, requests: [] } });
    if (path === '/api/chat/conversations') return route.fulfill({ json: { success: true, conversations: [], unreadConversationCount: 0 } });
    if (path.startsWith('/api/profile/')) {
      const member = kins.find(kin => path.endsWith(kin._id));
      return route.fulfill({ json: { success: true, user: { ...member, profileComplete: true } } });
    }
    return route.fulfill({ json: { success: true } });
  });
});

test('a downward menu receives clicks above the next card actions', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/connections');
  await page.getByRole('button', { name: 'More actions for Sender 1' }).click();
  for (const name of ['Remove Kin', 'Report', 'Block']) {
    const item = page.getByRole('menuitem', { name, exact: true });
    await expect(item).toBeVisible();
    expect(await item.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
  }
  await page.getByRole('menuitem', { name: 'Report', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Report Sender 1' })).toBeVisible();
  await expect(page).toHaveURL(/\/connections$/);
});

test('a stable test photo finishes loading', async ({ page }) => {
  await page.goto('/connections');
  const photo = page.locator('img[src="https://fe065.test/photo.svg"]');
  await expect(photo).toBeVisible();
  await expect.poll(() =>
    photo.evaluate(image => (image as HTMLImageElement).naturalWidth),
  ).toBe(56);
});

for (const theme of ['light', 'dark'] as const) {
  for (const width of [320, 375, 390, 412, 768, 1280]) {
    test(`card controls and wrapping at ${width}px in ${theme} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(
        value => localStorage.setItem('kinmeet-theme', value),
        theme,
      );
      await page.goto('/connections');
      const message = page.getByRole('button', { name: 'Message Sender 1' });
      const menu = page.getByRole('button', { name: 'More actions for Sender 1' });
      await expect(message).toBeVisible();
      const messageBox = await message.boundingBox();
      const menuBox = await menu.boundingBox();
      if (!messageBox || !menuBox) throw new Error('Missing card controls');
      expect(menuBox.x - messageBox.x - messageBox.width).toBeGreaterThanOrEqual(6);
      expect(Math.abs(
        messageBox.y + messageBox.height / 2 - (menuBox.y + menuBox.height / 2),
      )).toBeLessThanOrEqual(2);
      const messageLabel = message.getByText('Message', { exact: true });
      if (width < 640) {
        await expect(messageLabel).toBeHidden();
        expect(messageBox.width).toBeGreaterThanOrEqual(40);
        expect(messageBox.width).toBeLessThanOrEqual(44);
      } else {
        await expect(messageLabel).toBeVisible();
        expect(messageBox.width).toBeGreaterThanOrEqual(104);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const longCard = page.locator('article').last();
      expect(await longCard.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await expect(longCard.locator('li')).toHaveCount(8);
      await page.mouse.click((messageBox.x + messageBox.width + menuBox.x) / 2, messageBox.y + messageBox.height / 2);
      await expect(page).toHaveURL(/\/profile\/kin-0$/);
    });
  }
}

const describeFocus = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    return {
      name: element?.getAttribute('aria-label') ?? element?.textContent?.trim() ?? '',
      outline: element ? getComputedStyle(element).outlineStyle : 'none',
    };
  });

test('Tab moves from the My kins tab through each card link, Message and menu with visible focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/connections');
  await page.getByRole('tab', { name: 'My kins' }).focus();

  const order: string[] = [];
  for (let step = 0; step < 6; step += 1) {
    await page.keyboard.press('Tab');
    const focus = await describeFocus(page);
    order.push(focus.name);
    expect(focus.outline).not.toBe('none');
  }
  expect(order).toEqual([
    "View Sender 1's profile",
    'Message Sender 1',
    'More actions for Sender 1',
    "View Sender 2's profile",
    'Message Sender 2',
    'More actions for Sender 2',
  ]);
});

test('Enter activates the focused card link, Message and menu independently', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/connections');

  await page.getByRole('button', { name: 'More actions for Sender 1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page).toHaveURL(/\/connections$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);

  await page.getByRole('button', { name: 'Message Sender 1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/kin-0$/);

  await page.goBack();
  await page.getByRole('link', { name: "View Sender 1's profile" }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/profile\/kin-0$/);
});

test('clicking empty page space outside an open menu closes it without navigating', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/connections');
  await page.getByRole('button', { name: 'More actions for Sender 1' }).click();
  await expect(page.getByRole('menu')).toBeVisible();

  const target = { x: 40, y: 500 };
  expect(await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    return !!element && !element.closest('article, a, button, [role="menu"]');
  }, target)).toBe(true);
  await page.mouse.click(target.x, target.y);

  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page).toHaveURL(/\/connections$/);
});

test('menus remain reachable in a short viewport, including after scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 430 });
  await page.goto('/connections');
  const triggers = page.getByRole('button', { name: /More actions for/ });
  await expect(triggers).toHaveCount(5);
  for (const index of [0, 2, 4]) {
    await triggers.nth(index).scrollIntoViewIfNeeded();
    await triggers.nth(index).click();
    const menu = page.getByRole('menu');
    const box = await menu.boundingBox();
    if (!box) throw new Error('Missing menu');
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(430);
    for (const item of await menu.getByRole('menuitem').all()) {
      expect(await item.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      })).toBe(true);
    }
    await page.keyboard.press('Escape');
  }
});
