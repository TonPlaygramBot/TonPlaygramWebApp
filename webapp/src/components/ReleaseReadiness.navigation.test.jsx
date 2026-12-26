import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import AndroidLauncherDownload from './AndroidLauncherDownload.jsx';
import HomePresaleStatus from './HomePresaleStatus.jsx';
import Presale from '../pages/Presale.jsx';
import { SOCIAL_CHANNELS } from '../config/socialChannels.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn() } }));

describe('Home release information', () => {
  let container;
  let root;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    Capacitor.isNativePlatform.mockReturnValue(false);
    vi.stubEnv('VITE_LAUNCHER_URL', '');
    vi.stubEnv('VITE_LAUNCHER_SHA256', '');
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllEnvs();
  });
  const renderLauncher = () => act(async () => root.render(<AndroidLauncherDownload />));

  it('displays the signed release link and digest together on web only', async () => {
    const href = 'https://downloads.example.org/signed-v3.apk';
    await renderLauncher();
    expect(container.textContent).toBe('');
    vi.stubEnv('VITE_LAUNCHER_URL', href);
    await renderLauncher();
    expect(container.textContent).toBe('');
    vi.stubEnv('VITE_LAUNCHER_SHA256', 'a'.repeat(64));
    await renderLauncher();
    expect(container.querySelector('a').href).toBe(href);
    expect(container.querySelector('code').textContent).toBe('a'.repeat(64));
    Capacitor.isNativePlatform.mockReturnValue(true);
    await renderLauncher();
    expect(container.textContent).toBe('');
  });

  it('shows an explicit pending Android release on Home without a misleading link', async () => {
    await act(async () => root.render(<AndroidLauncherDownload showPending />));
    expect(container.querySelector('#android-apk-download')).toBeTruthy();
    expect(container.querySelector('[role="status"]').textContent).toContain('being verified');
    expect(container.querySelector('a')).toBeNull();
    vi.stubEnv('VITE_LAUNCHER_URL', 'http://example.org/unsafe.apk');
    vi.stubEnv('VITE_LAUNCHER_SHA256', 'a'.repeat(64));
    await act(async () => root.render(<AndroidLauncherDownload showPending />));
    expect(container.querySelector('a')).toBeNull();
    Capacitor.isNativePlatform.mockReturnValue(true);
    await act(async () => root.render(<AndroidLauncherDownload showPending />));
    expect(container.textContent).toBe('');
  });

  it('opens only the configured APK in Telegram and preserves browser fallback on bridge failure', async () => {
    const href = 'https://downloads.example.org/official.apk';
    vi.stubEnv('VITE_LAUNCHER_URL', href);
    vi.stubEnv('VITE_LAUNCHER_SHA256', 'b'.repeat(64));
    const previous = window.Telegram;
    const openLink = vi.fn();
    window.Telegram = { WebApp: { openLink } };
    try {
      await renderLauncher();
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      container.querySelector('a').dispatchEvent(event);
      expect(openLink).toHaveBeenCalledOnce();
      expect(openLink).toHaveBeenCalledWith(href, { try_instant_view: false });
      expect(event.defaultPrevented).toBe(true);
      openLink.mockImplementationOnce(() => { throw new Error('bridge not available'); });
      const fallbackEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      container.querySelector('a').dispatchEvent(fallbackEvent);
      expect(fallbackEvent.defaultPrevented).toBe(false);
      expect(container.querySelector('a').href).toBe(href);
    } finally { window.Telegram = previous; }
  });

  it('shows launch requirements and only the configured official channels on the presale page', async () => {
    await act(async () => root.render(<MemoryRouter initialEntries={['/presale?status=open']}><Presale /></MemoryRouter>));
    expect(container.textContent).toContain('Not open');
    expect(container.querySelector('details').open).toBe(true);
    expect(container.querySelector('button, input, form')).toBeNull();
    expect([...container.querySelectorAll('a[target="_blank"]')].map(a => a.getAttribute('href')))
      .toEqual(SOCIAL_CHANNELS.map(item => item.url));
    expect(container.querySelector('a').getAttribute('href')).toBe('/#tpg-presale');
  });

  it('links directly to the closed presale and ignores untrusted sale parameters', async () => {
    const scroll = vi.fn();
    const previous = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    try {
      await act(async () => root.render(
        <MemoryRouter initialEntries={['/?presale=open&payment=untrusted#tpg-presale']}>
          <HomePresaleStatus />
        </MemoryRouter>
      ));
      expect(scroll).toHaveBeenCalledWith({ block: 'start' });
      expect(container.textContent).toContain('Not open');
      expect(container.textContent).toContain('Do not send funds');
      expect(container.textContent).not.toContain('untrusted');
      expect(container.querySelector('button, input, form')).toBeNull();
      expect([...container.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/presale', '/roadmap', '/tokenomics']);
    } finally {
      HTMLElement.prototype.scrollIntoView = previous;
    }
  });
});
