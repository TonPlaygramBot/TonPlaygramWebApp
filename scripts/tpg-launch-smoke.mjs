// Local visual regression and interaction checks against a built WebView UI.
// All services (including authentication) are replaced before navigation.
import assert from 'node:assert/strict';
import { mkdir, stat, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { webappEntry } from '../shared/socialApp.js';

const dist = resolve(process.argv[2] || 'webapp/dist');
const output = process.argv[3] && resolve(process.argv[3]);
const publicDir = resolve('webapp/public');
const origin = 'http://localhost';
const accountId = 'fixture-account';
const checks = ['reviews', 'eligibility', 'contract', 'terms', 'settlement']
  .map(id => ({ id, status: 'pending' }));
const version = await readFile(resolve(dist, 'version.json'), 'utf8').catch(() => null);
const build = process.env.APP_BUILD || (version && JSON.parse(version).build) || 'local-check';
await stat(resolve(dist, 'index.html'));
await stat(resolve(dist, 'social-app/index.html'));
if (output) await mkdir(output, { recursive: true });

async function smoke(browser, width, height, social) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'en-US',
    serviceWorkers: 'block', timezoneId: 'UTC'
  });
  let claims = 0;
  let signedIn = social;
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => errors.push(error.message));
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = decodeURIComponent(url.pathname);
    if (url.origin !== origin) return route.abort();
    if (social && (pathname === '/api/social/requests' || pathname === '/api/social/friends')) {
      return route.fulfill(signedIn ? { json: [] } : { status: 401, json: { error: 'Unauthorized', status: 401 } });
    }
    if (pathname.startsWith('/api/')) {
      if (pathname.startsWith('/api/airdrop/welcome')) {
        const selected = req.headers()['x-tpc-account-id'];
        const signed = signedIn && selected === accountId && !!req.headers()['x-google-id-token'];
        if (req.method() === 'POST') {
          assert.equal(pathname, '/api/airdrop/welcome/claim');
          assert(signed);
          assert.deepEqual(req.postDataJSON(), { reward: 'signup', accountId });
          claims++;
        }
        return route.fulfill({ json: {
          status: signedIn ? 'open' : 'closed',
          startsAt: signedIn ? '2026-01-01T12:00:00Z' : null,
          endsAt: signedIn ? '2032-01-01T12:00:00Z' : null,
          signupTPG: 5000, referralTPG: 5000, accountId: signed ? accountId : null,
          signup: signed ? (claims ? 'claimed' : 'ready') : 'locked',
          referral: 'locked', referralCode: claims ? 'w_' + 'b'.repeat(24) : null
        } });
      }
      if (pathname === '/api/presale/status') {
        return route.fulfill({ json: { version: 1, status: 'closed', purchasesEnabled: false, checks } });
      }
      if (pathname === '/api/account/send') errors.push('Unexpected transfer request');
      return route.fulfill({ json: {
        accountId, message: 'ok', transactions: [], items: [], users: [], build, balance: claims ? 5000 : 0
      } });
    }
    if (pathname === '/version.json') return route.fulfill({ json: { build } });
    const file = req.resourceType() === 'document' ? webappEntry(pathname) : pathname.slice(1);
    for (const base of [dist, publicDir]) {
      const path = resolve(base, file);
      if (path.startsWith(base + sep) && (await stat(path).catch(() => null))?.isFile()) {
        return route.fulfill({ path });
      }
    }
    return route.fulfill({ status: 404, body: '' });
  });
  async function check(name, selector) {
    await page.locator(selector).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => {
      const regions = document.querySelectorAll(
        '.hub-jump-links,.tpg-favourites,#tpg-presale,.launch-list,.launch-list li,.social-app-header,.social-bottom-nav,.hub-sidebar'
      );
      // Wallet cards intentionally extend across the 16px page gutters.
      // Test their visible edges and controls against the actual viewport.
      const escaped = Array.from(document.querySelectorAll('#account .wide-card, #account a, #account button'))
        .filter(el => {
          const rect = el.getBoundingClientRect();
          return rect.left < -1 || rect.right > document.documentElement.clientWidth + 1;
        });
      return [document.documentElement, ...regions]
        .filter(el => el.scrollWidth > el.clientWidth + 1)
        .concat(escaped).map(el => el.className || el.tagName);
    });
    if (output) await page.screenshot({ path: resolve(output, name + '-' + width + '.png'), animations: 'disabled' });
    assert.deepEqual(overflow, [], name + ' viewport overflow');
    assert.deepEqual(errors, []);
    console.log(width + '×' + height, name, 'ok');
  }

  try {
    if (social) {
      // Blocked service workers can resolve register() without a registration.
      // Reconnecting should still leave the app usable and the chat private.
      const setOnline = online => page.evaluate(value => {
        Object.defineProperty(navigator, 'onLine', { configurable: true, value });
        window.dispatchEvent(new Event(value ? 'online' : 'offline'));
      }, online);
      await page.goto(origin + '/social-app/', { waitUntil: 'domcontentloaded' });
      await check('social', '.hub-empty');
      await setOnline(false);
      await check('offline', '.social-offline');
      await setOnline(true);
      await page.locator('.social-offline').waitFor({ state: 'detached' });
      await page.locator('a[href="/social-app/me"]').click();
      await check('profile', '.social-account h1');
      await page.getByLabel('Install TonPlayGram Social').click();
      await check('social-install', 'h1 em');
      signedIn = false;
      await page.goto(origin + '/social-app/hub', { waitUntil: 'domcontentloaded' });
      await check('sign-in', '.hub-auth');
      return;
    }
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await check('home', 'text=Server confirmed');
    await page.locator('[href="/presale"]').first().click();
    await check('presale', 'article.home-page .launch-list li small:text("Pending")');
    assert.equal(await page.locator('article.home-page .launch-list li small:text("Pending")').count(), checks.length);
    assert.equal(await page.locator('#tpg-presale button, #tpg-presale input').count(), 0);
    await page.getByRole('link', { name: 'Back to Home', exact: true }).click();
    await page.locator('a[href="/earn#airdrop"]').first().click();
    await check('earn', '#airdrop li');
    await page.getByRole('navigation', { name: 'Main navigation' }).getByLabel('Home').click();
    await page.getByRole('navigation', { name: 'Main navigation' }).getByLabel('Games').click();
    await page.locator('.games-page a[href="/#app-download"]').click();
    await page.waitForURL('**/#app-download');
    await check('download', '#app-download-title');
    signedIn = true;
    await page.evaluate(id => {
      localStorage.setItem('googleProfile', JSON.stringify({ id: 'fixture' }));
      localStorage.setItem('googleId', 'fixture');
      localStorage.setItem('accountId', id);
      const payload = { sub: 'fixture', exp: Math.floor(Date.now() / 1000) + 1800 };
      sessionStorage.setItem('socialGoogleCredential', 'test.' + btoa(JSON.stringify(payload)) + '.test');
    }, accountId);
    await page.goto(origin + '/airdrop', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Claim sign-up reward' }).click();
    await check('test-receipt', '#airdrop [role="status"]');
    assert.equal(claims, 1);
    await page.getByRole('link', { name: 'View wallet' }).click();
    await page.locator('[role="status"]').filter({ hasText: /5,000/ }).first().waitFor();
    await page.getByRole('navigation', { name: 'Main navigation' }).getByLabel('Home').click();
    await page.getByRole('link', { name: 'Send', exact: true }).click();
    await page.locator('[aria-label="Receiver Account Number"]').fill('friend');
    await page.locator('[aria-label="Amount"]').fill('100');
    await check('test-fees', 'text=You pay 102 TPG');
    await page.goBack();
    await page.getByRole('link', { name: 'Receive', exact: true }).click();
    await check('test-receive', '[aria-label="Receive TPG"] code');
  } catch (error) {
    if (output) await page.screenshot({ path: resolve(output, 'check-' + width + '.png') }).catch(() => {});
    console.error(page.url(), errors);
    throw error;
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [width, height] of [[360,800], [390,844], [430,932]]) {
    await smoke(browser, width, height, false);
    await smoke(browser, width, height, true);
  }
} finally {
  await browser.close();
}
