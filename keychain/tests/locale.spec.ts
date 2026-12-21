// The keychain's language: the app's `lang`, then the browser's languages, then English; the page
// says it in `lang` and `dir`, and machine values stay left to right inside a right-to-left page.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { beginConnect, beginExecute, finishExecute, type ConnectOptions, type KeyValueStore } from '../../sdk/src';
import { ACCOUNT, KEYCHAIN, installApp, installFakes, newWorld, signingIn } from './fakes';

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

  test('the app asking for Spanish wins over the browser', async ({ page, context }) => {
    await setup(context);
    await connectFrom(page, { lang: 'es' });
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await expect(page.locator('p.origin')).toHaveText(`${APP} quiere conectarse. Primero inicia sesión.`);
    await expect(page.getByRole('button', { name: 'Continuar con Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });

  test('a language the keychain does not have falls back to English', async ({ page, context }) => {
    await setup(context);
    await connectFrom(page, { lang: 'xx' });
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText(`${APP} wants to connect. Sign in first.`)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });

  test('a refused transaction says why in the language the app asked for, and tells the site in English', async ({
    page,
    context,
  }) => {
    const world = await setup(context);
    await page.goto('/');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible(signingIn);

    const store = memoryStore();
    const calls = [{ contractAddress: ACCOUNT, entrypoint: 'add_owner', calldata: ['0x666', '0x2', '0x1', '0x2'] }];
    const url = beginExecute(
      { keychainUrl: KEYCHAIN, redirectUri: `${APP}/`, appName: 'Example Game', lang: 'es', calls },
      store,
    );
    await page.goto(`${APP}/`);
    await page.evaluate((target) => location.assign(target), url);
    await page.waitForURL(`${KEYCHAIN}/execute`);

    await expect(page.getByText('Kamui no aprobará esta solicitud.', { exact: false })).toBeVisible();
    const reason = page.locator('.error li');
    await expect(reason).toHaveText("'add_owner' actúa sobre tu propia cuenta");
    await expect(reason.locator('bdi[dir="ltr"]')).toHaveText('add_owner');
    await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
    await page.getByRole('link', { name: /^Volver a / }).click();
    await page.waitForURL(`${APP}/**`);
    // Apps switch on the reason, so it stays the SDK's English whatever the page's language.
    expect(() => finishExecute(new URL(page.url()).hash, store)).toThrow(
      "keychain: refused by the keychain: 'add_owner' targets your account itself",
    );
    expect(world.sponsorRequests).toHaveLength(0);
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

test.describe('a browser in Mexican Spanish', () => {
  test.use({ locale: 'es-MX' });

  test('the account page and the connect screen are in Spanish', async ({ page, context }) => {
    await setup(context);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar con Google' }).click();
    await expect(page.getByRole('heading', { name: 'Tu cuenta' })).toBeVisible(signingIn);
    await expect(page.getByRole('heading', { name: 'Protege esta cuenta', exact: true })).toBeVisible();

    await connectFrom(page);
    await expect(page.getByRole('heading', { name: 'Solicitud de conexión' })).toBeVisible();
    await expect(
      page.getByText('Se presenta como "Example Game". Confía en la dirección de arriba, no en el nombre.'),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Pide un permiso de sesión: permiso para actuar por tu cuenta sin preguntarte cada vez, dentro de estos límites.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Qué puede llamar' })).toBeVisible();
    await expect(page.getByText('hasta 20, todas pagadas por Kamui')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aprobar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rechazar' })).toBeVisible();
    // The address stays left to right, in its own element, inside the Spanish table.
    await expect(page.locator('code[dir="ltr"]').first()).toBeVisible();
    // Dates are Mexican Spanish ("dom 21 dic, 14:05"), counted words agree ("en 60 minutos").
    await expect(page.getByText(/\(en (\d+ minutos|1 hora)\)/)).toBeVisible();
  });
});
