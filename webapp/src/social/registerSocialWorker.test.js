import { afterEach, expect, it, vi } from 'vitest';
import { registerSocialWorker } from './registerSocialWorker';

const register = vi.fn();
function useWorker() {
  vi.stubGlobal('navigator', { serviceWorker: { register } });
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  register.mockReset();
});

it('does not subscribe to updates when registration is suppressed or rejected', async () => {
  useWorker();
  const subscribe = vi.spyOn(window, 'addEventListener');
  register.mockResolvedValueOnce(undefined).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('blocked'));
  for (let attempt = 0; attempt < 3; ++attempt) {
    expect(await registerSocialWorker()).toBeUndefined();
  }
  expect(subscribe).not.toHaveBeenCalledWith('online', expect.any(Function));
});

it('checks Social only while visible, retries after failure and removes both listeners', async () => {
  useWorker();
  const update = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  register.mockResolvedValue({ update });
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  const dispose = await registerSocialWorker();
  try {
    expect(register).toHaveBeenCalledWith('/social-app/service-worker.js', {
      scope: '/social-app/', updateViaCache: 'none'
    });
    window.dispatchEvent(new Event('online'));
    expect(update).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    window.dispatchEvent(new Event('online'));
    expect(update).toHaveBeenCalledTimes(2);
  } finally {
    dispose();
  }
  window.dispatchEvent(new Event('online'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(update).toHaveBeenCalledTimes(2);
});
