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
