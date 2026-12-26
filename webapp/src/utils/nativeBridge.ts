import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { dispatchAppBack, handleNativeBack } from './backNavigation.js';

type TelegramWebAppShim = {
  initData?: string;
  initDataUnsafe?: Record<string, unknown>;
  isExpanded?: boolean;
  BackButton: {
    isVisible: boolean;
    show: () => void;
    hide: () => void;
    onClick: (cb: BackButtonListener) => void;
    offClick: (cb: BackButtonListener) => void;
    __nativeTrigger: () => void;
  };
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes: () => void;
  onEvent: (name: string, cb: BackButtonListener) => void;
  offEvent: (name: string, cb: BackButtonListener) => void;
};

type TelegramShim = {
  WebApp: TelegramWebAppShim;
};

declare global {
  interface Window {
    Telegram?: TelegramShim;
    __TONPLAYGRAM_BRIDGE__?: unknown;
  }
}

export type BridgeUser = {
  id?: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
};

type BridgeState = {
  user?: BridgeUser;
  startParam?: string;
  source?: 'storage' | 'deeplink' | 'unknown';
};

type BackButtonListener = () => void;

const STORAGE_KEYS = {
  user: 'telegramUserData',
  id: 'telegramId',
  username: 'telegramUsername',
  first: 'telegramFirstName',
  last: 'telegramLastName',
  start: 'telegramStartParam'
};

const backButtonListeners = new Set<BackButtonListener>();
let backButtonHandlerInstalled = false;
const bridgeState: BridgeState = {};

function parseUserFromUrl(url?: string): BridgeUser | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    const idParam =
      parsed.searchParams.get('user_id') ||
      parsed.searchParams.get('tgId') ||
      parsed.searchParams.get('telegramId');
    const username = parsed.searchParams.get('username') || parsed.searchParams.get('tgUsername');
    const firstName = parsed.searchParams.get('first_name') || parsed.searchParams.get('firstName');
    const lastName = parsed.searchParams.get('last_name') || parsed.searchParams.get('lastName');
    const id = idParam ? Number(idParam) : undefined;
    if (!id && !username && !firstName && !lastName) return undefined;
    return {
      id: Number.isFinite(id) ? id : undefined,
      username: username || undefined,
      first_name: firstName || undefined,
      last_name: lastName || undefined
    };
  } catch (err) {
    console.warn('Failed to parse bridge user from URL', err);
    return undefined;
  }
}

function parseStartParam(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    const param =
      parsed.searchParams.get('start_param') ||
      parsed.searchParams.get('ref') ||
      parsed.searchParams.get('tgWebAppStartParam');
    if (param) return param;
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    return pathParts[0];
  } catch (err) {
    console.warn('Failed to parse start_param from URL', err);
    return undefined;
  }
}

async function loadStoredUser(): Promise<BridgeUser | undefined> {
  if (!Capacitor.isNativePlatform()) return undefined;
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEYS.user });
    if (value) return JSON.parse(value) as BridgeUser;
    const [{ value: id }, { value: username }, { value: first }, { value: last }] = await Promise.all([
      Preferences.get({ key: STORAGE_KEYS.id }),
      Preferences.get({ key: STORAGE_KEYS.username }),
      Preferences.get({ key: STORAGE_KEYS.first }),
      Preferences.get({ key: STORAGE_KEYS.last })
    ]);
    if (!id && !username && !first && !last) return undefined;
    const parsedId = id ? Number(id) : undefined;
    return {
      id: Number.isFinite(parsedId) ? parsedId : undefined,
      username: username || undefined,
      first_name: first || undefined,
      last_name: last || undefined
    };
  } catch (err) {
    console.warn('Failed to load bridge user', err);
    return undefined;
  }
}

async function loadStoredStartParam(): Promise<string | undefined> {
  if (!Capacitor.isNativePlatform()) return undefined;
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEYS.start });
    return value || undefined;
  } catch (err) {
    console.warn('Failed to load stored start param', err);
    return undefined;
  }
}

async function persistBridgeUser(user?: BridgeUser, startParam?: string) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (user) {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (user.id != null) window.localStorage.setItem(STORAGE_KEYS.id, String(user.id));
        if (user.username) window.localStorage.setItem(STORAGE_KEYS.username, user.username);
        if (user.first_name) window.localStorage.setItem(STORAGE_KEYS.first, user.first_name);
        if (user.last_name) window.localStorage.setItem(STORAGE_KEYS.last, user.last_name);
        window.localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      }
      await Preferences.set({ key: STORAGE_KEYS.user, value: JSON.stringify(user) });
      if (user.id != null) await Preferences.set({ key: STORAGE_KEYS.id, value: String(user.id) });
      if (user.username) await Preferences.set({ key: STORAGE_KEYS.username, value: user.username });
      if (user.first_name) await Preferences.set({ key: STORAGE_KEYS.first, value: user.first_name });
      if (user.last_name) await Preferences.set({ key: STORAGE_KEYS.last, value: user.last_name });
    }
    if (startParam) {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEYS.start, startParam);
      }
      await Preferences.set({ key: STORAGE_KEYS.start, value: startParam });
    }
  } catch (err) {
    console.warn('Failed to persist bridge user', err);
  }
}

function emitBackButtonClick() {
  const listener = [...backButtonListeners].at(-1);
  if (!listener) return false;
  listener();
  return true;
}

function installBackButtonHandler() {
  if (!Capacitor.isNativePlatform() || backButtonHandlerInstalled) return;
  backButtonHandlerInstalled = true;
  void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
    handleNativeBack({
      canGoBack,
      appResult: dispatchAppBack(),
      notifyListeners: emitBackButtonClick,
      history: window.history,
      exit: () => { void CapacitorApp.exitApp(); }
    });
  }).catch((error) => {
    backButtonHandlerInstalled = false;
    console.warn('Could not install the native Back handler', error);
  });
}

const NATIVE_STARTUP_DEADLINE_MS = 1200;

function hasTelegramWebApp() {
  const app = window.Telegram?.WebApp;
  return Boolean(app?.initData || app?.initDataUnsafe);
}

// Some WebViews never resolve a plugin callback. Read optional native metadata
// once within a bounded startup window, without applying late results.
async function readBeforeStartupDeadline<T>(read: () => Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(read),
      new Promise<undefined>(resolve => {
        timer = setTimeout(() => resolve(undefined), NATIVE_STARTUP_DEADLINE_MS);
      })
    ]);
  } catch {
    return undefined;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function createTelegramShim(user?: BridgeUser, startParam?: string) {
  if (hasTelegramWebApp()) return; // Do not override real Telegram

  const initDataUnsafe: Record<string, unknown> = {
    user,
    start_param: startParam
  };

  const BackButton = {
    isVisible: false,
    show() {
      this.isVisible = true;
    },
    hide() {
      this.isVisible = false;
    },
    onClick(callback: BackButtonListener) {
      backButtonListeners.add(callback);
    },
    offClick(callback: BackButtonListener) {
      backButtonListeners.delete(callback);
    },
    __nativeTrigger() {
      emitBackButtonClick();
    }
  };

  const webApp = {
    // Native/deep-link metadata is not signed by Telegram. Keeping this empty
    // prevents API clients from sending it as Telegram credentials alongside
    // a valid Google sign-in. Only the real Telegram SDK supplies initData.
    initData: '',
    initDataUnsafe,
    isExpanded: true,
    expand() {
      this.isExpanded = true;
    },
    ready() {
      // no-op, provided for API parity
    },
    onEvent(name: string, callback: BackButtonListener) {
      if (name === 'backButtonClicked') backButtonListeners.add(callback);
    },
    offEvent(name: string, callback: BackButtonListener) {
      if (name === 'backButtonClicked') backButtonListeners.delete(callback);
    },
    BackButton,
    disableVerticalSwipes() {
      /* no-op for native shim */
    }
  } as TelegramWebAppShim;

  window.Telegram = { WebApp: webApp };

  bridgeState.user = user;
  bridgeState.startParam = startParam;
  bridgeState.source = 'unknown';

  (window as any).__TONPLAYGRAM_BRIDGE__ = {
    ...bridgeState,
    emitBackButtonClick
  };
}

async function applyInitialUrl(url?: string) {
  const parsedUser = parseUserFromUrl(url);
  const parsedStart = parseStartParam(url);
  if (parsedUser || parsedStart) {
    createTelegramShim(parsedUser, parsedStart);
    await persistBridgeUser(parsedUser, parsedStart);
    bridgeState.source = 'deeplink';
  }
}

export async function initNativeBridge() {
  if (!Capacitor.isNativePlatform()) return;
  // Hardware Back is required even if a Telegram object already exists.
  installBackButtonHandler();
  if (hasTelegramWebApp()) return;

  const [storedUser, storedStart, launchUrl] = await Promise.all([
    readBeforeStartupDeadline(loadStoredUser),
    readBeforeStartupDeadline(loadStoredStartParam),
    readBeforeStartupDeadline(async () => CapacitorApp.getLaunchUrl?.())
  ]);
  // The genuine SDK may have appeared during asynchronous native reads.
  if (hasTelegramWebApp()) return;
  createTelegramShim(storedUser, storedStart);
  if (storedUser || storedStart) bridgeState.source = 'storage';

  // Persistence is not needed to paint the home screen. Reuse the result of
  // the bounded initial lookup; a late plugin response cannot change identity.
  void applyInitialUrl(launchUrl?.url || window.location.href).catch(() => {
    console.warn('Native launch metadata unavailable');
  });

  void CapacitorApp.addListener('appUrlOpen', async (event) => {
    await applyInitialUrl(event.url);
  }).catch(() => { console.warn('Could not install the native link handler'); });
}

export function getNativeBridgeHeaders() {
  if (window?.Telegram?.WebApp?.initData) return {};
  const headers: Record<string, string> = {};
  if (bridgeState.user?.id != null) headers['X-Telegram-User-Id'] = String(bridgeState.user.id);
  if (bridgeState.user?.username) headers['X-Telegram-Username'] = bridgeState.user.username;
  if (bridgeState.startParam) headers['X-Telegram-Start-Param'] = bridgeState.startParam;
  headers['X-TPG-Client'] = 'native';
  return headers;
}

export function getBridgeState(): BridgeState {
  return { ...bridgeState };
}

export function ensureBackButtonTriggered() {
  emitBackButtonClick();
}
