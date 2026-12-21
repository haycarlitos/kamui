// The keychain's language: the app's `lang`, then the browser's languages, then English; the page
// says it in `lang` and `dir`, and machine values stay left to right inside a right-to-left page.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { beginConnect, type ConnectOptions, type KeyValueStore } from '../../sdk/src';
import { KEYCHAIN, installApp, installFakes, newWorld } from './fakes';

const APP = 'http://localhost:5199';
const GAME = '0x2f8ce9fcc5f6e165ab5dcccf865c4c08e7d752d6b930938195683eef9f43dfc';

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

async function setup(context: BrowserContext) {
  const world = newWorld();
  await installFakes(context, world);
  await installApp(context, APP);
  return world;
}

/** An app sends the user to the keychain with a connect request, in `lang` when given. */
async function connectFrom(page: Page, options: Partial<ConnectOptions> = {}) {
  const url = beginConnect(
    {
      keychainUrl: KEYCHAIN,
      redirectUri: `${APP}/`,
      appName: 'Example Game',
      validUntil: Math.floor(Date.now() / 1000) + 3600,
      maxCalls: 20,
      calls: [{ to: GAME, entrypoint: 'move' }],
      ...options,
    },
    memoryStore(),
  );
  await page.goto(`${APP}/`);
  await page.evaluate((target) => location.assign(target), url);
  await page.waitForURL(`${KEYCHAIN}/connect`);
}

test.describe('an English browser', () => {
  test.use({ locale: 'en-US' });

  test('a language the keychain does not have falls back to English', async ({ page, context }) => {
    await setup(context);
    await connectFrom(page, { lang: 'xx' });
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText(`${APP} wants to connect. Sign in first.`)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });

  test('a right-to-left language lays the page out right to left, and the origin stays left to right', async ({
    page,
    context,
  }) => {
    await setup(context);
    await connectFrom(page, { lang: 'ar' });
    // There is no Arabic table yet: the words are English, the layout is the app's.
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const origin = page.locator('p.origin bdi[dir="ltr"]');
    await expect(origin).toHaveText(APP);
    await expect(page.locator('p.origin')).toHaveText(`${APP} wants to connect. Sign in first.`);
    expect(await origin.evaluate((node) => getComputedStyle(node).direction)).toBe('ltr');
    expect(await page.locator('main').evaluate((node) => getComputedStyle(node).direction)).toBe('rtl');
  });
});
