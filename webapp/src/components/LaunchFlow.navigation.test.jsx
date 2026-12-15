import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePresaleStatus from './HomePresaleStatus.jsx';
import WelcomeAirdropPreview from './WelcomeAirdropPreview.jsx';
import LaunchIntent from './LaunchIntent.jsx';
import { SALE_CHECKS } from '../utils/launchApi.js';
import { createAccount, sendAccountTpc } from '../utils/api.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const offer = {
  startsAt: '2026-01-01T00:00:00Z', endsAt: '2032-01-01T00:00:00Z',
  status: 'open', accountId: 'A', signupTPG: 5000, referralTPG: 5000, signup: 'ready', referral: 'locked'
};
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
let root, host, request;
function render(node, path = '/') {
  return act(async () => root.render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>));
}
function auth(id = 'A') {
  window.Telegram = { WebApp: { initData: 'signed-test-' + id } };
  localStorage.setItem('accountId', id);
}
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  request = vi.fn();
  vi.stubGlobal('fetch', request);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete window.Telegram;
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('welcome campaign', () => {
  it('keeps the public offer read-only even with a cached id or spoofed query', async () => {
    localStorage.setItem('accountId', 'A');
    request.mockResolvedValue(json({ ...offer, accountId: null, signup: 'locked' }));
    await render(<WelcomeAirdropPreview />, '/earn?tg=5&claim=true#airdrop');
    expect(host.textContent).toContain('Sign in to check');
    expect(host.querySelector('button[aria-label]')).toBeNull();
    expect(request.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' });
  });

  it.each(['closed','scheduled','ended'])('disables claims while %s', async status => {
    auth();
    request.mockResolvedValue(json({ ...offer, signup: 'locked', status }));
    await render(<WelcomeAirdropPreview />);
    expect(host.querySelector('button[aria-label]')).toBeNull();
    expect(host.textContent).toContain('Locked');
    expect(host.textContent).not.toContain('Unavailable');
  });

  it('sends one signed POST and one balance refresh on a confirmed double tap, then offers the private invite', async () => {
    auth();
    const listener = vi.fn();
    window.addEventListener('tpgBalanceUpdated', listener);
    let confirm;
    request.mockResolvedValueOnce(json(offer)).mockImplementationOnce(() => new Promise(resolve => { confirm = resolve; }));
    await render(<WelcomeAirdropPreview />);
    const button = host.querySelector('button[aria-label="Claim sign-up reward"]');
    await act(async () => { button.click(); button.click(); window.dispatchEvent(new Event('focus')); });
    expect(button.disabled).toBe(true);
    expect(listener).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(2);
    const [url, options] = request.mock.calls[1];
    expect(url).toMatch(/\/api\/airdrop\/welcome\/claim$/);
    expect(options).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'error',
      headers: { 'X-Telegram-Init-Data': 'signed-test-A', 'X-Tpc-Account-Id': 'A' } });
    expect(JSON.parse(options.body)).toEqual({ accountId: 'A', reward: 'signup' });
    const code = 'w_' + '7'.repeat(24);
    await act(async () => confirm(json({ ...offer, signup: 'claimed', referralCode: code, balanceTPG: 5000 })));
    expect(listener).toHaveBeenCalledOnce();
    expect(host.querySelector('progress').value).toBe(1);
    expect(new URL(host.querySelector('a[target]').href).searchParams.get('url')).toBe('https://t.me/TonPlaygramBot?start=' + code);
    window.removeEventListener('tpgBalanceUpdated', listener);
  });

  it('does not retry a lost POST response and reconciles an existing receipt on refresh', async () => {
    auth();
    request.mockResolvedValueOnce(json({ ...offer, signup: 'claimed', referral: 'ready' }))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(json({ ...offer, signup: 'claimed', referral: 'claimed' }));
    await render(<WelcomeAirdropPreview />);
    await act(async () => host.querySelector('[aria-label="Claim invite reward"]').click());
    expect(host.querySelector('[role="alert"]').textContent).toContain('could not confirm');
    await act(async () => host.querySelector('button').click());
    expect(request.mock.calls.map(call => call[1].method)).toEqual(['GET', 'POST', 'GET']);
    expect(host.textContent).toContain('Both rewards collected');
  });

  it('drops late responses after an account change', async () => {
    auth();
    let finish;
    request.mockResolvedValueOnce(json(offer))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(json({ ...offer, accountId: 'B', signup: 'ineligible', referral: 'ineligible' }));
    await render(<WelcomeAirdropPreview />);
    await act(async () => host.querySelector('button[aria-label]').click());
    await act(async () => { auth('B'); window.dispatchEvent(new Event('accountUpdated')); });
    expect(request.mock.calls[1][1].signal.aborted).toBe(true);
    await act(async () => finish(json({ ...offer, signup: 'claimed' })));
    expect(host.textContent).toContain('Ineligible');
    expect(host.textContent).not.toContain('Confirmed');
  });

  it('uses a fresh Google credential without trusting the stored profile on its own', async () => {
    localStorage.setItem('accountId', 'A');
    const token = 'test.' + btoa(JSON.stringify({sub:'owner',exp:Math.floor(Date.now()/1000)+300})) + '.test';
    sessionStorage.setItem('socialGoogleCredential', token);
    request.mockResolvedValue(json(offer));
    await render(<WelcomeAirdropPreview />);
    expect(request.mock.calls[0][1].headers['X-Google-Id-Token']).toBe(token);
    expect(host.textContent).toContain('Claim');
  });

  it('prevents late registration responses replacing the active account', async () => {
    let finish;
    request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(json({ accountId: 'new' }));
    const old = createAccount(101);
    await createAccount(202);
    finish(json({ accountId: 'old' }));
    expect(await old).toHaveProperty('error');
    expect(localStorage.getItem('accountId')).toBe('new');
  });
});

function Location() {
  const loc = useLocation();
  return <output>{loc.pathname + loc.hash}</output>;
}
it.each([['presale','/presale'],['airdrop','/earn#airdrop'],['download','/#app-download'],['account','/#account'],['https://example.org','/']])(
  'resolves only whitelisted intents for %s', async (key, dest) => {
    await render(<><LaunchIntent /><Location /></>, '/?startapp=' + encodeURIComponent(key));
    expect(host.textContent).toBe(dest);
  }
);
it('shows validated, read-only launch checks, and rejects unexpected sale payloads after reconnect', async () => {
  auth();
  request.mockResolvedValueOnce(json({
    version: 1, status: 'closed', purchasesEnabled: false,
    checks: Object.keys(SALE_CHECKS).map(id => ({ id, status: 'pending' }))
  })).mockResolvedValueOnce(json({ version: 1, status: 'open', purchasesEnabled: true, url: 'untrusted' }));
  await render(<HomePresaleStatus expanded />);
  expect(host.querySelectorAll('li small')).toHaveLength(5);
  expect(host.textContent).toContain('Server confirmed');
  expect(request.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' });
  await act(async () => window.dispatchEvent(new Event('online')));
  expect(host.textContent).toContain('Live status unavailable');
  expect(host.textContent).not.toContain('untrusted');
  expect(host.querySelector('form,button')).toBeNull();
});

it.each([502, 503, 'offline'])('does not replay a transfer when the receipt is uncertain (%s)', async failure => {
  if (failure === 'offline') request.mockRejectedValue(new TypeError('offline'));
  else request.mockImplementation(async () => json({ error: 'gateway' }, failure));
  const result = await sendAccountTpc('test-a', 'test-b', 30);
  expect(result.error).toContain('unconfirmed');
  expect(request).toHaveBeenCalledTimes(1);
});

it('opens Telegram fragment links while keeping explicit section navigation', async () => {
  await render(<><LaunchIntent /><Location /></>, '/#tgWebAppVersion=9&tgWebAppStartParam=airdrop');
  expect(host.textContent).toBe('/earn#airdrop');
});
