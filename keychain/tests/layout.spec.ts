// Where things are on a page, at the sizes it is used at: phones, the popup the SDK opens
// (480 x 720) and a desktop window. The words and the flows are checked in the other files.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { beginConnect, beginExecute, type ConnectOptions, type KeyValueStore } from '../../sdk/src';
import {
  ACCOUNT,
  KEYCHAIN,
  STRK,
  installApp,
  installFakes,
  moreWaysToSignIn,
  newWorld,
  signingIn,
  unfold,
  type World,
} from './fakes';

const SITE = 'http://localhost:5195';
const GAME = '0x2f8ce9fcc5f6e165ab5dcccf865c4c08e7d752d6b930938195683eef9f43dfc';
const SIZES = {
  'a small phone': [320, 568],
  'a phone': [390, 664],
  'the popup': [480, 720],
  'a desktop window': [1280, 800],
} as const;

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

async function signedIn(context: BrowserContext, page: Page): Promise<World> {
  const world = newWorld();
  await installFakes(context, world);
  await installApp(context, SITE);
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible(signingIn);
  return world;
}

async function ask(page: Page, url: string) {
  await page.goto(`${SITE}/`);
  await page.evaluate((target) => location.assign(target), url);
  await expect(page.locator('.origin')).toHaveText(SITE);
}

const session = (options: Partial<ConnectOptions>) =>
  beginConnect(
    {
      keychainUrl: KEYCHAIN,
      redirectUri: `${SITE}/`,
      appName: 'Paid Game',
      validUntil: Math.floor(Date.now() / 1000) + 3600,
      maxCalls: 20,
      ...options,
    },
    memoryStore(),
  );
const transfer = () =>
  beginExecute(
    {
      keychainUrl: KEYCHAIN,
      redirectUri: `${SITE}/`,
      calls: [{ contractAddress: STRK, entrypoint: 'transfer', calldata: [GAME, '0x14d1120d7b160000', '0x0'] }],
    },
    memoryStore(),
  );

/** What is wrong with the page as drawn: it scrolls sideways, or a control is cut, small or covered. */
function flaws(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
    for (const node of document.querySelectorAll<HTMLElement>('#view button, #view a.back, #view summary')) {
      if (node.closest('details:not([open])') && node.tagName !== 'SUMMARY') continue;
      node.scrollIntoView({ block: 'nearest' });
      const { left, right, top, width, height } = node.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      if (left < 0 || right > innerWidth) found.push(`cut: ${node.textContent}`);
      if (height < 44) found.push(`${height} px tall: ${node.textContent}`);
      if (!hit || !(node.contains(hit) || hit.contains(node))) found.push(`covered: ${node.textContent}`);
    }
    scrollTo(0, 0);
    return found;
  });
}

test.describe('signing in', () => {
  for (const [name, [width, height]] of Object.entries(SIZES)) {
    test(`on ${name}, every way in is in sight or one click away`, async ({ page, context }) => {
      await installFakes(context, newWorld());
      await page.setViewportSize({ width, height });
      await page.goto('/');
      for (const way of ['Continue with Google', 'Continue with Apple', 'Use a passkey'])
        await expect(page.getByRole('button', { name: way })).toBeInViewport({ ratio: 1 });
      expect(await flaws(page)).toEqual([]);
      await moreWaysToSignIn(page);
      expect(await flaws(page)).toEqual([]);
      await page.getByRole('button', { name: 'Recover with a guardian' }).click();
      await expect(page.getByLabel('Account address')).toBeInViewport({ ratio: 1 });
      expect(await flaws(page)).toEqual([]);
    });
  }

  test('while it runs, the step that runs is told apart, and cancelling is in sight', async ({ page, context }) => {
    await installFakes(context, newWorld());
    // The account is never created, so the sign-in stays on that step.
    await context.route(`${KEYCHAIN}/api/deploy/authenticated`, () => {});
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Finding your account' })).toHaveClass('over', signingIn);
    await expect(page.locator('[aria-current="step"]')).toContainText('Creating your account');
    await expect(page.locator('.actions').getByRole('button', { name: 'Cancel the sign-in' })).toBeInViewport({
      ratio: 1,
    });
    expect(await flaws(page)).toEqual([]);
  });

  test('a page that failed keeps its way out in sight', async ({ page, context }) => {
    await installFakes(context, newWorld());
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/callback#error=access_denied&state=x');
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Start again' })).toBeInViewport({ ratio: 1 });
    expect(await flaws(page)).toEqual([]);
  });
});

test.describe('a request', () => {
  for (const [name, [width, height]] of Object.entries(SIZES)) {
    test(`on ${name}, the decision is in sight without scrolling and stays there`, async ({ page, context }) => {
      await signedIn(context, page);
      await page.setViewportSize({ width, height });
      for (const url of [
        session({ preset: 'paid-game' }),
        session({ calls: [{ to: GAME, entrypoint: 'move' }] }),
        transfer(),
      ]) {
        await ask(page, url);
        for (const at of ['top', 'bottom']) {
          await page.evaluate((end) => scrollTo(0, end ? document.body.scrollHeight : 0), at === 'bottom');
          await expect(page.getByRole('button', { name: 'Approve' })).toBeInViewport({ ratio: 1 });
          await expect(page.getByRole('button', { name: 'Deny' })).toBeInViewport({ ratio: 1 });
        }
        expect(await flaws(page)).toEqual([]);
        await page.evaluate(() => {
          for (const node of document.querySelectorAll('details')) node.open = true;
        });
        expect(await flaws(page)).toEqual([]);
      }
    });
  }

  test('spending limits come before what may be called, and are never folded', async ({ page, context }) => {
    await signedIn(context, page);
    await ask(page, session({ preset: 'paid-game' }));
    await expect(page.locator('#view h2')).toHaveText([
      'Connection request',
      'Spending limits',
      'What it may call',
      'Limits',
    ]);
    await expect(page.getByText('1.5 STRK every hour')).toBeVisible();
  });

  test('without a review, the contract and the function are in sight', async ({ page, context }) => {
    await signedIn(context, page);
    await ask(page, session({ calls: [{ to: GAME, entrypoint: 'move' }] }));
    await expect(page.locator('.scope')).toHaveCount(0);
    await expect(page.getByRole('row', { name: '0x2f8ce9fc…f43dfc move' })).toBeVisible();
  });

  test('a transaction shows its contract, recipient and amount without opening anything', async ({ page, context }) => {
    await signedIn(context, page);
    await ask(page, transfer());
    for (const row of [`Contract ${STRK}`, `To ${GAME}`, /^Amount 1\.5 STRK/])
      await expect(page.getByRole('row', { name: row })).toBeVisible();
  });

  test('an error comes over the buttons, which stay in sight', async ({ page, context }) => {
    const world = await signedIn(context, page);
    await page.setViewportSize({ width: 390, height: 664 });
    world.sponsorError = 'SPONSOR_CALL_NOT_ALLOWED';
    await ask(page, session({ preset: 'paid-game' }));
    await page.getByRole('button', { name: 'Approve' }).click();
    const bar = page.locator('.actions');
    await expect(bar.getByRole('alert')).toBeInViewport({ ratio: 1 });
    await expect(bar.getByRole('button', { name: 'Approve' })).toBeInViewport({ ratio: 1 });
    expect((await bar.getByRole('alert').boundingBox())!.y).toBeLessThan(
      (await bar.getByRole('button', { name: 'Approve' }).boundingBox())!.y,
    );
  });

  test('the keyboard reaches every control, never under the buttons', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit moves the keyboard to form fields only, by default');
    await signedIn(context, page);
    await page.setViewportSize({ width: 390, height: 664 });
    await ask(page, session({ preset: 'paid-game' }));
    await unfold(page, 'Pay an entry fee');
    const reached: string[] = [];
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => {
        const node = document.activeElement as HTMLElement;
        const { left, top, width, height } = node.getBoundingClientRect();
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        return { words: node.textContent ?? '', seen: !!hit && (node.contains(hit) || hit.contains(node)) };
      });
      expect(at.seen, at.words).toBe(true);
      reached.push(at.words);
    }
    expect(reached).toEqual(expect.arrayContaining(['Details', 'Deny', 'Approve']));
  });
});

test.describe('the account page', () => {
  /** Signed in, on the account page. */
  async function account(page: Page, context: BrowserContext) {
    const world = newWorld();
    await installFakes(context, world);
    await page.goto('/');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible(signingIn);
    return world;
  }

  test('what needs the user is in sight, and every section opens without breaking the page', async ({
    page,
    context,
  }) => {
    await account(page, context);
    for (const [width, height] of Object.values(SIZES)) {
      await page.setViewportSize({ width, height });
      await expect(page.getByText(ACCOUNT)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Protect this account', exact: true })).toBeVisible();
      expect(await flaws(page)).toEqual([]);
    }
    for (const name of [
      'Sessions',
      'NFTs',
      'Owners',
      'Protect this account with a passkey',
      'Wallets',
      'Guardians',
      'Sign out',
    ])
      await unfold(page, name);
    for (const [width, height] of Object.values(SIZES)) {
      await page.setViewportSize({ width, height });
      expect(await flaws(page)).toEqual([]);
    }
  });

  test('two columns where they fit, one on a phone', async ({ page, context }) => {
    await account(page, context);
    const beside = () =>
      page.evaluate(
        () =>
          document.querySelector('.sections')!.getBoundingClientRect().left >
          document.querySelector('.first')!.getBoundingClientRect().right,
      );
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await beside()).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await beside()).toBe(false);
  });

  test('a section stays open when an action draws the page again', async ({ page, context }) => {
    await account(page, context);
    await unfold(page, 'Owners');
    await unfold(page, 'Sessions');
    await page.getByRole('button', { name: 'Revoke all sessions' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /^Yes/ }).click();
    await expect(page.locator('.done')).toContainText('revoked');
    await expect(page.getByText('No site has a session on your account.')).toBeVisible();
    await expect(page.getByText('this device', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  });

  test('a warning is never behind a click, and a link of the checklist opens the section it leads to', async ({
    page,
    context,
  }) => {
    await account(page, context);
    await expect(page.getByText('Keep this file outside the browser.', { exact: false })).toBeVisible();
    expect(await page.locator('details:not([open]) .warn:not([hidden])').count()).toBe(0);
    await page.getByRole('link', { name: 'Add a guardian' }).click();
    await expect(page.getByText('Your account has no guardians.')).toBeVisible();
    await page.getByRole('link', { name: 'Add a passkey' }).click();
    await expect(page.locator('#add-passkey')).toBeInViewport();
  });
});
