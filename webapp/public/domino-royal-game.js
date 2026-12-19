import * as THREE from '/vendor/three/build/three.module.js';
import { OrbitControls } from '/vendor/three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from '/vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from '/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from '/vendor/three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from '/vendor/three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from '/vendor/three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from '/vendor/three/examples/jsm/utils/SkeletonUtils.js';
import './flag-emojis.js';

// Keep one game instance per mount even when the browser caches this module.
export function startDominoRoyal(installTonPlayGramArena, createTablePlayers, fitSeatModel, buildArenaChair, arenaChairStyle, arenaSignature = null) {
const instanceListeners = new AbortController();
const listenerSignal = instanceListeners.signal;
const urlParams = new URLSearchParams(window.location.search);
const DOMINO_ONLINE_MODE = (urlParams.get('mode') || '').toLowerCase() === 'online';
const DOMINO_ONLINE_TABLE_ID = urlParams.get('tableId') || urlParams.get('table') || '';
const DOMINO_ONLINE_ACCOUNT_ID = urlParams.get('accountId') || '';
const DOMINO_ONLINE_SOCKET = typeof window !== 'undefined' ? window.__DOMINO_ROYAL_SOCKET__ : null;
const DOMINO_ONLINE_MATCH = (() => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage?.getItem('dominoRoyalOnlineMatch');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
})();
let dominoOnlineStateSeq = 0;
let dominoApplyingRemoteState = false;
let dominoOnlineHasState = false;
let dominoOnlineStateHandler = null;
const FRAME_TIME_CATCH_UP_MULTIPLIER = 3;
const FRAME_RATE_STORAGE_KEY = 'dominoRoyalFrameRate';
const DEFAULT_FRAME_RATE_ID = 'fhd60';
const FRAME_RATE_OPTIONS = Object.freeze([
  {
    id: 'fhd60',
    label: '2K (60 Hz)',
    fps: 60,
    renderScale: 1,
    pixelRatioCap: 1,
    resolution: '2K assets • optimized DPR cap',
    description: '2K profile for 60 Hz displays.'
  },
  {
    id: 'qhd90',
    label: '4K (90 Hz)',
    fps: 90,
    renderScale: 1,
    pixelRatioCap: 1.5,
    resolution: '4K assets',
    description: '4K profile for 90 Hz displays.'
  },
  {
    id: 'uhd120',
    label: '8K (120 Hz)',
    fps: 120,
    renderScale: 1,
    pixelRatioCap: 2,
    resolution: '8K assets',
    description: '8K profile for 120 Hz displays.'
  },
]);
const FRAME_RATE_OPTIONS_BY_ID = Object.freeze(
  FRAME_RATE_OPTIONS.reduce((acc, option) => {
    acc[option.id] = option;
    return acc;
  }, {})
);
const FRAME_DROP_THRESHOLD = 1.35;
const FRAME_DROP_WINDOW_MS = 3200;
const FRAME_FAILSAFE_COOLDOWN_MS = 9000;
const FRAME_MANUAL_OVERRIDE_GRACE_MS = 20000;
const ALLOW_AUTO_QUALITY_DOWNGRADE = false;
const FEEDBACK_STORAGE_KEY = 'dominoRoyalFeedback';

function isTelegramRuntime() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  return (
    /Telegram/i.test(navigator.userAgent || '') ||
    Boolean(window?.Telegram?.WebApp)
  );
}

const IS_TELEGRAM_RUNTIME = isTelegramRuntime();
const IS_HIGH_REFRESH_MOBILE =
  typeof navigator !== 'undefined' &&
  (/(Android|iPhone|iPad|iPod|Mobile)/i.test(navigator.userAgent || '') ||
    detectCoarsePointer() ||
    (navigator.maxTouchPoints ?? 0) > 1);
const MURLAN_3D_ASSET_RESOLUTION = Object.freeze({
  tableClothTextureSize: 2048,
  chairClothTextureSize: 2048,
  dominoTextureSize: 4096
});

const FRAME_RATE_TEXTURE_SIZE_MAP = Object.freeze({
  fhd60: 2048,
  qhd90: 4096,
  uhd120: IS_HIGH_REFRESH_MOBILE ? 4096 : 8192
});

const DOMINO_TEXTURE_SIZE_MAP = Object.freeze({
  fhd60: 2048,
  qhd90: 4096,
  uhd120: IS_HIGH_REFRESH_MOBILE ? 4096 : 8192
});
const FRAME_RATE_MODEL_RESOLUTION_ORDER_MAP = Object.freeze({
  fhd60: Object.freeze(['2k', '1k']),
  qhd90: Object.freeze(['4k', '2k', '1k']),
  uhd120: IS_HIGH_REFRESH_MOBILE
    ? Object.freeze(['4k', '2k', '1k'])
    : Object.freeze(['8k', '4k', '2k', '1k'])
});

const AVATAR_TEXTURE_SIZE_MAP = Object.freeze({
  fhd60: 2048,
  qhd90: 4096,
  uhd120: IS_HIGH_REFRESH_MOBILE ? 4096 : 8192
});
const LEGACY_FRAME_RATE_ALIASES = Object.freeze({
  hd50: 'fhd60'
});

function getAdaptiveTextureSize(baseSize = 2048) {
  const mappedSize =
    FRAME_RATE_TEXTURE_SIZE_MAP[frameRateId] ??
    FRAME_RATE_TEXTURE_SIZE_MAP[DEFAULT_FRAME_RATE_ID] ??
    baseSize;
  return Math.max(768, Math.min(8192, mappedSize));
}

function getAdaptiveDominoTextureSize(baseSize = 4096) {
  const selectedProfile = FRAME_RATE_OPTIONS_BY_ID[frameRateId];
  const selectedFps =
    Number.isFinite(selectedProfile?.fps) && selectedProfile.fps > 0
      ? selectedProfile.fps
      : 60;
  const mappedByFps =
    selectedFps >= 120 ? 8192 : selectedFps >= 90 ? 4096 : 2048;
  const mappedSize =
    DOMINO_TEXTURE_SIZE_MAP[frameRateId] ??
    mappedByFps ??
    DOMINO_TEXTURE_SIZE_MAP[DEFAULT_FRAME_RATE_ID] ??
    baseSize;
  return Math.max(768, Math.min(8192, mappedSize));
}

function getAdaptiveAvatarTextureSize(baseSize = 512) {
  const mappedSize =
    AVATAR_TEXTURE_SIZE_MAP[frameRateId] ??
    AVATAR_TEXTURE_SIZE_MAP[DEFAULT_FRAME_RATE_ID] ??
    baseSize;
  return Math.max(256, Math.min(8192, mappedSize));
}

function resolveGraphicsModelResolutions(qualityId = DEFAULT_FRAME_RATE_ID) {
  return (
    FRAME_RATE_MODEL_RESOLUTION_ORDER_MAP[qualityId] ??
    FRAME_RATE_MODEL_RESOLUTION_ORDER_MAP[DEFAULT_FRAME_RATE_ID] ??
    ['2k', '1k']
  );
}

function resolveTelegramPixelRatioCap(qualityId = DEFAULT_FRAME_RATE_ID) {
  switch (qualityId) {
    case 'fhd60':
      return 1;
    case 'qhd90':
      return 1.5;
    case 'uhd120':
      return 2;
    default:
      return 1;
  }
}

function detectCoarsePointer() {
  if (typeof window === 'undefined') {
    return false;
  }
  if (typeof window.matchMedia === 'function') {
    try {
      const coarseQuery = window.matchMedia('(pointer: coarse)');
      if (typeof coarseQuery?.matches === 'boolean') {
        return coarseQuery.matches;
      }
    } catch (err) {
      // ignore
    }
  }
  try {
    if ('ontouchstart' in window) {
      return true;
    }
    const nav = window.navigator;
    if (nav && typeof nav.maxTouchPoints === 'number') {
      return nav.maxTouchPoints > 0;
    }
  } catch (err) {
    // ignore
  }
  return false;
}

function detectHighRefreshDisplay() {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  const queries = ['(min-refresh-rate: 143hz)', '(min-refresh-rate: 120hz)', '(min-refresh-rate: 90hz)'];
  for (const query of queries) {
    try {
      if (window.matchMedia(query).matches) {
        return true;
      }
    } catch (err) {
      // ignore unsupported query
    }
  }
  return false;
}

function detectLowRefreshDisplay() {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  const queries = [
    '(max-refresh-rate: 59hz)',
    '(max-refresh-rate: 50hz)',
    '(prefers-reduced-motion: reduce)'
  ];
  for (const query of queries) {
    try {
      if (window.matchMedia(query).matches) {
        return true;
      }
    } catch (err) {
      // ignore unsupported query
    }
  }
  return false;
}

let cachedRendererString = null;
let rendererLookupAttempted = false;

function readGraphicsRendererString() {
  if (rendererLookupAttempted) {
    return cachedRendererString;
  }
  rendererLookupAttempted = true;
  if (typeof document === 'undefined') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl') ||
      canvas.getContext('webgl2');
    if (!gl) {
      return null;
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) ?? '';
      const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '';
      cachedRendererString = `${vendor} ${renderer}`.trim();
    } else {
      const vendor = gl.getParameter(gl.VENDOR) ?? '';
      const renderer = gl.getParameter(gl.RENDERER) ?? '';
      cachedRendererString = `${vendor} ${renderer}`.trim();
    }
    return cachedRendererString;
  } catch (err) {
    return null;
  }
}

function classifyRendererTier(rendererString) {
  if (typeof rendererString !== 'string' || rendererString.length === 0) {
    return 'unknown';
  }
  const signature = rendererString.toLowerCase();
  if (
    signature.includes('mali') ||
    signature.includes('adreno') ||
    signature.includes('powervr') ||
    signature.includes('apple a') ||
    signature.includes('snapdragon') ||
    signature.includes('tegra x1')
  ) {
    return 'mobile';
  }
  if (
    signature.includes('geforce') ||
    signature.includes('nvidia') ||
    signature.includes('radeon') ||
    signature.includes('rx ') ||
    signature.includes('rtx') ||
    signature.includes('apple m') ||
    signature.includes('arc')
  ) {
    return 'desktopHigh';
  }
  if (
    signature.includes('intel') ||
    signature.includes('iris') ||
    signature.includes('uhd')
  ) {
    return 'desktopMid';
  }
  return 'unknown';
}

function detectPreferredFrameRateId() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return DEFAULT_FRAME_RATE_ID;
  }
  if (IS_TELEGRAM_RUNTIME) {
    return 'fhd60';
  }
  const coarsePointer = detectCoarsePointer();
  const ua = navigator.userAgent ?? '';
  const isMobileUA =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;
  const isTouch = maxTouchPoints > 1;
  const deviceMemory =
    typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null;
  const hardwareConcurrency = navigator.hardwareConcurrency ?? 4;
  const lowRefresh = detectLowRefreshDisplay();
  const highRefresh = detectHighRefreshDisplay();
  const rendererTier = classifyRendererTier(readGraphicsRendererString());

  if (lowRefresh) {
    return 'fhd60';
  }

  if (isMobileUA || coarsePointer || isTouch || rendererTier === 'mobile') {
    if (
      (deviceMemory !== null && deviceMemory <= 4) ||
      hardwareConcurrency <= 4
    ) {
      return 'fhd60';
    }
    if (
      highRefresh &&
      hardwareConcurrency >= 8 &&
      (deviceMemory == null || deviceMemory >= 6)
    ) {
      return 'qhd90';
    }
    if (
      highRefresh ||
      hardwareConcurrency >= 6 ||
      (deviceMemory != null && deviceMemory >= 6)
    ) {
      return 'fhd60';
    }
    return 'fhd60';
  }

  if (rendererTier === 'desktopHigh' || hardwareConcurrency >= 8) {
    return highRefresh ? 'uhd120' : 'fhd60';
  }

  if (rendererTier === 'desktopMid') {
    return highRefresh ? 'qhd90' : 'fhd60';
  }

  return 'fhd60';
}

function resolveDefaultPixelRatioCap() {
  if (typeof window === 'undefined') {
    return 2;
  }
  return window.innerWidth <= 1366 ? 1.5 : 2;
}

function buildFrameQuality(optionId) {
  const fallback =
    FRAME_RATE_OPTIONS_BY_ID[DEFAULT_FRAME_RATE_ID] ?? FRAME_RATE_OPTIONS[0];
  const option =
    FRAME_RATE_OPTIONS_BY_ID[optionId] ?? fallback ?? FRAME_RATE_OPTIONS[0];
  const fps =
    Number.isFinite(option?.fps) && option.fps > 0
      ? option.fps
      : Number.isFinite(fallback?.fps) && fallback.fps > 0
        ? fallback.fps
        : 60;
  const renderScale =
    typeof option?.renderScale === 'number' &&
    Number.isFinite(option.renderScale)
      ? THREE.MathUtils.clamp(option.renderScale, 0.75, 1.3)
      : 1;
  const pixelRatioCap =
    typeof option?.pixelRatioCap === 'number' &&
    Number.isFinite(option.pixelRatioCap)
      ? Math.max(1, option.pixelRatioCap)
      : resolveDefaultPixelRatioCap();
  return {
    id: option?.id ?? DEFAULT_FRAME_RATE_ID,
    fps,
    renderScale,
    pixelRatioCap,
    label: option?.label ?? 'Graphics',
    description: option?.description ?? '',
    resolution: option?.resolution ?? ''
  };
}

function buildFrameTiming(quality) {
  const fps =
    Number.isFinite(quality?.fps) && quality.fps > 0 ? quality.fps : 60;
  const targetMs = 1000 / fps;
  return {
    id: quality?.id ?? DEFAULT_FRAME_RATE_ID,
    fps,
    targetMs,
    maxMs: targetMs * FRAME_TIME_CATCH_UP_MULTIPLIER
  };
}

function resolveInitialFrameRateId() {
  const normalizeFrameRateId = (rawId) => {
    if (!rawId) return null;
    if (FRAME_RATE_OPTIONS_BY_ID[rawId]) return rawId;
    const legacyId = LEGACY_FRAME_RATE_ALIASES[rawId];
    return FRAME_RATE_OPTIONS_BY_ID[legacyId] ? legacyId : null;
  };
  const urlPreset = urlParams.get('frameRateId') || urlParams.get('graphics');
  const normalizedUrlPreset = normalizeFrameRateId(urlPreset);
  if (normalizedUrlPreset) {
    return normalizedUrlPreset;
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage?.getItem(FRAME_RATE_STORAGE_KEY);
      const normalizedStored = normalizeFrameRateId(stored);
      if (normalizedStored) {
        return normalizedStored;
      }
    } catch (error) {
      console.warn(
        'Failed to read Domino graphics selection, falling back',
        error
      );
    }
  }
  const detected = detectPreferredFrameRateId();
  if (IS_TELEGRAM_RUNTIME) {
    return 'fhd60';
  }
  if (FRAME_RATE_OPTIONS_BY_ID[detected]) {
    return detected;
  }
  return DEFAULT_FRAME_RATE_ID;
}

function findFallbackFrameRateId(currentId) {
  const idx = FRAME_RATE_OPTIONS.findIndex((opt) => opt.id === currentId);
  if (idx > 0) {
    return FRAME_RATE_OPTIONS[idx - 1]?.id || null;
  }
  return null;
}

let frameRateId = resolveInitialFrameRateId();
let frameQuality = buildFrameQuality(frameRateId);
let frameTiming = buildFrameTiming(frameQuality);
let slowFrameAccumulatorMs = 0;
let lastFailsafeTimestamp = 0;
let lastManualFrameRateSelectionAt = 0;

function persistFrameRateSelection(id) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(FRAME_RATE_STORAGE_KEY, id);
  } catch (error) {
    console.warn('Failed to persist Domino graphics option', error);
  }
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return false;
  try {
    return (
      window.matchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false
    );
  } catch {
    return false;
  }
}

function prefersReducedAudio() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return false;
  try {
    const quietMediaQueries = [
      '(prefers-reduced-motion: reduce)',
      '(prefers-reduced-transparency: reduce)'
    ];
    return quietMediaQueries.some((query) => window.matchMedia(query)?.matches);
  } catch {
    return false;
  }
}

function buildDefaultFeedbackSettings() {
  return {
    sound: !prefersReducedAudio(),
    haptics: !prefersReducedMotion()
  };
}

function normalizeFeedbackSettings(raw = {}) {
  const defaults = buildDefaultFeedbackSettings();
  return {
    sound: typeof raw.sound === 'boolean' ? raw.sound : defaults.sound,
    haptics: typeof raw.haptics === 'boolean' ? raw.haptics : defaults.haptics
  };
}

function readFeedbackSettings() {
  if (typeof window === 'undefined') return buildDefaultFeedbackSettings();
  try {
    const raw = window.localStorage?.getItem(FEEDBACK_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return normalizeFeedbackSettings(parsed);
  } catch {
    return buildDefaultFeedbackSettings();
  }
}

function persistFeedbackSettings(settings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify(settings)
    );
  } catch {}
}

let feedbackSettings = readFeedbackSettings();

function setFeedbackSettings(next, { refreshUi = true } = {}) {
  feedbackSettings = normalizeFeedbackSettings({
    ...feedbackSettings,
    ...next
  });
  persistFeedbackSettings(feedbackSettings);
  if (!feedbackSettings.sound) stopGameplayCues();
  if (typeof updateQuickActionMute === 'function') {
    updateQuickActionMute();
  }
  if (refreshUi) {
    refreshConfigUI();
  }
}

function formatSeatName(index) {
  const names = getSeatUsernames(N);
  if (index === human) {
    return names[index] || seatAvatarUsername || 'You';
  }
  return names[index] || `Player ${index + 1}`;
}

function formatTileCount(count) {
  if (!Number.isFinite(count)) return '';
  if (count === 1) return '1 tile';
  return `${count} tiles`;
}

function formatTileName(tile) {
  if (!tile) return 'a tile';
  const a = tile.a;
  const b = tile.b;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 'a tile';
  if (a === b) return `double ${a}`;
  return `${a}-${b}`;
}

function pickRandom(list = []) {
  if (!list.length) return '';
  return list[Math.floor(Math.random() * list.length)];
}

function unlockInteractiveAudio() {
  ensureAudioContext();
}

function isSoundEnabled() {
  return !!feedbackSettings.sound;
}

function isHapticsEnabled() {
  return !!feedbackSettings.haptics && !prefersReducedMotion();
}

function getSoundGainMultiplier() {
  if (!isSoundEnabled()) return 0;
  return prefersReducedAudio() ? 0.65 : 1;
}

function vibratePattern(pattern = []) {
  if (!isHapticsEnabled()) return;
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      navigator.vibrate(pattern);
    }
  } catch {}
}

function triggerHaptics(kind) {
  const patterns = {
    place: [10],
    draw: [8, 0, 6],
    pass: [5],
    win: [14, 0, 18],
    block: [10, 10, 12]
  };
  const pattern = patterns[kind];
  if (pattern && pattern.length) {
    vibratePattern(pattern);
  }
}

/* ---------- Audio (SFX) ---------- */
let audioCtx = null;
const activeGameplayCues = new Set();

function trackGameplayCue(source) {
  activeGameplayCues.add(source);
  source.addEventListener('ended', () => activeGameplayCues.delete(source), { once: true });
}

function stopGameplayCues() {
  for (const source of activeGameplayCues) {
    try { source.stop(); } catch {}
  }
  activeGameplayCues.clear();
}

function ensureAudioContext() {
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioContextCtor();
    } catch (error) {
      console.warn('Failed to create AudioContext', error);
      audioCtx = null;
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function createBuffer(ctx, durationSeconds, sampleFn) {
  if (!ctx) return null;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = i / ctx.sampleRate;
    data[i] = sampleFn(t, i, length);
  }
  return buffer;
}

function playBuffer(buffer, { gain = 0.5, playbackRate = 1, startOffset = 0 } = {}) {
  const gainMultiplier = getSoundGainMultiplier();
  if (gainMultiplier <= 0 || !buffer) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = playbackRate;
  const g = ctx.createGain();
  g.gain.value = gain * gainMultiplier;
  src.connect(g).connect(ctx.destination);
  src.start(0, startOffset);
  trackGameplayCue(src);
}

function playGlide({
  startFreq = 420,
  endFreq = 140,
  duration = 0.35,
  gain = 0.28
}) {
  const gainMultiplier = getSoundGainMultiplier();
  if (gainMultiplier <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  g.gain.setValueAtTime(0.001, now);
  g.gain.exponentialRampToValueAtTime(gain * gainMultiplier, now + 0.04);
  g.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  trackGameplayCue(osc);
  osc.stop(now + duration + 0.05);
}

function playChimeSequence(notes, { gain = 0.32, type = 'triangle' } = {}) {
  const gainMultiplier = getSoundGainMultiplier();
  if (gainMultiplier <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  notes.forEach(({ time, freq, length = 0.18 }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + time);
    g.gain.setValueAtTime(0.0001, now + time);
    g.gain.linearRampToValueAtTime(gain * gainMultiplier, now + time + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + time + length);
    osc.connect(g).connect(ctx.destination);
    osc.start(now + time);
    trackGameplayCue(osc);
    osc.stop(now + time + length + 0.05);
  });
}

const KNOCK_SFX_URL = encodeURI(
  '/assets/sounds/domino-pieces-1-32112 (mp3cut.net).mp3'
);

const sfxBuffers = {
  placeFallback: null,
  draw: null,
  block: null
};

let placeBufferPromise = null;
let recordedKnock = null;

function ensureSfxBuffers() {
  if (getSoundGainMultiplier() <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (!sfxBuffers.placeFallback) {
    sfxBuffers.placeFallback = createBuffer(ctx, 0.36, (t, i) => {
      const strikeEnv = Math.exp(-t * 72);
      const bodyEnv = Math.exp(-t * 14);
      const click = Math.sin((i + 11) * 0.22) * strikeEnv * 0.52;
      const rasp =
        (((Math.sin(i * 12.9898) * 43758.5453) % 1) - 0.5) * strikeEnv * 0.24;
      const knock = Math.sin(2 * Math.PI * 128 * t) * bodyEnv * 0.46;
      const woodBody =
        Math.sin(2 * Math.PI * 188 * t) * Math.exp(-t * 9.5) * 0.28;
      const lowThump =
        Math.sin(2 * Math.PI * 64 * t) * Math.exp(-t * 7.5) * 0.32;
      return (click + rasp + knock + woodBody + lowThump) * 0.88;
    });
    sfxBuffers.draw = createBuffer(ctx, 0.26, (t, i, length) => {
      const env = Math.exp(-t * 16);
      const swirl =
        Math.sin(2 * Math.PI * (240 + 220 * Math.sin(t * 5.8)) * t) * 0.42;
      const breath =
        (Math.sin((i + 13) * 0.19) * 0.5 + Math.sin((length - i) * 0.013)) *
        0.18;
      return (swirl + breath) * env;
    });
    sfxBuffers.block = createBuffer(ctx, 0.32, (t, i) => {
      const env = Math.exp(-t * 8.5);
      const detune = 1 + Math.sin(t * 7) * 0.18;
      const rumble = Math.sin(2 * Math.PI * 74 * t * detune) * 0.34;
      const scrape = Math.sin((i + 5) * 0.091) * Math.exp(-t * 18) * 0.22;
      return (rumble + scrape) * env;
    });
  }
}

function loadPlaceBuffer() {
  if (placeBufferPromise) return placeBufferPromise;
  const ctx = ensureAudioContext();
  if (!ctx) {
    placeBufferPromise = Promise.resolve(null);
    return placeBufferPromise;
  }
  placeBufferPromise = fetch(KNOCK_SFX_URL)
    .then((res) => {
      if (!res?.ok)
        throw new Error(`Failed to fetch knock SFX: ${res?.status}`);
      return res.arrayBuffer();
    })
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => {
      recordedKnock = buffer;
      return buffer;
    })
    .catch((error) => {
      console.warn('Domino SFX: falling back to procedural knock', error);
      ensureSfxBuffers();
      return sfxBuffers.placeFallback;
    });
  return placeBufferPromise;
}

const SFX = {
  place() {
    ensureSfxBuffers();
    loadPlaceBuffer().then((buffer) =>
      playBuffer(buffer || sfxBuffers.placeFallback, {
        gain: 0.55,
        playbackRate: 1.02
      })
    );
    triggerHaptics('place');
  },
  drawTile() {
    ensureSfxBuffers();
    playBuffer(sfxBuffers.draw, { gain: 0.5, playbackRate: 1.08 });
    triggerHaptics('draw');
  },
  pass() {
    if (seatedPlayers) {
      if (getSoundGainMultiplier() > 0) {
        ensureSfxBuffers();
        void loadPlaceBuffer();
      }
    } else {
      playGlide({ startFreq: 420, endFreq: 170, duration: 0.42, gain: 0.32 });
    }
    triggerHaptics('pass');
  },
  passKnock() {
    if (document.hidden) return;
    // The recorded clip contains about .56s of lead-in. Seek only for
    // tabletop Pass; the standard tile-placement cue starts as before.
    const offset = 0.555;
    const recorded = recordedKnock?.duration > offset ? recordedKnock : null;
    playBuffer(recorded || sfxBuffers.placeFallback, {
      gain: 0.33, playbackRate: 0.94, startOffset: recorded ? offset : 0
    });
  },
  win() {
    playChimeSequence(
      [
        { time: 0, freq: 880 },
        { time: 0.12, freq: 1175 },
        { time: 0.24, freq: 1568 },
        { time: 0.34, freq: 1760 }
      ],
      { gain: 0.3, type: 'sine' }
    );
    triggerHaptics('win');
  },
  drawGame() {
    ensureSfxBuffers();
    playBuffer(sfxBuffers.block, { gain: 0.36, playbackRate: 0.92 });
    triggerHaptics('block');
  }
};

/* ---------- Renderer / Scene ---------- */
const app = document.getElementById('app');
function createRendererWithFallback() {
  const attempts = [
    { antialias: true, alpha: true, powerPreference: 'high-performance' },
    { antialias: false, alpha: true, powerPreference: 'default' },
    { antialias: false, alpha: true }
  ];
  let lastError = null;
  for (const config of attempts) {
    try {
      return new THREE.WebGLRenderer(config);
    } catch (error) {
      lastError = error;
      console.warn('Domino renderer init attempt failed', config, error);
    }
  }
  throw lastError ?? new Error('Unable to initialize WebGL renderer');
}

let renderer = null;
try {
  renderer = createRendererWithFallback();
} catch (error) {
  console.error('Domino Royal renderer initialization failed', error);
  if (app) {
    app.innerHTML =
      '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;color:#fff;text-align:center;background:#061219">Unable to initialize 3D graphics on this device. Please reload or lower graphics quality.</div>';
  }
  throw error;
}
['pointerdown', 'touchstart', 'keydown'].forEach((eventName) => {
  window.addEventListener(eventName, unlockInteractiveAudio, {
    once: true,
    passive: true,
    signal: listenerSignal
  });
});
const prefersUhd = urlParams.get('uhd') === '1';
renderer.shadowMap.enabled = !IS_TELEGRAM_RUNTIME;
renderer.shadowMap.autoUpdate = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.physicallyCorrectLights = true;
renderer.outputColorSpace = THREE.SRGBColorSpace; // ensure gold looks vibrant
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
function setRendererSize(quality = frameQuality) {
  const vv = window.visualViewport;
  const w = vv ? vv.width : window.innerWidth;
  const h = vv ? vv.height : window.innerHeight;
  const scale =
    typeof quality?.renderScale === 'number' ? quality.renderScale : 1;
  renderer.setSize(w * scale, h * scale, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
}
function applyRendererQuality(quality = frameQuality) {
  const dpr =
    typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number'
      ? window.devicePixelRatio
      : 1;
  const pixelRatioCap =
    typeof quality?.pixelRatioCap === 'number' &&
    Number.isFinite(quality.pixelRatioCap)
      ? quality.pixelRatioCap
      : resolveDefaultPixelRatioCap();
  const cappedRatio = prefersUhd ? Math.max(pixelRatioCap, 2) : pixelRatioCap;
  const runtimePixelRatioCap = IS_TELEGRAM_RUNTIME
    ? Math.min(cappedRatio, resolveTelegramPixelRatioCap(quality?.id))
    : cappedRatio;
  renderer.setPixelRatio(Math.min(runtimePixelRatioCap, dpr));
  if (IS_TELEGRAM_RUNTIME && quality && typeof quality === 'object') {
    setRendererSize({
      ...quality,
      renderScale: Math.min(quality.renderScale || 1, 1)
    });
  } else {
    setRendererSize(quality);
  }
}
applyRendererQuality();
let appRoot = app;
if (!appRoot) {
  console.warn('Domino Royal root container #app is missing; creating fallback root.');
  appRoot = document.createElement('div');
  appRoot.id = 'app';
  document.body.appendChild(appRoot);
}
appRoot.appendChild(renderer.domElement);
renderer.domElement.style.touchAction = 'none';

const scene = new THREE.Scene();
const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');
const LIGHT_INTENSITY_FACTOR = 1;
const dimIntensity = (value = 1) => value * LIGHT_INTENSITY_FACTOR;

const MODEL_SCALE = 0.75; // keep in lockstep with Snake & Ladder arena scale
const CAMERA_LAYOUT_SCALE = 1;
const DOMINO_AND_CHAIR_SHRINK_FACTOR = 1;
const LEGACY_TABLE_SIZE_REDUCTION_FACTOR = 1;
const TABLE_SHRINK_FACTOR = 1;
const TABLE_AND_CHAIR_SHRINK_FACTOR = 1;
const TABLE_SIZE_REDUCTION_FACTOR = 1;
const TABLE_RADIUS_SCALE = 0.78;
const TABLE_HEIGHT_SCALE = 1;
const TABLE_LEFT_RIGHT_SHRINK_FACTOR = 0.9;
const ARENA_GROWTH = 1.45;
const TABLE_RADIUS = 3.4 * MODEL_SCALE * TABLE_RADIUS_SCALE;
const BASE_TABLE_HEIGHT = 0.94 * MODEL_SCALE * TABLE_HEIGHT_SCALE;
const LEGACY_BASE_TABLE_HEIGHT = BASE_TABLE_HEIGHT;
const STOOL_SCALE =
  1.3 *
  1.3 *
  1.3 *
  LEGACY_TABLE_SIZE_REDUCTION_FACTOR;
const SEAT_WIDTH = 0.9 * MODEL_SCALE * STOOL_SCALE;
const SEAT_DEPTH = 0.95 * MODEL_SCALE * STOOL_SCALE;
const SEAT_THICKNESS = 0.09 * MODEL_SCALE * STOOL_SCALE;
const BACK_HEIGHT = 0.68 * MODEL_SCALE * STOOL_SCALE;
const BACK_THICKNESS = 0.08 * MODEL_SCALE * STOOL_SCALE;
const ARM_HEIGHT = 0.3 * MODEL_SCALE * STOOL_SCALE;
const ARM_THICKNESS = 0.125 * MODEL_SCALE * STOOL_SCALE;
const ARM_DEPTH = SEAT_DEPTH * 0.75;
const COLUMN_HEIGHT = 0.5 * MODEL_SCALE * STOOL_SCALE;
const BASE_THICKNESS = 0.08 * MODEL_SCALE * STOOL_SCALE;
const COLUMN_RADIUS_TOP = 0.2 * MODEL_SCALE;
const COLUMN_RADIUS_BOTTOM = 0.26 * MODEL_SCALE;
const BASE_RADIUS = 0.72 * MODEL_SCALE;
const FOOT_RING_RADIUS = 0.52 * MODEL_SCALE;
const FOOT_RING_TUBE = 0.04 * MODEL_SCALE;
const CHAIR_GAP = 0.03 * MODEL_SCALE; // move chairs inward, closer to the table for portrait framing
const CHAIR_OUTWARD_OFFSET = 0;
const CHAIR_RADIUS =
  TABLE_RADIUS + SEAT_DEPTH * 0.5 + CHAIR_GAP + CHAIR_OUTWARD_OFFSET;
const CHAIR_GLOBAL_PUSHBACK = 0.28 * MODEL_SCALE;
const SELF_BOTTOM_CHAIR_EXTRA_PUSHBACK = 0.52 * MODEL_SCALE;
const CHAIR_VISUAL_SCALE = 1.12;
const CHAIR_VERTICAL_DROP = 0.035 * MODEL_SCALE;
const CHAIR_BASE_HEIGHT = LEGACY_BASE_TABLE_HEIGHT - SEAT_THICKNESS * 1.1;
const STOOL_HEIGHT = CHAIR_BASE_HEIGHT + SEAT_THICKNESS;
const TABLE_HEIGHT_LIFT = 0.025 * MODEL_SCALE * TABLE_HEIGHT_SCALE;
const TABLE_HEIGHT = STOOL_HEIGHT + TABLE_HEIGHT_LIFT;
const CAMERA_REFERENCE_TABLE_RADIUS = TABLE_RADIUS;
const CAMERA_REFERENCE_TABLE_HEIGHT = TABLE_HEIGHT;
const HUMAN_SEAT_INDEX = 0;
// Logical local seat may differ from the portrait bottom seat in online rooms.
// Initialize before asynchronous chair/model setup can inspect it.
let human = HUMAN_SEAT_INDEX;
const CHAIR_SEAT_ANGLES = Object.freeze([
  THREE.MathUtils.degToRad(90),
  THREE.MathUtils.degToRad(0),
  THREE.MathUtils.degToRad(270),
  THREE.MathUtils.degToRad(180)
]);
const SIDE_TABLE_RADIUS_DELTA = TABLE_RADIUS * (1 - TABLE_LEFT_RIGHT_SHRINK_FACTOR);
const SIDE_PLAYER_TABLE_PULL_IN = 0.34 * MODEL_SCALE;
const CHAIR_SEAT_RADII = Object.freeze([
  CHAIR_RADIUS + CHAIR_GLOBAL_PUSHBACK + SELF_BOTTOM_CHAIR_EXTRA_PUSHBACK,
  CHAIR_RADIUS -
    SIDE_TABLE_RADIUS_DELTA +
    CHAIR_GLOBAL_PUSHBACK -
    SIDE_PLAYER_TABLE_PULL_IN,
  CHAIR_RADIUS + CHAIR_GLOBAL_PUSHBACK + 0.16 * MODEL_SCALE,
  CHAIR_RADIUS -
    SIDE_TABLE_RADIUS_DELTA +
    CHAIR_GLOBAL_PUSHBACK -
    SIDE_PLAYER_TABLE_PULL_IN
]);

const ARENA_WALL_HEIGHT = 3.6 * 1.3;
const ARENA_WALL_CENTER_Y = ARENA_WALL_HEIGHT / 2;
const ARENA_WALL_INNER_RADIUS = TABLE_RADIUS * ARENA_GROWTH * 2.4;
const CARPET_RADIUS = TABLE_RADIUS * ARENA_GROWTH * 2.2;
const FLOOR_RADIUS = TABLE_RADIUS * ARENA_GROWTH * 3.2;
const CAMERA_TARGET_LIFT = 0.08 * MODEL_SCALE;
const CAMERA_TARGET_EXTRA = 0.22 * MODEL_SCALE;
const CAMERA_FOV = 48;
const CAMERA_PORTRAIT_FOV = 28.5;
const CAMERA_PORTRAIT_MIN_HEIGHT = 740;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 5000;
const CAMERA_MIN_POLAR = 0.92;
const CAMERA_MAX_POLAR = 1.22;
const CAMERA_INITIAL_PHI = THREE.MathUtils.lerp(
  CAMERA_MIN_POLAR,
  CAMERA_MAX_POLAR,
  0.35
);
const CAMERA_BASE_RADIUS = CAMERA_REFERENCE_TABLE_RADIUS;
const CAMERA_MIN_RADIUS = CAMERA_BASE_RADIUS * 0.45;
const CAMERA_MAX_RADIUS = CAMERA_BASE_RADIUS * 3.2;
const CAMERA_DEFAULT_AZIMUTH =
  CHAIR_SEAT_ANGLES[HUMAN_SEAT_INDEX] ?? Math.PI / 2;
const CAMERA_LATERAL_OFFSET = {
  portrait: 0 * CAMERA_LAYOUT_SCALE,
  landscape: 0 * CAMERA_LAYOUT_SCALE
};
const CAMERA_REAR_OFFSET = {
  portrait: 0.18 * CAMERA_LAYOUT_SCALE,
  landscape: 0.46 * CAMERA_LAYOUT_SCALE
};
const CAMERA_HEIGHT_BOOST = {
  portrait: 2.38 * CAMERA_LAYOUT_SCALE,
  landscape: 0.96 * CAMERA_LAYOUT_SCALE
};
const CAMERA_PORTRAIT_LOOKDOWN_EXTRA = 0.01 * MODEL_SCALE;
const CAMERA_LOOK_YAW_LIMIT = THREE.MathUtils.degToRad(26);
const CAMERA_LOOK_YAW_DRAG_FACTOR = -0.0055;
const CAMERA_LOOK_PITCH_LIMIT = THREE.MathUtils.degToRad(16);
const CAMERA_LOOK_MIN_PITCH = -CAMERA_LOOK_PITCH_LIMIT;
const CAMERA_LOOK_PITCH_DRAG_FACTOR = -0.0038;
const CAMERA_LOOK_YAW_RECENTER_SPEED = 0.055;
const CAMERA_TARGET = new THREE.Vector3(
  0,
  CAMERA_REFERENCE_TABLE_HEIGHT +
    CAMERA_TARGET_LIFT +
    CAMERA_TARGET_EXTRA -
    CAMERA_PORTRAIT_LOOKDOWN_EXTRA,
  0
);
const CAMERA_TOPDOWN_RADIUS = CAMERA_REFERENCE_TABLE_RADIUS * 2.35;
let topDownRadius = CAMERA_TOPDOWN_RADIUS;
let topDownBadgeY = 0;
const CAMERA_TOPDOWN_MIN_RADIUS = CAMERA_REFERENCE_TABLE_RADIUS * 1.2;
const CAMERA_TOPDOWN_MAX_RADIUS = CAMERA_REFERENCE_TABLE_RADIUS * 3.6;
const CAMERA_TOPDOWN_MIN_POLAR = THREE.MathUtils.degToRad(2);
const CAMERA_TOPDOWN_MAX_POLAR = THREE.MathUtils.degToRad(18);
const CAMERA_TOPDOWN_ZOOM_WHEEL_FACTOR = 0.0014;
const CAMERA_TOPDOWN_ZOOM_PINCH_FACTOR = 0.01;
const CAMERA_3D_ZOOM_WHEEL_FACTOR = 0.0012;
const CAMERA_3D_ZOOM_PINCH_FACTOR = 0.0042;
const CAMERA_TOPDOWN_FRAMING = Object.freeze({
  portrait: { right: 0, forward: 0 },
  landscape: { right: 0, forward: 0 }
});
const CAMERA_TURN_FOCUS_LERP = 0.07;
const CAMERA_TURN_SEAT_WEIGHT = 0.46;
const CAMERA_TURN_SIDE_SEAT_EXTRA_WEIGHT = 0.14;
const CAMERA_TURN_SIDE_SEAT_SCREEN_OFFSET = 0.2 * MODEL_SCALE;
const CAMERA_DOMINO_FOCUS_HOLD_MS = 1250;
const TURN_ADVANCE_AFTER_PLACEMENT_MS = 1700;
const PASS_TURN_ADVANCE_DELAY_MS = 680;
const UP = new THREE.Vector3(0, 1, 0);
const USE_MINIMAL_STAGE = true;

const VIEW_MODES = Object.freeze({ threeD: '3d', twoD: '2d' });
let cameraViewMode = VIEW_MODES.threeD;
let portraitBoardWide = false;
let widenPortraitAfterGesture = false;
let hasDominoPointerContact = () => false;

function normalizeAvatarSource(src = '') {
  const trimmed = src.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('assets/')) {
    return `/${trimmed}`;
  }
  return trimmed;
}

const entryMode = (urlParams.get('entry') || '').toLowerCase();
const gameMode = (urlParams.get('mode') || 'local').toLowerCase();
const isVsAiMatch = gameMode === 'local';
const shouldRunHallwayEntry = !USE_MINIMAL_STAGE && entryMode === 'hallway';
const shouldShowSeatLabel = shouldRunHallwayEntry;

const accountId = (urlParams.get('accountId') || '').trim();
const telegramId = (
  urlParams.get('tgId') ||
  urlParams.get('telegramId') ||
  ''
).trim();
let seatAvatarPhoto = normalizeAvatarSource(urlParams.get('avatar') || '');
let seatAvatarUsername = (urlParams.get('username') || '').trim();
const telegramUser = window?.Telegram?.WebApp?.initDataUnsafe?.user;
if (!seatAvatarPhoto && telegramUser?.photo_url) {
  seatAvatarPhoto = normalizeAvatarSource(telegramUser.photo_url);
}
if (!seatAvatarUsername && telegramUser) {
  seatAvatarUsername = (
    telegramUser.username ||
    telegramUser.first_name ||
    telegramUser.last_name ||
    ''
  ).trim();
}
const lobbyAvatarFallback = (() => {
  try {
    return normalizeAvatarSource(localStorage.getItem('profilePhoto') || '');
  } catch (error) {
    console.warn('Unable to read lobby avatar fallback', error);
    return '';
  }
})();
const DEFAULT_AVATAR_EMOJI = '🌐';
const DEFAULT_SEAT_NAMES = ['You', 'Player 2', 'Player 3', 'Player 4'];
const FLAG_EMOJI_POOL = Array.isArray(window.FLAG_EMOJIS)
  ? window.FLAG_EMOJIS
  : [];
const aiAvatarMode = (urlParams.get('avatars') || 'flags').toLowerCase();
const selectedFlagAvatars = (urlParams.get('flags') || '')
  .split(',')
  .map((n) => Number.parseInt(n, 10))
  .filter(Number.isFinite)
  .map((idx) => FLAG_EMOJI_POOL[idx])
  .filter((flag) => typeof flag === 'string' && flag.trim().length);
const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function emojiToRegionCode(flag = '') {
  const chars = Array.from(flag);
  if (chars.length !== 2) return '';
  const codePoints = chars.map((c) => (c.codePointAt(0) ?? 0) - 0x1f1e6 + 65);
  if (codePoints.some((cp) => cp < 65 || cp > 90)) return '';
  return String.fromCharCode(codePoints[0], codePoints[1]);
}

function avatarToName(source = '') {
  if (!source) return '';
  if (
    !source.startsWith('/') &&
    !source.startsWith('http') &&
    !source.startsWith('data:')
  ) {
    const region = emojiToRegionCode(source.trim());
    if (region) {
      try {
        const display = regionNames?.of(region);
        if (display) return display;
      } catch {}
      return region;
    }
    return '';
  }
  const filename = source.split('/').pop() || '';
  const base = filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]/g, ' ')
    .trim();
  if (!base) return '';
  return base.replace(/\b\w/g, (c) => c.toUpperCase());
}

function pickFlagForSeat(index = 0) {
  if (aiAvatarMode === 'flags') {
    const explicit =
      selectedFlagAvatars[index] ?? selectedFlagAvatars[index - 1];
    if (explicit) return explicit;
  }
  if (FLAG_EMOJI_POOL.length) {
    const jitter = Math.abs((index + 1) * 13) % FLAG_EMOJI_POOL.length;
    return FLAG_EMOJI_POOL[jitter];
  }
  return DEFAULT_AVATAR_EMOJI;
}

function getSeatUsernames(count = N) {
  if (DOMINO_ONLINE_MODE && Array.isArray(DOMINO_ONLINE_MATCH?.players) && DOMINO_ONLINE_MATCH.players.length) {
    return Array.from({ length: count }, (_, idx) => {
      const player = DOMINO_ONLINE_MATCH.players[idx];
      if (idx === human && seatAvatarUsername) return seatAvatarUsername;
      return player?.name || DEFAULT_SEAT_NAMES[idx] || `Player ${idx + 1}`;
    });
  }
  const avatars = buildSeatAvatarSources(count);
  return avatars.map((avatar, idx) => {
    if (idx === HUMAN_SEAT_INDEX && seatAvatarUsername) {
      return seatAvatarUsername;
    }
    const derived = avatarToName(avatar);
    if (derived) return derived;
    return DEFAULT_SEAT_NAMES[idx] || `Player ${idx + 1}`;
  });
}

async function loadHumanProfileFromApi() {
  if ((!accountId && !telegramId) || !window?.fbApi?.getUserInfo) {
    if (!seatAvatarPhoto && lobbyAvatarFallback) {
      seatAvatarPhoto = lobbyAvatarFallback;
    }
    return null;
  }
  try {
    const user = await window.fbApi.getUserInfo({
      accountId,
      tgId: telegramId
    });
    if (user) {
      if (!seatAvatarPhoto) {
        seatAvatarPhoto = normalizeAvatarSource(user.photo_url || '');
      }
      if (!seatAvatarUsername) {
        seatAvatarUsername = (
          user.username ||
          user.first_name ||
          user.last_name ||
          ''
        ).trim();
      }
    }
  } catch (error) {
    console.warn('Failed to load Domino player profile', error);
  }
  if (!seatAvatarPhoto && lobbyAvatarFallback) {
    seatAvatarPhoto = lobbyAvatarFallback;
  }
  return { photo: seatAvatarPhoto, name: seatAvatarUsername };
}

function seatBasisForAngle(angle, radius = CHAIR_RADIUS) {
  const useAngle = Number.isFinite(angle) ? angle : CAMERA_DEFAULT_AZIMUTH;
  const useRadius = Number.isFinite(radius) ? radius : CHAIR_RADIUS;
  const position = new THREE.Vector3(
    Math.cos(useAngle) * useRadius,
    0,
    Math.sin(useAngle) * useRadius
  );
  const forward = position.clone();
  if (forward.lengthSq() > 0) {
    forward.multiplyScalar(-1 / forward.length());
  } else {
    forward.set(0, 0, -1);
  }
  const right = new THREE.Vector3().crossVectors(UP, forward).normalize();
  if (right.lengthSq() === 0) {
    right.set(1, 0, 0);
  }
  return { position, forward, right };
}

// Keep network turn order intact. Only the presentation rotates to put
// the local player at the touch rack, with a lone opponent opposite.
function visualSeat(index) {
  const slot = (index - human + N) % N;
  return N === 2 ? slot * 2 : slot;
}

function seatBasisForIndex(index = 0) {
  const safeIndex = Number.isFinite(index) ? index : 0;
  const angle =
    CHAIR_SEAT_ANGLES[safeIndex % CHAIR_SEAT_ANGLES.length] ??
    CAMERA_DEFAULT_AZIMUTH;
  const radius =
    CHAIR_SEAT_RADII[safeIndex % CHAIR_SEAT_RADII.length] ?? CHAIR_RADIUS;
  return seatBasisForAngle(angle, radius);
}

const camera = new THREE.PerspectiveCamera(
  CAMERA_FOV,
  1,
  CAMERA_NEAR,
  CAMERA_FAR
);
function fitCamera() {
  const vv = window.visualViewport;
  const w = vv ? vv.width : innerWidth;
  const h = vv ? vv.height : innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  applyRendererQuality();
}
fitCamera();

const controls = new OrbitControls(camera, renderer.domElement);
// Our gesture handler owns capture. Keep OrbitControls for its camera
// constraints without having a second listener capture the same finger.
controls.enabled = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enableZoom = false;
controls.zoomSpeed = 0;
controls.enablePan = false;
controls.panSpeed = 0;
controls.screenSpacePanning = false;
controls.enableRotate = false;
controls.minDistance = CAMERA_MIN_RADIUS;
controls.maxDistance = CAMERA_MAX_RADIUS;
controls.minPolarAngle = CAMERA_MIN_POLAR;
controls.maxPolarAngle = CAMERA_MAX_POLAR;
controls.touches.ONE = THREE.TOUCH.NONE;
controls.touches.TWO = THREE.TOUCH.NONE;
controls.touches.THREE = THREE.TOUCH.NONE;
controls.mouseButtons.LEFT = THREE.MOUSE.NONE;
controls.mouseButtons.MIDDLE = THREE.MOUSE.NONE;
controls.mouseButtons.RIGHT = THREE.MOUSE.NONE;
controls.target.copy(CAMERA_TARGET);
const turnFocusTarget = controls.target.clone();
const turnSeatTarget = new THREE.Vector3();
const turnDominoTarget = new THREE.Vector3();
let turnDominoFocusUntil = 0;

let cameraHasUserControl = false;
let cameraLookYaw = 0;
let cameraLookPitch = 0;
const seatedCameraLockedPosition = new THREE.Vector3();
controls.addEventListener('start', () => {
  cameraHasUserControl = true;
});
renderer.domElement.addEventListener(
  'wheel',
  (event) => {
    if (cameraViewMode === VIEW_MODES.twoD) {
      event.preventDefault();
      const zoomScale = 1 + event.deltaY * CAMERA_TOPDOWN_ZOOM_WHEEL_FACTOR;
      const boundedZoom = THREE.MathUtils.clamp(zoomScale, 0.86, 1.16);
      applyCameraZoomScale(boundedZoom);
      return;
    }

    if (cameraViewMode === VIEW_MODES.threeD) {
      event.preventDefault();
      const zoomScale = 1 + event.deltaY * CAMERA_3D_ZOOM_WHEEL_FACTOR;
      const boundedZoom = THREE.MathUtils.clamp(zoomScale, 0.88, 1.14);
      applyCameraZoomScale(boundedZoom);
      cameraHasUserControl = false;
      return;
    }
    cameraHasUserControl = true;
  },
  { passive: false }
);

function applyCameraZoomScale(zoomScale = 1) {
  if (!Number.isFinite(zoomScale) || zoomScale <= 0) {
    return;
  }
  const activeTarget = getActiveCameraTarget();
  const nextPosition = activeTarget
    .clone()
    .add(camera.position.clone().sub(activeTarget).multiplyScalar(zoomScale));
  camera.position.copy(clampCameraPosition(nextPosition, activeTarget));
  if (cameraViewMode === VIEW_MODES.threeD) seatedCameraLockedPosition.copy(camera.position);
  controls.target.copy(activeTarget);
  turnFocusTarget.copy(activeTarget);
  controls.update();
}

function applyTopDownZoomFromPinch(deltaDistance = 0) {
  if (cameraViewMode !== VIEW_MODES.twoD || !Number.isFinite(deltaDistance)) {
    return;
  }
  const zoomScale = 1 - deltaDistance * CAMERA_TOPDOWN_ZOOM_PINCH_FACTOR;
  const boundedZoom = THREE.MathUtils.clamp(zoomScale, 0.85, 1.15);
  applyCameraZoomScale(boundedZoom);
}

function applyThreeDZoomFromPinch(deltaDistance = 0) {
  if (cameraViewMode !== VIEW_MODES.threeD || !Number.isFinite(deltaDistance)) {
    return;
  }
  const zoomScale = 1 - deltaDistance * CAMERA_3D_ZOOM_PINCH_FACTOR;
  const boundedZoom = THREE.MathUtils.clamp(zoomScale, 0.9, 1.12);
  applyCameraZoomScale(boundedZoom);
  cameraHasUserControl = false;
}

function getViewportMetrics() {
  const dom = renderer.domElement;
  const width = dom?.clientWidth || window.innerWidth || 1;
  const height = dom?.clientHeight || window.innerHeight || 1;
  const isPortrait = height >= width;
  return { width, height, isPortrait };
}

function computeDesiredCameraPosition(allowPortraitLens = true) {
  const { isPortrait, height } = getViewportMetrics();

  const seat = seatBasisForIndex(HUMAN_SEAT_INDEX);
  const seatHeight = CHAIR_BASE_HEIGHT + SEAT_THICKNESS;
  const seatAnchor = seat.position.clone();
  seatAnchor.y = seatHeight;

  const retreat = isPortrait
    ? CAMERA_REAR_OFFSET.portrait
    : CAMERA_REAR_OFFSET.landscape;
  const lateral = isPortrait
    ? CAMERA_LATERAL_OFFSET.portrait
    : CAMERA_LATERAL_OFFSET.landscape;
  const elevation = isPortrait
    ? CAMERA_HEIGHT_BOOST.portrait
    : CAMERA_HEIGHT_BOOST.landscape;

  const desiredPosition = seatAnchor
    .clone()
    .addScaledVector(seat.forward, -retreat)
    .addScaledVector(seat.right, lateral);
  desiredPosition.y = seatHeight + elevation;
  if (createTablePlayers && isPortrait) {
    // A seven-tile rack needs more width on tall phones. Moving back and
    // up together keeps its near edge and the far chair inside the frustum.
    const extra = THREE.MathUtils.clamp((0.47 - camera.aspect) * 4, 0, 0.55);
    const perspective = allowPortraitLens && !portraitBoardWide && height >= CAMERA_PORTRAIT_MIN_HEIGHT;
    desiredPosition.addScaledVector(seat.forward, -0.75 - extra - (perspective ? 2 : 0));
    desiredPosition.y += 0.36 + extra * 0.45 + (perspective ? 0.60 : 0);
  } else if (createTablePlayers) {
    // Keep the upright touch rack below the chain after a rotation.
    desiredPosition.addScaledVector(seat.forward, -0.23);
    desiredPosition.y = seatHeight + 2.74;
  }
  return desiredPosition;
}

function getTopDownFramingOffset() {
  const { isPortrait } = getViewportMetrics();
  const framing = isPortrait
    ? CAMERA_TOPDOWN_FRAMING.portrait
    : CAMERA_TOPDOWN_FRAMING.landscape;
  const { right = 0, forward = 0 } = framing || {};
  return new THREE.Vector3(right, 0, forward);
}

function getActiveCameraTarget() {
  if (cameraViewMode === VIEW_MODES.twoD) {
    return CAMERA_TARGET.clone().add(getTopDownFramingOffset());
  }
  return CAMERA_TARGET.clone();
}

function fitTopDownCamera() {
  if (camera.view?.enabled) camera.clearViewOffset();
  if (cameraViewMode !== VIEW_MODES.twoD) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const rail = document.getElementById('railControls')?.getBoundingClientRect();
  const status = document.getElementById('status')?.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const top = Math.max(0, (status?.bottom ?? rect.top) - rect.top) + 8;
  const bottom = Math.min(rect.height, (rail?.top ?? rect.bottom) - rect.top) - 8;
  if (bottom <= top) return;
  topDownBadgeY = rect.top + top + 34;

  // Keep both end markers and the *whole* local rack in view. Use the
  // largest tile size so the camera stays still while drawing or playing.
  const rack = computeHandSlotPosition(human, 0, 1);
  const extent = rack.z + DOMINO_LENGTH * topDownRackScale(1) / 2;
  const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  topDownRadius = Math.max(
    CAMERA_TOPDOWN_RADIUS,
    CLOTH_RADIUS * rect.height / (rect.width * slope),
    extent * rect.height / ((bottom - top) * slope)
  );
  // Offset the projection, keeping the aim and pointer rays on the table.
  const offset = (rect.height - top - bottom) / 2;
  camera.setViewOffset(rect.width, rect.height, 0, offset, rect.width, rect.height);
}

function computeTopDownCameraPosition(target = CAMERA_TARGET) {
  return target.clone().add(new THREE.Vector3(0, topDownRadius, 0.0001));
}

function getActiveCameraConstraints() {
  if (cameraViewMode === VIEW_MODES.twoD) {
    return {
      minPolar: CAMERA_TOPDOWN_MIN_POLAR,
      maxPolar: CAMERA_TOPDOWN_MAX_POLAR,
      minRadius: CAMERA_TOPDOWN_MIN_RADIUS,
      maxRadius: Math.max(CAMERA_TOPDOWN_MAX_RADIUS, topDownRadius)
    };
  }

  return {
    minPolar: CAMERA_MIN_POLAR,
    maxPolar: CAMERA_MAX_POLAR,
    minRadius: CAMERA_MIN_RADIUS,
    maxRadius: CAMERA_MAX_RADIUS
  };
}

function getDesiredCameraPosition(target = getActiveCameraTarget()) {
  if (cameraViewMode === VIEW_MODES.twoD) {
    return computeTopDownCameraPosition(target);
  }
  return computeDesiredCameraPosition();
}

function getSeatedCameraLockedPosition(allowPortraitLens = true) {
  const target = getActiveCameraTarget();
  const desiredPosition = computeDesiredCameraPosition(allowPortraitLens);
  return clampCameraPosition(desiredPosition, target);
}

function applySeatedCameraLookAtTarget(target = turnFocusTarget) {
  if (cameraViewMode !== VIEW_MODES.threeD) {
    return;
  }
  if (seatedCameraLockedPosition.lengthSq() === 0) {
    seatedCameraLockedPosition.copy(getSeatedCameraLockedPosition());
  }
  camera.position.copy(seatedCameraLockedPosition);
  controls.target.copy(target);
  camera.lookAt(target);
}

function applyCameraConstraints() {
  const { minPolar, maxPolar, minRadius, maxRadius } =
    getActiveCameraConstraints();
  controls.minPolarAngle = minPolar;
  controls.maxPolarAngle = maxPolar;
  controls.minDistance = minRadius;
  controls.maxDistance = maxRadius;
  controls.enableRotate = false;
}

function clampCameraPosition(position, target = getActiveCameraTarget()) {
  const { minPolar, maxPolar, minRadius, maxRadius } =
    getActiveCameraConstraints();
  const offset = position.clone().sub(target);
  const spherical = new THREE.Spherical().setFromVector3(offset);
  if (!Number.isFinite(spherical.radius) || spherical.radius <= 0) {
    spherical.radius = minRadius;
    spherical.theta = CAMERA_DEFAULT_AZIMUTH;
    spherical.phi = THREE.MathUtils.clamp(
      CAMERA_INITIAL_PHI,
      minPolar,
      maxPolar
    );
  }
  spherical.radius = THREE.MathUtils.clamp(
    spherical.radius,
    minRadius,
    maxRadius
  );
  spherical.phi = THREE.MathUtils.clamp(spherical.phi, minPolar, maxPolar);
  const clampedOffset = new THREE.Vector3().setFromSpherical(spherical);
  return target.clone().add(clampedOffset);
}

function positionCameraForViewport({ force = false } = {}) {
  const { isPortrait, height } = getViewportMetrics();
  camera.fov = createTablePlayers && !portraitBoardWide && cameraViewMode === VIEW_MODES.threeD && isPortrait &&
    height >= CAMERA_PORTRAIT_MIN_HEIGHT ? CAMERA_PORTRAIT_FOV : CAMERA_FOV;
  fitCamera();
  fitTopDownCamera();
  applyCameraConstraints();
  const target = getActiveCameraTarget();
  const desiredPosition = getDesiredCameraPosition(target);
  const clampedDesired = clampCameraPosition(desiredPosition, target);
  if (cameraViewMode === VIEW_MODES.threeD) {
    if (force || seatedCameraLockedPosition.lengthSq() === 0) {
      seatedCameraLockedPosition.copy(clampedDesired);
    }
    camera.position.copy(seatedCameraLockedPosition);
    if (force) {
      cameraHasUserControl = false;
    }
    controls.target.copy(target);
    turnFocusTarget.copy(target);
    camera.lookAt(target);
    return;
  }

  if (!cameraHasUserControl || force) {
    camera.position.copy(clampedDesired);
    if (force) {
      cameraHasUserControl = false;
    }
  } else {
    camera.position.copy(clampCameraPosition(camera.position, target));
  }

  controls.target.copy(target);
  turnFocusTarget.copy(target);
  controls.update();
}

function getTurnSeatTarget(index, target, allowPortraitLens = true) {
  const focusSeat = seatBasisForIndex(visualSeat(index));
  const focusCenter = getActiveCameraTarget();
  const isSideSeat = Math.abs(focusSeat.position.x) > Math.abs(focusSeat.position.z);
  // Stay near the centre on the local turn so the opposite face remains
  // visible. The old large downward tilt only framed the table and chair.
  const seatWeight = createTablePlayers
    ? (isSideSeat ? 0.69 : 0.115)
    : CAMERA_TURN_SEAT_WEIGHT + (isSideSeat ? CAMERA_TURN_SIDE_SEAT_EXTRA_WEIGHT : 0);
  target.copy(focusCenter).lerp(focusSeat.position, seatWeight);
  if (isSideSeat) {
    target.x +=
      Math.sign(focusSeat.position.x || 0) * CAMERA_TURN_SIDE_SEAT_SCREEN_OFFSET;
  }
  target.y = TABLE_HEIGHT + CAMERA_TARGET_LIFT + CAMERA_TARGET_EXTRA * 0.5 +
    (allowPortraitLens && camera.fov === CAMERA_PORTRAIT_FOV ? 0.30 : 0);
  return target;
}

function updateTurnCameraFocus() {
  if (widenPortraitAfterGesture) applyQueuedPortraitWidening();
  if (cameraHasUserControl || cameraViewMode === VIEW_MODES.twoD) return;

  if (!Number.isInteger(current)) {
    turnFocusTarget.copy(getActiveCameraTarget());
    controls.target.lerp(turnFocusTarget, CAMERA_TURN_FOCUS_LERP);
    applySeatedCameraLookAtTarget(controls.target);
    return;
  }

  getTurnSeatTarget(current, turnSeatTarget);
  const now = performance.now();
  if (now < turnDominoFocusUntil) {
    turnFocusTarget.copy(turnDominoTarget);
  } else {
    turnFocusTarget.copy(turnSeatTarget);
  }

  if (cameraViewMode === VIEW_MODES.threeD && Math.abs(cameraLookYaw) > 0.0001) {
    const toTarget = turnFocusTarget.clone().sub(camera.position);
    const horizontalLength = Math.hypot(toTarget.x, toTarget.z);
    if (horizontalLength > 0.0001) {
      const lateral = new THREE.Vector3(toTarget.z, 0, -toTarget.x).normalize();
      const yawOffset = Math.tan(cameraLookYaw) * horizontalLength;
      turnFocusTarget.addScaledVector(lateral, yawOffset);
    }
  }

  if (cameraViewMode === VIEW_MODES.threeD && Math.abs(cameraLookPitch) > 0.0001) {
    const toTarget = turnFocusTarget.clone().sub(camera.position);
    const distance = toTarget.length();
    if (distance > 0.0001) {
      const pitchOffset = Math.tan(cameraLookPitch) * distance;
      turnFocusTarget.y += pitchOffset;
    }
  }

  controls.target.lerp(turnFocusTarget, CAMERA_TURN_FOCUS_LERP);
  applySeatedCameraLookAtTarget(controls.target);
}

function enforceSeatedCameraLock() {
  if (
    cameraViewMode === VIEW_MODES.twoD ||
    entrySequenceActive ||
    isGameShuttingDown
  ) {
    return;
  }
  if (seatedCameraLockedPosition.lengthSq() === 0) {
    seatedCameraLockedPosition.copy(getSeatedCameraLockedPosition());
  }
  camera.position.copy(seatedCameraLockedPosition);
  camera.lookAt(controls.target);
}

function queueDominoCameraFocus(segment) {
  if (!segment) {
    return;
  }
  if (segment.mesh) {
    segment.mesh.getWorldPosition(turnDominoTarget);
  } else {
    turnDominoTarget.set(segment.x ?? 0, TABLE_HEIGHT, segment.z ?? 0);
  }
  turnDominoTarget.y = TABLE_HEIGHT + CAMERA_TARGET_LIFT;
  turnDominoFocusUntil = performance.now() + CAMERA_DOMINO_FOCUS_HOLD_MS;
}

function updateViewToggleLabel() {
  const isTopDown = cameraViewMode === VIEW_MODES.twoD;
  if (viewToggle) {
    viewToggle.textContent = isTopDown ? '3D' : '2D';
    viewToggle.setAttribute('aria-pressed', isTopDown ? 'true' : 'false');
    const nextLabel = isTopDown ? 'Switch to 3D view' : 'Switch to 2D view';
    viewToggle.setAttribute('aria-label', nextLabel);
    viewToggle.title = nextLabel;
  }
}

function setCameraViewMode(mode = VIEW_MODES.threeD) {
  if (!Object.values(VIEW_MODES).includes(mode)) return;
  if (mode === cameraViewMode) return;

  resetDominoGesture();
  cameraViewMode = mode;
  cameraHasUserControl = false;
  cameraLookYaw = 0;
  cameraLookPitch = 0;
  positionCameraForViewport({ force: true });
  updateViewToggleLabel();
  renderHands();
  labelDominoEnds();
}

function handleCameraLookDrag(deltaX = 0, deltaY = 0) {
  if (cameraViewMode !== VIEW_MODES.threeD) {
    return;
  }
  cameraHasUserControl = false;
  cameraLookYaw = THREE.MathUtils.clamp(
    cameraLookYaw + deltaX * CAMERA_LOOK_YAW_DRAG_FACTOR,
    -CAMERA_LOOK_YAW_LIMIT,
    CAMERA_LOOK_YAW_LIMIT
  );
  cameraLookPitch = THREE.MathUtils.clamp(
    cameraLookPitch + deltaY * CAMERA_LOOK_PITCH_DRAG_FACTOR,
    CAMERA_LOOK_MIN_PITCH,
    CAMERA_LOOK_PITCH_LIMIT
  );
}

function updateCameraLookRecentering() {
  if (cameraViewMode !== VIEW_MODES.threeD) {
    cameraLookYaw = 0;
    cameraLookPitch = 0;
    return;
  }
}

function isLandscapeViewport() {
  const { width, height } = getViewportMetrics();
  return width > height;
}

function toggleCameraViewMode() {
  const next =
    cameraViewMode === VIEW_MODES.twoD ? VIEW_MODES.threeD : VIEW_MODES.twoD;
  setCameraViewMode(next);
}

/* ---------- Lights ---------- */
const ambient = new THREE.AmbientLight(0xffffff, 0.35);
scene.add(ambient);
const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
keyLight.position.set(6, 8, 5);
keyLight.castShadow = true;
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xffffff, 0.65);
fillLight.position.set(-5, 5.5, 3);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight(0xffffff, 0.9);
rimLight.position.set(0, 6, -6);
scene.add(rimLight);
const spot = new THREE.SpotLight(
  0xffffff,
  0.8,
  TABLE_RADIUS * 10,
  Math.PI / 3,
  0.38,
  1
);
spot.position.set(0, 4.2, 4.6);
scene.add(spot);
const spotTarget = new THREE.Object3D();
scene.add(spotTarget);
spot.target = spotTarget;

const getPoolCarpetTextures = (() => {
  let cache = null;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const prng = (seed) => {
    let value = seed >>> 0;
    return () => {
      value = (value * 1664525 + 1013904223) % 4294967296;
      return value / 4294967296;
    };
  };
  const drawRoundedRect = (ctx, x, y, w, h, r) => {
    const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  };
  return (renderer) => {
    if (cache) return cache;
    if (typeof document === 'undefined') {
      cache = { map: null, bump: null };
      return cache;
    }
    const size = getAdaptiveTextureSize(
      MURLAN_3D_ASSET_RESOLUTION.tableClothTextureSize
    );
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Match Pool Royale's crimson carpet palette.
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, '#7c242f');
    gradient.addColorStop(1, '#9d3642');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const rand = prng(987654321);
    const image = ctx.getImageData(0, 0, size, size);
    const data = image.data;
    const baseColor = { r: 112, g: 28, b: 34 };
    const highlightColor = { r: 196, g: 72, b: 82 };
    const toChannel = (component) => Math.round(clamp01(component / 255) * 255);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const fiber =
          (Math.sin((x / size) * Math.PI * 14) +
            Math.cos((y / size) * Math.PI * 16)) *
          0.08;
        const grain = (rand() - 0.5) * 0.12;
        const shade = clamp01(0.55 + fiber * 0.75 + grain * 0.6);
        const r = baseColor.r + (highlightColor.r - baseColor.r) * shade;
        const g = baseColor.g + (highlightColor.g - baseColor.g) * shade;
        const b = baseColor.b + (highlightColor.b - baseColor.b) * shade;
        data[idx] = toChannel(r);
        data[idx + 1] = toChannel(g);
        data[idx + 2] = toChannel(b);
      }
    }
    ctx.putImageData(image, 0, 0);

    ctx.globalAlpha = 0.04;
    ctx.fillStyle = '#4f1119';
    for (let row = 0; row < size; row += 3) {
      ctx.fillRect(0, row, size, 1);
    }
    ctx.globalAlpha = 1;

    const insetRatio = 0.055;
    const stripeInset = size * insetRatio;
    const stripeRadius = size * 0.08;
    const stripeWidth = size * 0.012;
    ctx.lineWidth = stripeWidth;
    ctx.strokeStyle = '#f2b7b4';
    ctx.shadowColor = 'rgba(80,20,30,0.18)';
    ctx.shadowBlur = stripeWidth * 0.8;
    drawRoundedRect(
      ctx,
      stripeInset,
      stripeInset,
      size - stripeInset * 2,
      size - stripeInset * 2,
      stripeRadius
    );
    ctx.stroke();
    ctx.shadowBlur = 0;

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 8;
    texture.minFilter = THREE.LinearMipMapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.colorSpace = THREE.SRGBColorSpace;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = bumpCanvas.height = size;
    const bumpCtx = bumpCanvas.getContext('2d');
    bumpCtx.drawImage(canvas, 0, 0);
    const bumpImage = bumpCtx.getImageData(0, 0, size, size);
    const bumpData = bumpImage.data;
    const bumpRand = prng(246813579);
    for (let i = 0; i < bumpData.length; i += 4) {
      const r = bumpData[i];
      const g = bumpData[i + 1];
      const b = bumpData[i + 2];
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const noise = (bumpRand() - 0.5) * 0.16;
      const v = clamp01(0.62 + lum * 0.28 + noise);
      const value = Math.floor(v * 255);
      bumpData[i] = bumpData[i + 1] = bumpData[i + 2] = value;
    }
    bumpCtx.putImageData(bumpImage, 0, 0);

    const bump = new THREE.CanvasTexture(bumpCanvas);
    bump.wrapS = bump.wrapT = THREE.ClampToEdgeWrapping;
    bump.anisotropy = Math.min(texture.anisotropy ?? 4, 6);
    bump.minFilter = THREE.LinearMipMapLinearFilter;
    bump.magFilter = THREE.LinearFilter;
    bump.generateMipmaps = true;

    cache = { map: texture, bump };
    return cache;
  };
})();

const CHAIR_CLOTH_REPEAT = 12;
const DEFAULT_CHAIR_THEME = Object.freeze({
  id: 'crimsonVelvet',
  label: 'Crimson Velvet',
  seatColor: '#8b1538',
  legColor: '#1f1f1f',
  highlight: '#d35a7a'
});

const POLYHAVEN_THUMB = (id) =>
  `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=512&height=512`;

const MURLAN_BASE_STOOL_THEMES = [
  {
    id: 'ruby',
    label: 'Ruby',
    seatColor: '#8b0000',
    legColor: '#1f1f1f',
    price: 0,
    description: 'Default ruby cushions with noir legs.'
  },
  {
    id: 'slate',
    label: 'Slate',
    seatColor: '#374151',
    legColor: '#0f172a',
    price: 210,
    description: 'Slate seats with midnight legs.'
  },
  {
    id: 'teal',
    label: 'Teal',
    seatColor: '#0f766e',
    legColor: '#082f2a',
    price: 230,
    description: 'Teal cushions with deep green support.'
  },
  {
    id: 'amber',
    label: 'Amber',
    seatColor: '#b45309',
    legColor: '#2f2410',
    price: 250,
    description: 'Amber seats with rich brown legs.'
  },
  {
    id: 'violet',
    label: 'Violet',
    seatColor: '#7c3aed',
    legColor: '#2b1059',
    price: 270,
    description: 'Violet cushions with twilight framing.'
  },
  {
    id: 'frost',
    label: 'Ice',
    seatColor: '#1f2937',
    legColor: '#0f172a',
    price: 290,
    description: 'Frosted charcoal seats with dark legs.'
  },
  {
    id: 'leather',
    label: 'Leather',
    seatColor: '#6a4a32',
    legColor: '#1a1410',
    price: 320,
    description: 'Leather-wrapped seats with dark studio legs.'
  }
];

const MURLAN_POLYHAVEN_CHAIR_THEMES = [
  {
    id: 'ArmChair_01',
    label: 'Arm Chair 01',
    source: 'polyhaven',
    assetId: 'ArmChair_01'
  },
  {
    id: 'BarberShopChair_01',
    label: 'Barber Shop Chair 01',
    source: 'polyhaven',
    assetId: 'BarberShopChair_01'
  },
  {
    id: 'GreenChair_01',
    label: 'Green Chair 01',
    source: 'polyhaven',
    assetId: 'GreenChair_01'
  },
  {
    id: 'SchoolChair_01',
    label: 'School Chair 01',
    source: 'polyhaven',
    assetId: 'SchoolChair_01'
  },
  {
    id: 'dining_chair_02',
    label: 'Dining Chair 02',
    source: 'polyhaven',
    assetId: 'dining_chair_02'
  },
  {
    id: 'gallinera_chair',
    label: 'Gallinera Chair',
    source: 'polyhaven',
    assetId: 'gallinera_chair'
  },
  {
    id: 'mid_century_lounge_chair',
    label: 'Mid-Century Lounge',
    source: 'polyhaven',
    assetId: 'mid_century_lounge_chair'
  },
  {
    id: 'modern_arm_chair_01',
    label: 'Modern Arm Chair',
    source: 'polyhaven',
    assetId: 'modern_arm_chair_01'
  },
  {
    id: 'painted_wooden_chair_01',
    label: 'Painted Wooden Chair 01',
    source: 'polyhaven',
    assetId: 'painted_wooden_chair_01'
  },
  {
    id: 'painted_wooden_chair_02',
    label: 'Painted Wooden Chair 02',
    source: 'polyhaven',
    assetId: 'painted_wooden_chair_02'
  },
  {
    id: 'plastic_monobloc_chair_01',
    label: 'Plastic Monobloc Chair',
    source: 'polyhaven',
    assetId: 'plastic_monobloc_chair_01'
  },
  {
    id: 'wheelchair_01',
    label: 'Wheelchair 01',
    source: 'polyhaven',
    assetId: 'wheelchair_01'
  }
].map((option, index) => ({
  ...option,
  thumbnail: POLYHAVEN_THUMB(option.assetId),
  price: 520 + index * 35,
  description: `${option.label} with preserved original materials.`,
  preserveMaterials: true
}));

const MURLAN_STOOL_THEMES = Object.freeze([
  ...MURLAN_BASE_STOOL_THEMES,
  ...MURLAN_POLYHAVEN_CHAIR_THEMES
]);

const MURLAN_TABLE_THEMES = Object.freeze(
  [
    {
      id: 'murlan-default',
      label: 'Octagon Table',
      source: 'procedural',
      assetId: null,
      price: 0,
      thumbnail: POLYHAVEN_THUMB('CoffeeTable_01'),
      description:
        'Shared Battle Royale octagon table baseline used across Chess, Ludo, Texas, and Domino.'
    },
    { id: 'CoffeeTable_01', label: 'Coffee Table 01' },
    { id: 'chinese_tea_table', label: 'Chinese Tea Table' },
    { id: 'coffee_table_round_01', label: 'Coffee Table Round 01' },
    { id: 'gothic_coffee_table', label: 'Gothic Coffee Table' },
    { id: 'industrial_coffee_table', label: 'Industrial Coffee Table' },
    { id: 'modern_coffee_table_01', label: 'Modern Coffee Table 01' },
    { id: 'modern_coffee_table_02', label: 'Modern Coffee Table 02' },
    { id: 'round_wooden_table_02', label: 'Round Wooden Table 02' },
    { id: 'side_table_tall_01', label: 'Side Table Tall 01' }
  ].map((option, index) => {
    const source = option.source || 'polyhaven';
    const rotationY =
      source === 'polyhaven'
        ? (option.rotationY ?? -Math.PI / 12)
        : (option.rotationY ?? 0);
    return {
      ...option,
      assetId: source === 'polyhaven' ? option.assetId || option.id : null,
      source,
      rotationY,
      thumbnail: option.thumbnail || POLYHAVEN_THUMB(option.id),
      price: option.price ?? 980 + index * 40,
      preserveMaterials: option.preserveMaterials ?? source === 'polyhaven',
      description:
        option.description ||
        `${option.label} with preserved Poly Haven materials.`
    };
  })
);

const CHAIR_THEME_OPTIONS = Object.freeze(
  MURLAN_STOOL_THEMES.map((theme, idx) => ({
    ...theme,
    seatColor:
      theme.seatColor || theme.baseColor || DEFAULT_CHAIR_THEME.seatColor,
    legColor: theme.legColor || '#1f1f1f',
    highlight:
      theme.highlight ||
      theme.accentColor ||
      adjustHexColor(theme.seatColor || DEFAULT_CHAIR_THEME.seatColor, 0.22),
    idx
  }))
);

const CHAIR_MODEL_URLS = Object.freeze([]);
const polyhavenModelCache = new Map();
const polyhavenFilesManifestCache = new Map();
const DRACO_DECODER_PATH = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';
const BASIS_TRANSCODER_PATH = 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/libs/basis/';
let sharedKtx2Loader = null;
let hasDetectedKtx2Support = false;

function ensureKtx2SupportDetection() {
  if (!sharedKtx2Loader || hasDetectedKtx2Support || !renderer) return;
  try {
    sharedKtx2Loader.detectSupport(renderer);
    hasDetectedKtx2Support = true;
  } catch (error) {
    console.warn('KTX2 support detection failed for Domino Royal', error);
  }
}

function createConfiguredGltfLoader(manager = null) {
  const loader = manager ? new GLTFLoader(manager) : new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_DECODER_PATH);
  loader.setCrossOrigin('anonymous');
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);

  if (!sharedKtx2Loader) {
    sharedKtx2Loader = new KTX2Loader();
    sharedKtx2Loader.setTranscoderPath(BASIS_TRANSCODER_PATH);
  }
  ensureKtx2SupportDetection();
  loader.setKTX2Loader(sharedKtx2Loader);
  return loader;
}

async function getPolyhavenFilesManifest(assetId) {
  if (!assetId) return null;
  const key = String(assetId).toLowerCase();
  if (polyhavenFilesManifestCache.has(key)) {
    return polyhavenFilesManifestCache.get(key);
  }
  const promise = (async () => {
    try {
      const response = await fetch(`https://api.polyhaven.com/files/${assetId}`, {
        mode: 'cors',
        credentials: 'omit'
      });
      if (!response.ok) {
        throw new Error(`Poly Haven files API ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.warn('Failed to load Poly Haven file manifest', assetId, error);
      return null;
    }
  })();
  polyhavenFilesManifestCache.set(key, promise);
  return promise;
}

function extractPolyhavenIncludeUrlMap(manifest, resolution = '2k') {
  const include = manifest?.gltf?.[resolution]?.gltf?.include;
  if (!include || typeof include !== 'object') return null;
  const map = new Map();
  Object.entries(include).forEach(([relativePath, entry]) => {
    if (!relativePath || typeof relativePath !== 'string') return;
    const fileUrl = entry?.url;
    if (!fileUrl || typeof fileUrl !== 'string') return;
    map.set(relativePath, fileUrl);
    map.set(relativePath.replace(/^\.\//, ''), fileUrl);
    map.set(relativePath.split('/').pop() || relativePath, fileUrl);
  });
  return map;
}

function buildPolyhavenManifestCandidates(
  manifest,
  resolutionOrder = ['2k', '1k']
) {
  if (!manifest?.gltf || typeof manifest.gltf !== 'object') return [];
  const availableResolutions = Object.keys(manifest.gltf);
  const orderedResolutions = Array.from(
    new Set([...resolutionOrder, ...availableResolutions])
  );
  return orderedResolutions
    .map((resolution) => {
      const url = manifest?.gltf?.[resolution]?.gltf?.url;
      if (!url || typeof url !== 'string') return null;
      return {
        url,
        resolution: String(resolution).toLowerCase(),
        includeUrlMap: extractPolyhavenIncludeUrlMap(manifest, resolution)
      };
    })
    .filter(Boolean);
}

function applySRGBColorSpace(texture) {
  if (!texture) return;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
}

function normalizePbrTexture(texture, { isColor = false, maxAnisotropy = 1 } = {}) {
  if (!texture) return;
  if (isColor) {
    applySRGBColorSpace(texture);
  }
  texture.anisotropy = Math.max(texture.anisotropy ?? 1, maxAnisotropy);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
}

function normalizeMaterialTextures(material, maxAnisotropy = 1) {
  if (!material) return;
  normalizePbrTexture(material.map, {
    isColor: true,
    maxAnisotropy
  });
  normalizePbrTexture(material.emissiveMap, {
    isColor: true,
    maxAnisotropy
  });
  normalizePbrTexture(material.normalMap, { maxAnisotropy });
  normalizePbrTexture(material.roughnessMap, { maxAnisotropy });
  normalizePbrTexture(material.metalnessMap, { maxAnisotropy });
  normalizePbrTexture(material.aoMap, { maxAnisotropy });
}

function getRendererAnisotropyCap() {
  return renderer?.capabilities?.getMaxAnisotropy?.() ?? 8;
}

function getRendererTextureSizeCap() {
  return renderer?.capabilities?.maxTextureSize ?? 8192;
}

function prepareLoadedModel(model, { preserveGltfTextureMapping = false } = {}) {
  if (!model) return;
  const maxAnisotropy = getRendererAnisotropyCap();
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      if (preserveGltfTextureMapping) {
        normalizePbrTexture(mat.map, {
          isColor: true,
          maxAnisotropy
        });
        normalizePbrTexture(mat.emissiveMap, {
          isColor: true,
          maxAnisotropy
        });
        normalizePbrTexture(mat.normalMap, { maxAnisotropy });
        normalizePbrTexture(mat.roughnessMap, { maxAnisotropy });
        normalizePbrTexture(mat.metalnessMap, { maxAnisotropy });
        normalizePbrTexture(mat.aoMap, { maxAnisotropy });
        mat.needsUpdate = true;
        return;
      }
      normalizeMaterialTextures(mat, maxAnisotropy);
    });
  });
}

function createPolyhavenGltfLoader(includeUrlMap = null) {
  const manager = new THREE.LoadingManager();
  if (includeUrlMap?.size) {
    manager.setURLModifier((requestUrl = '') => {
      const cleanUrl = String(requestUrl || '').split('?')[0];
      const normalized = cleanUrl.replace(/^\.\//, '');
      const fileName = normalized.split('/').pop();
      return (
        includeUrlMap.get(cleanUrl) ||
        includeUrlMap.get(normalized) ||
        includeUrlMap.get(fileName) ||
        requestUrl
      );
    });
  }
  return createConfiguredGltfLoader(manager);
}

function buildPolyhavenModelUrls(assetId, resolutionOrder = ['2k', '1k']) {
  const ids = Array.from(new Set([assetId, assetId?.toLowerCase?.()]));
  const urls = [];
  ids.forEach((id) => {
    if (!id) return;
    resolutionOrder.forEach((resolution) => {
      urls.push(
        `https://dl.polyhaven.org/file/ph-assets/Models/gltf/${resolution}/${id}/${id}_${resolution}.gltf`
      );
    });
  });
  return urls;
}

async function loadPolyhavenModel(
  assetId,
  {
    preserveGltfTextureMapping = true,
    preferredResolutionsOverride = null
  } = {}
) {
  if (!assetId) return null;
  const preferredResolutions =
    Array.isArray(preferredResolutionsOverride) && preferredResolutionsOverride.length
      ? preferredResolutionsOverride
      : IS_TELEGRAM_RUNTIME
        ? ['1k']
        : isLowProfileDevice
          ? ['1k']
          : resolveGraphicsModelResolutions(frameRateId);
  const cacheKey = `${assetId.toLowerCase()}::${preferredResolutions.join(',')}::${preserveGltfTextureMapping ? 'preserve' : 'normalized'}`;
  if (polyhavenModelCache.has(cacheKey)) {
    const cached = polyhavenModelCache.get(cacheKey);
    return cached.clone(true);
  }
  const filesManifest = await getPolyhavenFilesManifest(assetId);
  const manifestCandidates = buildPolyhavenManifestCandidates(
    filesManifest,
    preferredResolutions
  );
  const fallbackCandidates = buildPolyhavenModelUrls(assetId, preferredResolutions).map(
    (url) => ({
      url,
      resolution: url.match(/\/(1k|2k|4k|8k)\//i)?.[1]?.toLowerCase?.() || '2k',
      includeUrlMap: null
    })
  );
  const candidates = [...manifestCandidates, ...fallbackCandidates];
  let lastError = null;

  for (const candidate of candidates) {
    try {
      const candidateUrl = candidate?.url;
      if (!candidateUrl) continue;
      const includeUrlMap =
        candidate?.includeUrlMap ||
        extractPolyhavenIncludeUrlMap(
          filesManifest,
          candidate?.resolution || preferredResolutions[0] || '2k'
        );
      const loader = createPolyhavenGltfLoader(includeUrlMap);
      const resolvedUrl = new URL(
        candidateUrl,
        typeof window !== 'undefined' ? window.location?.href : candidateUrl
      ).href;
      const resourcePath = resolvedUrl.substring(0, resolvedUrl.lastIndexOf('/') + 1);
      loader.setResourcePath(resourcePath);
      loader.setPath('');
      // eslint-disable-next-line no-await-in-loop
      const gltf = await loader.loadAsync(resolvedUrl);
      const root = gltf.scene || gltf.scenes?.[0] || gltf;
      if (root) {
        prepareLoadedModel(root, { preserveGltfTextureMapping });
        polyhavenModelCache.set(cacheKey, root);
        return root.clone(true);
      }
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error(`Failed to load Poly Haven model for ${assetId}`);
}
const TARGET_CHAIR_SIZE = new THREE.Vector3(
  1.3162499970197679,
  1.9173749900311232,
  1.7001562547683715
);
const TARGET_CHAIR_MIN_Y = -0.8570624993294478;
const TARGET_CHAIR_CENTER_Z = -0.1553906416893005;

const clamp01f = (value) => Math.min(1, Math.max(0, value));
const normalizeHue = (h) => {
  let hue = h % 360;
  if (hue < 0) hue += 360;
  return hue;
};

let chairTemplatePromise = null;
let chairTemplateBounds = null;
let chairBuildToken = 0;
const chairTemplateCache = new Map();

function buildProceduralChairTemplate(theme, signature = null) {
  if (buildArenaChair) {
    const unit = TABLE_HEIGHT / 0.76;
    const dimensions = {
      width: 0.98 * unit,
      depth: 0.68 * unit,
      seatY: 0.46 * unit,
      backHeight: 0.94 * unit,
      style: arenaChairStyle?.(theme?.id) || 'club',
      seatColor: theme?.seatColor ?? DEFAULT_CHAIR_THEME.seatColor,
      legColor: theme?.legColor ?? DEFAULT_CHAIR_THEME.legColor
    };
    const original = signature?.buildChair?.(dimensions) ?? buildArenaChair(dimensions);
    chairTemplateBounds = new THREE.Box3().setFromObject(original.chairTemplate);
    return { ...original, preserveMaterials: Boolean(signature?.buildChair) };
  }
  const chair = new THREE.Group();
  const seatMaterial = new THREE.MeshStandardMaterial({
    color: DEFAULT_CHAIR_THEME.seatColor,
    roughness: 0.7,
    metalness: 0.08
  });
  const legMaterial = new THREE.MeshStandardMaterial({
    color: DEFAULT_CHAIR_THEME.legColor,
    roughness: 0.45,
    metalness: 0.35
  });

  const seat = new THREE.Mesh(
    new RoundedBoxGeometry(1.26, 0.22, 1.12, 8, 0.09),
    seatMaterial
  );
  seat.position.set(0, 0.58, 0.06);
  seat.castShadow = true;
  seat.receiveShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(
    new RoundedBoxGeometry(1.08, 1.18, 0.2, 8, 0.08),
    seatMaterial
  );
  back.position.set(0, 1.18, -0.42);
  back.castShadow = true;
  back.receiveShadow = true;
  chair.add(back);

  const legGeometry = new THREE.CylinderGeometry(0.05, 0.055, 0.62, 12);
  const legOffsets = [
    [0.5, 0.25, 0.48],
    [-0.5, 0.25, 0.48],
    [0.5, 0.25, -0.35],
    [-0.5, 0.25, -0.35]
  ];
  legOffsets.forEach(([x, y, z]) => {
    const leg = new THREE.Mesh(legGeometry, legMaterial);
    leg.position.set(x, y, z);
    leg.castShadow = true;
    leg.receiveShadow = true;
    chair.add(leg);
  });

  fitChairModelToFootprint(chair);
  chairTemplateBounds = new THREE.Box3().setFromObject(chair);
  return {
    chairTemplate: chair,
    materials: {
      seat: seatMaterial,
      leg: legMaterial,
      upholstery: [seatMaterial],
      metal: [legMaterial]
    },
    preserveMaterials: false
  };
}

function fitChairModelToFootprint(model) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const targetMax = Math.max(
    TARGET_CHAIR_SIZE.x,
    TARGET_CHAIR_SIZE.y,
    TARGET_CHAIR_SIZE.z
  );
  const currentMax = Math.max(size.x, size.y, size.z);
  if (currentMax > 0) {
    const scale = targetMax / currentMax;
    model.scale.multiplyScalar(scale);
  }

  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  const offset = new THREE.Vector3(
    -scaledCenter.x,
    TARGET_CHAIR_MIN_Y - scaledBox.min.y,
    TARGET_CHAIR_CENTER_Z - scaledCenter.z
  );
  model.position.add(offset);
}

function extractChairMaterials(model) {
  const upholstery = new Set();
  const metal = new Set();
  const maxAnisotropy = getRendererAnisotropyCap();
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      normalizeMaterialTextures(mat, maxAnisotropy);
      const bucket = (mat.metalness ?? 0) > 0.35 ? metal : upholstery;
      bucket.add(mat);
    });
  });
  const upholsteryArr = Array.from(upholstery);
  const metalArr = Array.from(metal);
  return {
    seat: upholsteryArr[0] ?? metalArr[0] ?? null,
    leg: metalArr[0] ?? upholsteryArr[0] ?? null,
    upholstery: upholsteryArr,
    metal: metalArr
  };
}

async function ensureMurlanChairTemplate(theme = null) {
  if (chairTemplatePromise) return chairTemplatePromise;
  chairTemplatePromise = (async () => {
    if (buildArenaChair) return buildProceduralChairTemplate(theme, arenaSignature);
    if (theme?.source === 'polyhaven' && theme?.assetId) {
      const model = await loadPolyhavenModel(theme.assetId, {
        preserveGltfTextureMapping: theme.preserveMaterials ?? true
      });
      fitChairModelToFootprint(model);
      chairTemplateBounds = new THREE.Box3().setFromObject(model);
      return {
        chairTemplate: model,
        materials: extractChairMaterials(model),
        preserveMaterials: theme.preserveMaterials ?? true
      };
    }
    const loader = createConfiguredGltfLoader();

    if (!CHAIR_MODEL_URLS.length) {
      return buildProceduralChairTemplate();
    }

    let gltf = null;
    let lastError = null;
    for (const url of CHAIR_MODEL_URLS) {
      try {
        gltf = await loader.loadAsync(url);
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!gltf) {
      console.warn('Failed to load remote chair model, using procedural chair', lastError);
      return buildProceduralChairTemplate();
    }

    const model = gltf.scene || gltf.scenes?.[0];
    if (!model) {
      console.warn('Chair model scene missing, using procedural chair');
      return buildProceduralChairTemplate();
    }

    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (mat?.map) mat.map.colorSpace = THREE.SRGBColorSpace;
        if (mat?.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      });
    });

    fitChairModelToFootprint(model);
    chairTemplateBounds = new THREE.Box3().setFromObject(model);

    return { chairTemplate: model, materials: extractChairMaterials(model) };
  })();

  return chairTemplatePromise;
}

async function ensureChairTemplateForTheme(theme) {
  const key = theme?.id || 'default';
  if (chairTemplateCache.has(key)) return chairTemplateCache.get(key);
  const promise = (async () => {
    if (buildArenaChair) return buildProceduralChairTemplate(theme, arenaSignature);
    if (theme?.source === 'polyhaven' && theme?.assetId) {
      try {
        const model = await loadPolyhavenModel(theme.assetId, {
          preserveGltfTextureMapping: theme.preserveMaterials ?? true
        });
        fitChairModelToFootprint(model);
        chairTemplateBounds = new THREE.Box3().setFromObject(model);
        return {
          chairTemplate: model,
          materials: extractChairMaterials(model),
          preserveMaterials: theme.preserveMaterials ?? true
        };
      } catch (error) {
        console.warn('Poly Haven chair load failed, falling back', error);
      }
    }
    return ensureMurlanChairTemplate();
  })();
  chairTemplateCache.set(key, promise);
  return promise;
}

function cloneChairWithTheme(chairData, option) {
  const { chairTemplate, materials, preserveMaterials = true } = chairData;
  const clone = chairTemplate.clone(true);
  const upholsterySet = new Set(materials.upholstery);
  const metalSet = new Set(materials.metal);

  clone.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const themed = mats.map((mat) => {
      if (!mat) return mat;
      if (preserveMaterials) return mat;
      const next = mat.clone();
      if (upholsterySet.has(mat)) {
        if (next.color)
          next.color.set(option?.seatColor ?? DEFAULT_CHAIR_THEME.seatColor);
        if (next.emissive)
          next.emissive.set(
            option?.highlight ??
              option?.seatColor ??
              DEFAULT_CHAIR_THEME.highlight
          );
      } else if (metalSet.has(mat)) {
        if (next.color)
          next.color.set(option?.legColor ?? DEFAULT_CHAIR_THEME.legColor);
      }
      return next;
    });
    obj.material = Array.isArray(obj.material) ? themed : themed[0];
    obj.castShadow = true;
    obj.receiveShadow = true;
  });

  return clone;
}
const hslString = (h, s, l) => {
  const sat = clamp01f(s);
  const light = clamp01f(l);
  return `hsl(${normalizeHue(h)}, ${Math.round(sat * 100)}%, ${Math.round(light * 100)}%)`;
};
const hslToHexNumber = (h, s, l) => {
  const color = new THREE.Color();
  color.setHSL(normalizeHue(h) / 360, clamp01f(s), clamp01f(l));
  return color.getHex();
};
const hslToHexString = (h, s, l) =>
  `#${hslToHexNumber(h, s, l).toString(16).padStart(6, '0')}`;
const shiftLightness = (light, delta) => clamp01f(light + delta);
const shiftSaturation = (sat, delta) => clamp01f(sat + delta);

const WOOD_FINISH_PRESETS = Object.freeze([
  Object.freeze({
    id: 'birch',
    label: 'Birch',
    hue: 38,
    sat: 0.25,
    light: 0.84,
    contrast: 0.42
  }),
  Object.freeze({
    id: 'maple',
    label: 'Maple',
    hue: 35,
    sat: 0.22,
    light: 0.78,
    contrast: 0.44
  }),
  Object.freeze({
    id: 'oak',
    label: 'Oak',
    hue: 32,
    sat: 0.34,
    light: 0.7,
    contrast: 0.52
  }),
  Object.freeze({
    id: 'cherry',
    label: 'Cherry',
    hue: 14,
    sat: 0.42,
    light: 0.6,
    contrast: 0.58
  }),
  Object.freeze({
    id: 'teak',
    label: 'Teak',
    hue: 28,
    sat: 0.4,
    light: 0.52,
    contrast: 0.6
  }),
  Object.freeze({
    id: 'walnut',
    label: 'Walnut',
    hue: 22,
    sat: 0.4,
    light: 0.44,
    contrast: 0.64
  }),
  Object.freeze({
    id: 'smokedOak',
    label: 'Smoked Oak',
    hue: 28,
    sat: 0.35,
    light: 0.28,
    contrast: 0.75
  }),
  Object.freeze({
    id: 'wenge',
    label: 'Wenge',
    hue: 24,
    sat: 0.38,
    light: 0.22,
    contrast: 0.8
  }),
  Object.freeze({
    id: 'ebony',
    label: 'Eben',
    hue: 25,
    sat: 0.35,
    light: 0.18,
    contrast: 0.85
  })
]);

const WOOD_PRESETS_BY_ID = Object.freeze(
  WOOD_FINISH_PRESETS.reduce((acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  }, {})
);

const POLYHAVEN_ASSET_ALIASES = Object.freeze({
  rosewood_veneer_01: 'rosewood_veneer1'
});

const polyHavenTextureSet = (assetId, resolution = '2k') => {
  const resolvedId = POLYHAVEN_ASSET_ALIASES[assetId] ?? assetId;
  const base = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/${resolution}/${resolvedId}/${resolvedId}`;
  return {
    mapUrl: `${base}_diff_${resolution}.jpg`,
    roughnessMapUrl: `${base}_rough_${resolution}.jpg`,
    normalMapUrl: `${base}_nor_gl_${resolution}.jpg`
  };
};

const WOOD_GRAIN_OPTIONS = Object.freeze([
  Object.freeze({
    id: 'estateBands',
    label: 'Estate Bands',
    rail: {
      repeat: { x: 0.12, y: 0.68 },
      rotation: Math.PI / 2,
      textureSize: 2048
    },
    frame: {
      repeat: { x: 0.32, y: 0.4 },
      rotation: 0,
      textureSize: 2048
    }
  }),
  Object.freeze({
    id: 'studioVeins',
    label: 'Studio Veins',
    rail: {
      repeat: { x: 0.1, y: 0.56 },
      rotation: Math.PI / 14,
      textureSize: 2048
    },
    frame: {
      repeat: { x: 0.24, y: 0.38 },
      rotation: Math.PI / 2,
      textureSize: 2048
    }
  }),
  Object.freeze({
    id: 'wood_peeling_paint_weathered',
    label: 'Wood Peeling Paint Weathered',
    rail: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('wood_peeling_paint_weathered')
    },
    frame: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('wood_peeling_paint_weathered')
    }
  }),
  Object.freeze({
    id: 'oak_veneer_01',
    label: 'Oak Veneer 01',
    rail: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('oak_veneer_01')
    },
    frame: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('oak_veneer_01')
    }
  }),
  Object.freeze({
    id: 'wood_table_001',
    label: 'Wood Table 001',
    rail: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('wood_table_001')
    },
    frame: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('wood_table_001')
    }
  }),
  Object.freeze({
    id: 'dark_wood',
    label: 'Dark Wood',
    rail: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('dark_wood')
    },
    frame: {
      repeat: { x: 1, y: 1 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('dark_wood')
    }
  }),
  Object.freeze({
    id: 'rosewood_veneer_01',
    label: 'Rosewood Veneer 01',
    rail: {
      repeat: { x: 0.7, y: 0.7 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('rosewood_veneer_01')
    },
    frame: {
      repeat: { x: 0.72, y: 0.72 },
      rotation: 0,
      textureSize: 2048,
      ...polyHavenTextureSet('rosewood_veneer_01')
    }
  })
]);

const WOOD_GRAIN_OPTIONS_BY_ID = Object.freeze(
  WOOD_GRAIN_OPTIONS.reduce((acc, option) => {
    acc[option.id] = option;
    return acc;
  }, {})
);

const DEFAULT_WOOD_GRAIN_ID = WOOD_GRAIN_OPTIONS[0]?.id ?? 'estateBands';
const DEFAULT_WOOD_TEXTURE_SIZE = 1024;
const DEFAULT_WOOD_ROUGHNESS_SIZE = 512;
const WOOD_TEXTURE_BASE_CACHE = new Map();

function makeCacheKey({
  hue,
  sat,
  light,
  contrast,
  textureSize,
  roughnessSize,
  roughnessBase,
  roughnessVariance,
  sharedKey
}) {
  const parts = [
    sharedKey ?? 'solo',
    Number.isFinite(hue) ? hue.toFixed(4) : '0',
    Number.isFinite(sat) ? sat.toFixed(4) : '0',
    Number.isFinite(light) ? light.toFixed(4) : '0',
    Number.isFinite(contrast) ? contrast.toFixed(4) : '0',
    textureSize ?? DEFAULT_WOOD_TEXTURE_SIZE,
    roughnessSize ?? DEFAULT_WOOD_ROUGHNESS_SIZE,
    Number.isFinite(roughnessBase) ? roughnessBase.toFixed(4) : '0',
    Number.isFinite(roughnessVariance) ? roughnessVariance.toFixed(4) : '0'
  ];
  return parts.join('|');
}

function makeNaturalWoodTexture(width, height, hue, sat, light, contrast) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = hslString(hue, sat, light);
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 3000; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const grainLen = 50 + Math.random() * 200;
    const curve = Math.sin(y / 40 + Math.random() * 2) * 10;
    ctx.strokeStyle = hslString(
      hue,
      sat * 0.6,
      light - Math.random() * contrast
    );
    ctx.lineWidth = 0.8 + Math.random() * 1.2;
    ctx.globalAlpha = 0.25 + Math.random() * 0.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + curve, y + grainLen / 2, x, y + grainLen);
    ctx.stroke();
  }

  for (let i = 0; i < 40; i += 1) {
    const kx = Math.random() * width;
    const ky = Math.random() * height;
    const r = 8 + Math.random() * 15;
    const grad = ctx.createRadialGradient(kx, ky, 0, kx, ky, r);
    grad.addColorStop(0, hslString(hue, sat * 0.9, light - 0.3));
    grad.addColorStop(1, hslString(hue, sat * 0.4, light));
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(kx, ky, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  texture.needsUpdate = true;
  return texture;
}

function makeRoughnessMap(width, height, base, variance) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const value = clamp01f(base + (Math.random() - 0.5) * variance);
    const channel = Math.round(value * 255);
    data[i] = data[i + 1] = data[i + 2] = channel;
    data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function disposeWoodTextures(material) {
  if (!material) return;
  const textures = material.userData?.__woodTextures;
  if (textures) {
    const { map, roughnessMap, normalMap } = textures;
    if (map?.dispose) map.dispose();
    if (roughnessMap && roughnessMap !== map && roughnessMap.dispose) {
      roughnessMap.dispose();
    }
    if (
      normalMap &&
      normalMap !== map &&
      normalMap !== roughnessMap &&
      normalMap.dispose
    ) {
      normalMap.dispose();
    }
    delete material.userData.__woodTextures;
  }
  if (material.map && material.map.dispose) {
    material.map.dispose();
  }
  if (
    material.roughnessMap &&
    material.roughnessMap !== material.map &&
    material.roughnessMap.dispose
  ) {
    material.roughnessMap.dispose();
  }
  if (
    material.normalMap &&
    material.normalMap !== material.map &&
    material.normalMap !== material.roughnessMap &&
    material.normalMap.dispose
  ) {
    material.normalMap.dispose();
  }
  material.map = null;
  material.roughnessMap = null;
  material.normalMap = null;
}

function cloneWoodTexture(texture, repeatVec, rotation) {
  if (!texture) return null;
  const clone = texture.clone();
  clone.repeat.copy(repeatVec ?? new THREE.Vector2(1, 1));
  clone.center.set(0.5, 0.5);
  if (typeof rotation === 'number' && rotation !== 0) {
    clone.rotation = rotation;
  }
  clone.needsUpdate = true;
  return clone;
}

function ensureSharedWoodTextures({
  hue,
  sat,
  light,
  contrast,
  textureSize,
  roughnessSize,
  roughnessBase,
  roughnessVariance,
  sharedKey
}) {
  if (typeof document === 'undefined') {
    return { map: null, roughnessMap: null };
  }
  const key = makeCacheKey({
    hue,
    sat,
    light,
    contrast,
    textureSize,
    roughnessSize,
    roughnessBase,
    roughnessVariance,
    sharedKey
  });
  let entry = WOOD_TEXTURE_BASE_CACHE.get(key);
  if (!entry) {
    const map = makeNaturalWoodTexture(
      textureSize,
      textureSize,
      hue,
      sat,
      light,
      contrast
    );
    const roughnessMap = makeRoughnessMap(
      roughnessSize,
      roughnessSize,
      roughnessBase,
      roughnessVariance
    );
    if (map) {
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.center.set(0.5, 0.5);
      map.needsUpdate = true;
    }
    if (roughnessMap) {
      roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
      roughnessMap.center.set(0.5, 0.5);
      roughnessMap.needsUpdate = true;
    }
    entry = { map, roughnessMap };
    WOOD_TEXTURE_BASE_CACHE.set(key, entry);
  }
  return entry;
}

function applyWoodTextures(
  material,
  {
    hue,
    sat,
    light,
    contrast,
    repeat = { x: 1, y: 1 },
    rotation = 0,
    textureSize = DEFAULT_WOOD_TEXTURE_SIZE,
    roughnessSize = DEFAULT_WOOD_ROUGHNESS_SIZE,
    roughnessBase = 0.18,
    roughnessVariance = 0.25,
    sharedKey = null,
    mapUrl,
    roughnessMapUrl,
    normalMapUrl
  } = {}
) {
  if (!material) return null;
  disposeWoodTextures(material);
  const repeatVec = new THREE.Vector2(repeat?.x ?? 1, repeat?.y ?? 1);
  let map = null;
  let roughnessMap = null;
  if (typeof document !== 'undefined') {
    const baseTextures = sharedKey
      ? ensureSharedWoodTextures({
          hue,
          sat,
          light,
          contrast,
          textureSize,
          roughnessSize,
          roughnessBase,
          roughnessVariance,
          sharedKey
        })
      : {
          map: makeNaturalWoodTexture(
            textureSize,
            textureSize,
            hue,
            sat,
            light,
            contrast
          ),
          roughnessMap: makeRoughnessMap(
            roughnessSize,
            roughnessSize,
            roughnessBase,
            roughnessVariance
          )
        };
    if (mapUrl) {
      const decorate = (texture, isColor = false) => {
        if (!texture) return null;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.copy(repeatVec);
        texture.center.set(0.5, 0.5);
        texture.rotation = typeof rotation === 'number' ? rotation : 0;
        texture.anisotropy = Math.max(texture.anisotropy ?? 1, 8);
        if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        return texture;
      };
      map = decorate(textureLoader.load(mapUrl), true);
      roughnessMap = roughnessMapUrl
        ? decorate(textureLoader.load(roughnessMapUrl), false)
        : null;
      const normalMap = normalMapUrl
        ? decorate(textureLoader.load(normalMapUrl), false)
        : null;
      material.normalMap = normalMap;
    } else {
      map = cloneWoodTexture(baseTextures.map, repeatVec, rotation);
      roughnessMap = cloneWoodTexture(
        baseTextures.roughnessMap,
        repeatVec,
        rotation
      );
      material.normalMap = null;
    }
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.needsUpdate = true;
    }
    if (roughnessMap) {
      roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
      roughnessMap.needsUpdate = true;
    }
  }
  material.map = map ?? null;
  material.roughnessMap = roughnessMap ?? null;
  material.color.setHex(0xffffff);
  material.needsUpdate = true;
  material.userData = material.userData || {};
  material.userData.__woodTextures = {
    map: material.map,
    roughnessMap: material.roughnessMap,
    normalMap: material.normalMap
  };
  material.userData.__woodOptions = {
    hue,
    sat,
    light,
    contrast,
    repeat: { x: repeatVec.x, y: repeatVec.y },
    rotation,
    textureSize,
    roughnessSize,
    roughnessBase,
    roughnessVariance,
    sharedKey
  };
  material.userData.woodRepeat = repeatVec.clone();
  if (material.map) material.map.needsUpdate = true;
  if (material.roughnessMap) material.roughnessMap.needsUpdate = true;
  return { map: material.map, roughnessMap: material.roughnessMap };
}

function makeTableWoodOption({ id, label, presetId, grainId, price, description }) {
  const fallbackPreset = WOOD_PRESETS_BY_ID.walnut ?? WOOD_FINISH_PRESETS[0];
  const preset = (presetId && WOOD_PRESETS_BY_ID[presetId]) || fallbackPreset;
  return Object.freeze({
    id,
    label,
    presetId,
    grainId,
    baseHex: hslToHexString(preset.hue, preset.sat, preset.light),
    rimHex: hslToHexString(
      preset.hue,
      shiftSaturation(preset.sat, 0.04),
      shiftLightness(preset.light, -0.08)
    ),
    accentHex: hslToHexString(
      preset.hue,
      shiftSaturation(preset.sat, 0.12),
      shiftLightness(preset.light, -0.18)
    ),
    price,
    description,
    thumbnail: POLYHAVEN_THUMB(
      id === 'peelingPaintWeathered'
        ? 'wood_peeling_paint_weathered'
        : id === 'oakVeneer01'
          ? 'oak_veneer_01'
          : id === 'woodTable001'
            ? 'wood_table_001'
            : id === 'darkWood'
              ? 'dark_wood'
              : id === 'rosewoodVeneer01'
                ? 'rosewood_veneer_01'
                : 'wood_table_001'
    )
  });
}

function resolveWoodComponents(option) {
  const fallbackPreset = WOOD_PRESETS_BY_ID.walnut ?? WOOD_FINISH_PRESETS[0];
  const preset =
    (option?.presetId && WOOD_PRESETS_BY_ID[option.presetId]) || fallbackPreset;
  const fallbackGrain =
    WOOD_GRAIN_OPTIONS_BY_ID[DEFAULT_WOOD_GRAIN_ID] ?? WOOD_GRAIN_OPTIONS[0];
  const grain =
    (option?.grainId && WOOD_GRAIN_OPTIONS_BY_ID[option.grainId]) ||
    fallbackGrain;
  return { preset, grain };
}

const TABLE_WOOD_OPTIONS = Object.freeze([
  makeTableWoodOption({
    id: 'peelingPaintWeathered',
    label: 'Peeling Paint Weathered',
    presetId: 'oak',
    grainId: 'wood_peeling_paint_weathered',
    price: 980,
    description: 'Weathered peeling paint wood rails with a reclaimed finish.'
  }),
  makeTableWoodOption({
    id: 'oakVeneer01',
    label: 'Oak Veneer 01',
    presetId: 'oak',
    grainId: 'oak_veneer_01',
    price: 990,
    description: 'Warm oak veneer rails with smooth satin polish.'
  }),
  makeTableWoodOption({
    id: 'woodTable001',
    label: 'Wood Table 001',
    presetId: 'walnut',
    grainId: 'wood_table_001',
    price: 1000,
    description: 'Balanced walnut-brown rails inspired by classic table slabs.'
  }),
  makeTableWoodOption({
    id: 'darkWood',
    label: 'Dark Wood',
    presetId: 'smokedOak',
    grainId: 'dark_wood',
    price: 1010,
    description: 'Deep espresso rails with strong grain contrast.'
  }),
  makeTableWoodOption({
    id: 'rosewoodVeneer01',
    label: 'Rosewood Veneer 01',
    presetId: 'cherry',
    grainId: 'rosewood_veneer_01',
    price: 1020,
    description: 'Rosewood veneer rails with rich, reddish undertones.'
  })
]);

const toHex = (value) => `#${value.toString(16).padStart(6, '0')}`;

function deriveClothPalette(baseColor) {
  return {
    feltTop: adjustHexColor(baseColor, 0.08),
    feltBottom: adjustHexColor(baseColor, -0.12),
    border: adjustHexColor(baseColor, -0.65)
  };
}

const POOL_ROYALE_DOMINO_CLOTH_PALETTE = Object.freeze([
  { id: 'crimson', label: 'Crimson Cloth', feltTop: '#960019', feltBottom: '#4a0012', border: '#210308' },
  { id: 'emerald', label: 'Emerald Cloth', feltTop: '#0f6a2f', feltBottom: '#054d24', border: '#021a0b' },
  { id: 'arctic', label: 'Arctic Cloth', feltTop: '#2563eb', feltBottom: '#1d4ed8', border: '#071a42' },
  { id: 'sunset', label: 'Sunset Cloth', feltTop: '#ea580c', feltBottom: '#c2410c', border: '#320e03' },
  { id: 'violet', label: 'Violet Cloth', feltTop: '#7c3aed', feltBottom: '#5b21b6', border: '#1f0a47' },
  { id: 'amber', label: 'Amber Cloth', feltTop: '#b7791f', feltBottom: '#92571a', border: '#2b1402' },
  ...[
    { id: 'denim_fabric_03', label: 'Denim Fabric 03 Cloth', base: 0x2b4a7a },
    { id: 'gingham_check', label: 'Gingham Check Cloth', base: 0xb05f4a },
    { id: 'hessian_230', label: 'Hessian 230 Cloth', base: 0x9b7a45 },
    { id: 'polar_fleece', label: 'Polar Fleece Cloth', base: 0x5ead73 },
    { id: 'polar_fleece_ocean_crest', label: 'Polar Fleece Ocean Crest Cloth', base: 0x2a8fc7 },
    { id: 'polar_fleece_ocean_current', label: 'Polar Fleece Ocean Current Cloth', base: 0x2484bd },
    { id: 'polar_fleece_ocean_lagoon', label: 'Polar Fleece Ocean Lagoon Cloth', base: 0x3a9dd9 },
    { id: 'polar_fleece_ocean_reef', label: 'Polar Fleece Ocean Reef Cloth', base: 0x44a8e4 },
    { id: 'polar_fleece_ocean_abyss', label: 'Polar Fleece Ocean Abyss Cloth', base: 0x1f74a7 },
    { id: 'polar_fleece_nature_fern', label: 'Polar Fleece Nature Fern Cloth', base: 0x2f9b58 },
    { id: 'polar_fleece_nature_grove', label: 'Polar Fleece Nature Grove Cloth', base: 0x279350 },
    { id: 'polar_fleece_nature_canopy', label: 'Polar Fleece Nature Canopy Cloth', base: 0x3aa866 },
    { id: 'polar_fleece_nature_meadow', label: 'Polar Fleece Nature Meadow Cloth', base: 0x45b471 },
    { id: 'polar_fleece_nature_wildwood', label: 'Polar Fleece Nature Wildwood Cloth', base: 0x1f7e43 },
    { id: 'quatrefoil_jacquard_fabric', label: 'Quatrefoil Jacquard Fabric Cloth', base: 0x9f8866 },
    { id: 'floral_jacquard', label: 'Floral Jacquard Cloth', base: 0x8a6b59 },
    { id: 'fabric_leather_01', label: 'Fabric Leather 01 Cloth', base: 0x7b553b },
    { id: 'fabric_leather_02', label: 'Leather Weave Cloth', base: 0x6a4a32 },
    { id: 'leather_red_02', label: 'Leather Red 02 Cloth', base: 0x7d2722 },
    { id: 'leather_red_03', label: 'Leather Red 03 Cloth', base: 0x6d1b1b },
    { id: 'faux_fur_geometric', label: 'Faux Fur Geo Cloth', base: 0xcaa0a8 },
    { id: 'jogging_melange', label: 'Jogging Mélange Cloth', base: 0x7a7a7f },
    { id: 'knitted_fleece', label: 'Knitted Fleece Cloth', base: 0x6e5a4a },
    { id: 'caban', label: 'Caban Wool Cloth', base: 0x3f7242 },
    { id: 'curly_teddy_checkered', label: 'Curly Teddy Checkered Cloth', base: 0x2f6a70 },
    { id: 'denim_fabric_04', label: 'Denim Fabric 04 Cloth', base: 0x4a78a8 },
    { id: 'denim_fabric_05', label: 'Denim Fabric 05 Cloth', base: 0x2c2f35 },
    { id: 'scuba_suede', label: 'Scuba Suede Cloth', base: 0x2a8c86 }
  ].map((option) => ({
    id: option.id,
    label: option.label,
    ...deriveClothPalette(toHex(option.base))
  }))
]);

const TABLE_CLOTH_OPTIONS = Object.freeze(
  POOL_ROYALE_DOMINO_CLOTH_PALETTE.map((option) => ({
    ...option,
    emissive: option.border,
    emissiveIntensity: dimIntensity(0.42),
    swatches: [option.feltTop, option.feltBottom, option.border]
  }))
);


const TABLE_BASE_OPTIONS = Object.freeze([
  {
    id: 'obsidian',
    label: 'Obsidian Base',
    base: '#141414',
    column: '#0b0d10',
    trim: '#1f232a'
  }
]);

const TABLE_THEME_OPTIONS = MURLAN_TABLE_THEMES.map((theme) => ({
  ...theme,
  label: theme.label || theme.name || theme.id
}));
const DEFAULT_TABLE_THEME_OPTION = TABLE_THEME_OPTIONS[0] || null;
const HIGHLIGHT_STYLE_OPTIONS = Object.freeze([
  {
    id: 'marksmanAmber',
    label: 'Marksman Amber',
    gradient: 'conic-gradient(#fbbf24 360deg, #22c55e 0deg)',
    icon: '🎯',
    color: '#fbbf24',
    emissive: '#c47c12'
  },
  {
    id: 'iceTracer',
    label: 'Ice Tracer',
    gradient: 'conic-gradient(#a5f3fc 360deg, #0ea5e9 0deg)',
    icon: '❄️',
    color: '#67e8f9',
    emissive: '#0ea5e9'
  },
  {
    id: 'violetPulse',
    label: 'Violet Pulse',
    gradient: 'conic-gradient(#c084fc 360deg, #6366f1 0deg)',
    icon: '✨',
    color: '#c084fc',
    emissive: '#6b21a8'
  }
]);

const DOMINO_STYLE_OPTIONS = Object.freeze([
  {
    id: 'imperialIvory',
    label: 'Imperial Ivory',
    preview: ['#f7f1e4', '#d8af37'],
    body: {
      color: '#f7f1e4',
      roughness: 0.16,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.72,
      sheen: 0.35,
      sheenColor: '#fff7d1'
    },
    pip: {
      color: '#121314',
      metalness: 0.55,
      roughness: 0.22,
      clearcoat: 0.6,
      clearcoatRoughness: 0.05,
      emissive: '#080808',
      emissiveIntensity: dimIntensity(0.12),
      sheen: 0.12
    },
    accent: {
      color: '#d8af37',
      emissive: '#7a5300',
      emissiveIntensity: dimIntensity(0.52),
      metalness: 1.0,
      roughness: 0.22,
      reflectivity: 1.0,
      ringInner: 0.104,
      ringOuter: 0.122
    }
  },
  {
    id: 'royalCrimson',
    label: 'Royal Crimson',
    preview: ['#991b1b', '#7f1d1d'],
    body: {
      color: '#991b1b',
      roughness: 0.22,
      metalness: 0.3,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.64,
      sheen: 0.28,
      sheenColor: '#fecaca'
    },
    pip: {
      color: '#fef2f2',
      metalness: 0.62,
      roughness: 0.2,
      clearcoat: 0.55,
      clearcoatRoughness: 0.03,
      emissive: '#7f1d1d',
      emissiveIntensity: dimIntensity(0.08),
      sheen: 0.18
    },
    accent: {
      color: '#fecaca',
      emissive: '#7f1d1d',
      emissiveIntensity: dimIntensity(0.4),
      metalness: 1.0,
      roughness: 0.16,
      reflectivity: 1.0,
      ringInner: 0.106,
      ringOuter: 0.124
    }
  },
  {
    id: 'azureRegal',
    label: 'Azure Regal',
    preview: ['#1d4ed8', '#1e3a8a'],
    body: {
      color: '#1d4ed8',
      roughness: 0.2,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.66,
      sheen: 0.3,
      sheenColor: '#bfdbfe'
    },
    pip: {
      color: '#e0f2fe',
      metalness: 0.5,
      roughness: 0.16,
      clearcoat: 0.5,
      clearcoatRoughness: 0.05,
      emissive: '#1e3a8a',
      emissiveIntensity: dimIntensity(0.08),
      sheen: 0.2
    },
    accent: {
      color: '#bfdbfe',
      emissive: '#1e40af',
      emissiveIntensity: dimIntensity(0.44),
      metalness: 1.0,
      roughness: 0.18,
      reflectivity: 1.0,
      ringInner: 0.105,
      ringOuter: 0.123
    }
  },
  {
    id: 'emeraldCrown',
    label: 'Emerald Crown',
    preview: ['#047857', '#065f46'],
    body: {
      color: '#047857',
      roughness: 0.22,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.68,
      sheen: 0.36,
      sheenColor: '#a7f3d0'
    },
    pip: {
      color: '#ecfdf5',
      metalness: 0.42,
      roughness: 0.16,
      clearcoat: 0.55,
      clearcoatRoughness: 0.04,
      emissive: '#065f46',
      emissiveIntensity: dimIntensity(0.08),
      sheen: 0.16
    },
    accent: {
      color: '#a7f3d0',
      emissive: '#047857',
      emissiveIntensity: dimIntensity(0.44),
      metalness: 0.92,
      roughness: 0.19,
      reflectivity: 0.96,
      ringInner: 0.104,
      ringOuter: 0.121
    }
  },
  {
    id: 'violetEmpire',
    label: 'Violet Empire',
    preview: ['#6d28d9', '#581c87'],
    body: {
      color: '#6d28d9',
      roughness: 0.2,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.7,
      sheen: 0.36,
      sheenColor: '#ddd6fe'
    },
    pip: {
      color: '#f5f3ff',
      metalness: 0.54,
      roughness: 0.18,
      clearcoat: 0.55,
      clearcoatRoughness: 0.04,
      emissive: '#4c1d95',
      emissiveIntensity: dimIntensity(0.09),
      sheen: 0.18
    },
    accent: {
      color: '#ddd6fe',
      emissive: '#6d28d9',
      emissiveIntensity: dimIntensity(0.42),
      metalness: 0.95,
      roughness: 0.17,
      reflectivity: 1.0,
      ringInner: 0.106,
      ringOuter: 0.123
    }
  },
  {
    id: 'obsidianNight',
    label: 'Obsidian Night',
    preview: ['#111827', '#0f172a'],
    body: {
      color: '#111827',
      roughness: 0.28,
      metalness: 0.48,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      reflectivity: 0.62,
      sheen: 0.24,
      sheenColor: '#9ca3af'
    },
    pip: {
      color: '#f8fafc',
      metalness: 0.6,
      roughness: 0.18,
      clearcoat: 0.62,
      clearcoatRoughness: 0.04,
      emissive: '#1f2937',
      emissiveIntensity: dimIntensity(0.12),
      sheen: 0.18
    },
    accent: {
      color: '#9ca3af',
      emissive: '#4b5563',
      emissiveIntensity: dimIntensity(0.42),
      metalness: 0.98,
      roughness: 0.18,
      reflectivity: 1,
      ringInner: 0.105,
      ringOuter: 0.124
    }
  },
  {
    id: 'sunsetAmber',
    label: 'Sunset Amber',
    preview: ['#b45309', '#78350f'],
    body: {
      color: '#b45309',
      roughness: 0.3,
      metalness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      reflectivity: 0.6,
      sheen: 0.28,
      sheenColor: '#fde68a'
    },
    pip: {
      color: '#fffbeb',
      metalness: 0.44,
      roughness: 0.2,
      clearcoat: 0.6,
      clearcoatRoughness: 0.06,
      emissive: '#78350f',
      emissiveIntensity: dimIntensity(0.1),
      sheen: 0.16
    },
    accent: {
      color: '#fde68a',
      emissive: '#b45309',
      emissiveIntensity: dimIntensity(0.46),
      metalness: 0.93,
      roughness: 0.2,
      reflectivity: 0.98,
      ringInner: 0.103,
      ringOuter: 0.122
    }
  }
]);

const DOMINO_DOT_STYLE_OPTIONS = Object.freeze([
  {
    id: 'headRuby',
    label: 'Ruby',
    icon: '●',
    color: '#9b111e',
    emissive: '#000000',
    metalness: 0.05,
    roughness: 0.08,
    transmission: 0.92,
    ior: 2.4,
    thickness: 0.6,
    thumbnail: '/assets/game-art/chess-battle-royal/heads/headRuby.svg'
  },
  {
    id: 'headPearl',
    label: 'Pearl',
    icon: '●',
    color: '#f5f5f5',
    emissive: '#000000',
    metalness: 0.05,
    roughness: 0.25,
    transmission: 0,
    ior: 1.3,
    thickness: 0.2,
    thumbnail: '/assets/game-art/chess-battle-royal/heads/current.svg'
  },
  {
    id: 'headSapphire',
    label: 'Sapphire',
    icon: '●',
    color: '#0f52ba',
    emissive: '#000000',
    metalness: 0.05,
    roughness: 0.08,
    transmission: 0.9,
    ior: 1.8,
    thickness: 0.7,
    thumbnail: '/assets/game-art/chess-battle-royal/heads/headSapphire.svg'
  },
  {
    id: 'headEmerald',
    label: 'Emerald',
    icon: '●',
    color: '#046a38',
    emissive: '#000000',
    metalness: 0.05,
    roughness: 0.08,
    transmission: 0.9,
    ior: 1.8,
    thickness: 0.7,
    thumbnail: '/assets/game-art/chess-battle-royal/heads/current.svg'
  },
  {
    id: 'headChrome',
    label: 'Chrome',
    icon: '●',
    color: '#d6d8dc',
    emissive: '#000000',
    metalness: 0.95,
    roughness: 0.12,
    transmission: 0.1,
    ior: 2.1,
    thickness: 0.22,
    thumbnail: '/assets/game-art/chess-battle-royal/heads/headChrome.svg'
  },
  {
    id: 'headGold',
    label: 'Gold',
    icon: '●',
    color: '#d4af37',
    emissive: '#000000',
    metalness: 0.92,
    roughness: 0.16,
    transmission: 0.06,
    ior: 1.85,
    thickness: 0.28,
    thumbnail: '/assets/game-art/chess-battle-royal/heads/headGold.svg'
  }
]);

const DOMINO_FRAME_STYLE_OPTIONS = Object.freeze([
  { id: 'goldImperial', label: 'Gold Imperial', color: '#d8af37', emissive: '#7a5300', metalness: 1.0, roughness: 0.2 },
  { id: 'chromeEdge', label: 'Chrome Edge', color: '#d1d5db', emissive: '#6b7280', metalness: 1.0, roughness: 0.14 },
  { id: 'aluminumMatte', label: 'Aluminium Matte', color: '#9ca3af', emissive: '#475569', metalness: 0.92, roughness: 0.18 },
  { id: 'bronzeForge', label: 'Bronze Forge', color: '#b45309', emissive: '#7c2d12', metalness: 0.9, roughness: 0.2 },
  { id: 'obsidianTrim', label: 'Obsidian Trim', color: '#374151', emissive: '#111827', metalness: 0.82, roughness: 0.2 },
  { id: 'roseCopper', label: 'Rose Copper', color: '#f59e0b', emissive: '#b45309', metalness: 0.9, roughness: 0.18 }
]);

const TABLE_SETUP_SECTIONS = [
  { key: 'tableTheme', label: 'Table Theme', options: TABLE_THEME_OPTIONS },
  { key: 'chairTheme', label: 'Chairs', options: CHAIR_THEME_OPTIONS },
  { key: 'tableWood', label: 'Table Finish', options: TABLE_WOOD_OPTIONS },
  { key: 'tableCloth', label: 'Table Cloth', options: TABLE_CLOTH_OPTIONS },
  { key: 'dominoStyle', label: 'Domino Colors', options: DOMINO_STYLE_OPTIONS },
  { key: 'dominoDotStyle', label: 'Domino Dots', options: DOMINO_DOT_STYLE_OPTIONS },
  { key: 'dominoFrameStyle', label: 'Domino Frames', options: DOMINO_FRAME_STYLE_OPTIONS },
  {
    key: 'highlightStyle',
    label: 'Highlights',
    options: HIGHLIGHT_STYLE_OPTIONS
  }
];

const TABLE_FINISH_THEMES = new Set([
  'murlan-default',
  'octagon-table',
  'diamond-edge',
  'diamond_edge',
  'diamondedge',
  'oval-table'
]);

function isTableFinishTheme(themeId = '') {
  const normalized = String(themeId || '').trim().toLowerCase();
  if (!normalized) return false;
  if (TABLE_FINISH_THEMES.has(normalized)) return true;
  return (
    normalized.includes('diamond') ||
    normalized.includes('octagon') ||
    normalized.includes('oval')
  );
}

function getVisibleTableSetupSections() {
  const selectedTheme =
    TABLE_THEME_OPTIONS[appearance.tableTheme] ?? DEFAULT_TABLE_THEME_OPTION;
  const showFinishAndCloth = isTableFinishTheme(selectedTheme?.id);
  return TABLE_SETUP_SECTIONS.filter((section) => {
    if (arenaSignature?.tableOptions && ['tableTheme', 'tableWood', 'tableCloth', 'tableBase', 'chairTheme'].includes(section.key)) return false;
    if (section.key === 'tableWood' || section.key === 'tableCloth') {
      return showFinishAndCloth;
    }
    return true;
  });
}

const DOMINO_OPTIONS_BY_KEY = Object.freeze({
  tableTheme: TABLE_THEME_OPTIONS,
  tableWood: TABLE_WOOD_OPTIONS,
  tableCloth: TABLE_CLOTH_OPTIONS,
  dominoStyle: DOMINO_STYLE_OPTIONS,
  dominoDotStyle: DOMINO_DOT_STYLE_OPTIONS,
  dominoFrameStyle: DOMINO_FRAME_STYLE_OPTIONS,
  highlightStyle: HIGHLIGHT_STYLE_OPTIONS,
  chairTheme: CHAIR_THEME_OPTIONS
});


const LUDO_MATCH_DEFAULT_TABLE_THEME_ID = 'murlan-default';
const LUDO_MATCH_DEFAULT_TABLE_CLOTH_ID = 'emerald';
const LUDO_MATCH_DEFAULT_CHAIR_THEME_ID = 'dining_chair_02';

function resolveDefaultOptionId(key, options = []) {
  if (!Array.isArray(options) || options.length === 0) return null;
  if (key === 'tableTheme') {
    return (
      options.find((option) => option?.id === LUDO_MATCH_DEFAULT_TABLE_THEME_ID)?.id ||
      options[0]?.id ||
      null
    );
  }
  if (key === 'tableCloth') {
    return (
      options.find((option) => option?.id === LUDO_MATCH_DEFAULT_TABLE_CLOTH_ID)?.id ||
      options[0]?.id ||
      null
    );
  }
  if (key === 'chairTheme') {
    return (
      options.find((option) => option?.id === LUDO_MATCH_DEFAULT_CHAIR_THEME_ID)?.id ||
      options[0]?.id ||
      null
    );
  }
  return options[0]?.id || null;
}
const DOMINO_DEFAULT_UNLOCKS = Object.freeze(
  Object.entries(DOMINO_OPTIONS_BY_KEY).reduce((acc, [key, options]) => {
    const defaultId = resolveDefaultOptionId(key, options);
    acc[key] = defaultId ? [defaultId] : [];
    return acc;
  }, {})
);

const DOMINO_INVENTORY_STORAGE_KEY = 'dominoRoyalInventoryByAccount';

const copyDominoDefaults = () =>
  Object.entries(DOMINO_DEFAULT_UNLOCKS).reduce((acc, [key, values]) => {
    acc[key] = Array.isArray(values) ? [...values] : [];
    return acc;
  }, {});

const resolveDominoAccountId = (accountId) => {
  if (accountId) return accountId;
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem('accountId');
      if (stored) return stored;
    } catch (error) {
      console.warn('Failed to read Domino account id, using guest', error);
    }
  }
  return 'guest';
};

const readDominoInventories = () => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DOMINO_INVENTORY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (error) {
    console.warn('Failed to read domino inventory, resetting', error);
    return {};
  }
};

const writeDominoInventories = (payload) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DOMINO_INVENTORY_STORAGE_KEY,
      JSON.stringify(payload)
    );
  } catch (error) {
    console.warn('Failed to persist domino inventory', error);
  }
};

const normalizeDominoInventory = (rawInventory) => {
  const base = copyDominoDefaults();
  if (!rawInventory || typeof rawInventory !== 'object') return base;
  const merged = { ...base };
  Object.entries(rawInventory).forEach(([key, value]) => {
    if (!Array.isArray(value)) return;
    merged[key] = Array.from(new Set([...(merged[key] || []), ...value]));
  });
  return merged;
};

function getDominoInventory(accountId) {
  const resolvedAccountId = resolveDominoAccountId(accountId);
  const inventories = readDominoInventories();
  const normalized = normalizeDominoInventory(inventories[resolvedAccountId]);
  if (typeof window !== 'undefined') {
    writeDominoInventories({
      ...inventories,
      [resolvedAccountId]: normalized
    });
  }
  return normalized;
}

function isDominoOptionUnlocked(type, optionId, inventoryOrAccountId) {
  if (!type || !optionId) return false;
  const inventory =
    typeof inventoryOrAccountId === 'string' || !inventoryOrAccountId
      ? getDominoInventory(inventoryOrAccountId)
      : inventoryOrAccountId;
  return Array.isArray(inventory?.[type]) && inventory[type].includes(optionId);
}

const findDominoOptionIndex = (key, optionId) => {
  const options = DOMINO_OPTIONS_BY_KEY[key] || [];
  const idx = options.findIndex((opt) => opt.id === optionId);
  return idx >= 0 ? idx : 0;
};

const DEFAULT_APPEARANCE = Object.freeze(
  Object.entries(DOMINO_DEFAULT_UNLOCKS).reduce((acc, [key, values]) => {
    acc[key] = findDominoOptionIndex(key, values?.[0]);
    return acc;
  }, {})
);
const DEFAULT_DOMINO_COLOR_CUSTOMIZATION = Object.freeze({
  dominoBodyColor: null,
  dominoDotColor: null,
  dominoFrameColor: null
});
const APPEARANCE_STORAGE_KEY = 'dominoRoyalArenaAppearanceV3';
const LEGACY_APPEARANCE_KEYS = ['dominoRoyalArenaAppearanceV2', 'dominoRoyalArenaAppearance'];
const DEFAULT_TABLE_MIGRATION_KEY = 'dominoRoyalMurlanDefaultTableMigrationV3';
let appearance = { ...DEFAULT_APPEARANCE };
let dominoInventory = getDominoInventory();

function normalizeAppearance(raw) {
  const normalized = {
    ...DEFAULT_APPEARANCE,
    ...DEFAULT_DOMINO_COLOR_CUSTOMIZATION
  };
  const source = raw && typeof raw === 'object' ? raw : {};
  const limits = [
    ['tableTheme', TABLE_THEME_OPTIONS.length],
    ['tableWood', TABLE_WOOD_OPTIONS.length],
    ['tableCloth', TABLE_CLOTH_OPTIONS.length],
    ['dominoStyle', DOMINO_STYLE_OPTIONS.length],
    ['dominoDotStyle', DOMINO_DOT_STYLE_OPTIONS.length],
    ['dominoFrameStyle', DOMINO_FRAME_STYLE_OPTIONS.length],
    ['highlightStyle', HIGHLIGHT_STYLE_OPTIONS.length],
    ['chairTheme', CHAIR_THEME_OPTIONS.length]
  ];
  limits.forEach(([key, max]) => {
    const value = Number(source[key]);
    if (Number.isFinite(value)) {
      normalized[key] = Math.min(
        Math.max(0, Math.round(value)),
        Math.max(0, max - 1)
      );
    }
  });

  const selectedTableTheme = TABLE_THEME_OPTIONS[normalized.tableTheme];
  if (selectedTableTheme?.source === 'procedural' && selectedTableTheme?.id === 'murlan-default') {
    normalized.tableTheme = findDominoOptionIndex(
      'tableTheme',
      LUDO_MATCH_DEFAULT_TABLE_THEME_ID
    );
  }

  const selectedChairTheme = CHAIR_THEME_OPTIONS[normalized.chairTheme];
  if (selectedChairTheme?.source !== 'polyhaven') {
    normalized.chairTheme = findDominoOptionIndex(
      'chairTheme',
      LUDO_MATCH_DEFAULT_CHAIR_THEME_ID
    );
  }

  const parseOptionalHex = (value) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : null;
  };
  normalized.dominoBodyColor = parseOptionalHex(source.dominoBodyColor);
  normalized.dominoDotColor = parseOptionalHex(source.dominoDotColor);
  normalized.dominoFrameColor = parseOptionalHex(source.dominoFrameColor);

  return normalized;
}

function sanitizeAppearance(rawAppearance, inventory = dominoInventory) {
  const normalized = normalizeAppearance(rawAppearance);
  const next = { ...normalized };
  Object.entries(DOMINO_OPTIONS_BY_KEY).forEach(([key, options]) => {
    const option = options[next[key]] ?? options[0];
    if (!option || !isDominoOptionUnlocked(key, option.id, inventory)) {
      const fallbackId = DOMINO_DEFAULT_UNLOCKS[key]?.[0] || options[0]?.id;
      next[key] = findDominoOptionIndex(key, fallbackId);
    }
  });
  return next;
}


function forceMurlanDefaultTableAppearance(rawAppearance) {
  const next = { ...(rawAppearance || {}) };
  next.tableTheme = findDominoOptionIndex(
    'tableTheme',
    LUDO_MATCH_DEFAULT_TABLE_THEME_ID
  );
  next.tableWood = findDominoOptionIndex(
    'tableWood',
    'peelingPaintWeathered'
  );
  next.tableCloth = findDominoOptionIndex(
    'tableCloth',
    LUDO_MATCH_DEFAULT_TABLE_CLOTH_ID
  );
  return next;
}

function getUnlockedOptions(key, inventory = dominoInventory) {
  const options = DOMINO_OPTIONS_BY_KEY[key] || [];
  return options.filter((option) =>
    isDominoOptionUnlocked(key, option.id, inventory)
  );
}

const isTelegramWebView = IS_TELEGRAM_RUNTIME;
const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(
  navigator.userAgent || ''
);
const isLowMemoryDevice =
  typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;
const isLowCoreDevice =
  typeof navigator.hardwareConcurrency === 'number' &&
  navigator.hardwareConcurrency <= 4;
const isLowProfileDevice =
  isTelegramWebView || isMobileDevice || isLowMemoryDevice || isLowCoreDevice;
try {
  const keysToCheck = [APPEARANCE_STORAGE_KEY, ...LEGACY_APPEARANCE_KEYS];
  for (const key of keysToCheck) {
    const stored = window.localStorage?.getItem(key);
    if (!stored) continue;
    const parsed = JSON.parse(stored);
    if (parsed && typeof parsed === 'object') {
      appearance = sanitizeAppearance({ ...appearance, ...parsed });
      if (key !== APPEARANCE_STORAGE_KEY) {
        window.localStorage?.setItem(
          APPEARANCE_STORAGE_KEY,
          JSON.stringify(appearance)
        );
      }
      break;
    }
  }

  const hasMigratedDefaultTable =
    window.localStorage?.getItem(DEFAULT_TABLE_MIGRATION_KEY) === '1';
  if (!hasMigratedDefaultTable) {
    window.localStorage?.setItem(DEFAULT_TABLE_MIGRATION_KEY, '1');
  }

  appearance = sanitizeAppearance(appearance);
} catch (error) {
  console.warn('Failed to load Domino Royal appearance', error);
  appearance = sanitizeAppearance(appearance);
}

function adjustHexColor(hex, amount) {
  const base = new THREE.Color(hex);
  const target =
    amount >= 0 ? new THREE.Color(0xffffff) : new THREE.Color(0x000000);
  base.lerp(target, Math.min(Math.abs(amount), 1));
  return `#${base.getHexString()}`;
}

function createCarbonFiberTexture(
  renderer,
  {
    tile = 4,
    primary = '#171c24',
    secondary = '#10141c',
    highlight = 'rgba(255, 255, 255, 0.08)'
  } = {}
) {
  if (typeof document === 'undefined') {
    return null;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, size, size);

  const cell = size / 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const evenCell = ((x + y) / cell) % 2 === 0;
      ctx.fillStyle = evenCell ? primary : secondary;
      ctx.fillRect(x, y, cell, cell);

      ctx.fillStyle = evenCell
        ? 'rgba(255, 255, 255, 0.05)'
        : 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x, y + cell * 0.15);
      ctx.lineTo(x + cell * 0.85, y + cell);
      ctx.lineTo(x + cell, y + cell * 0.85);
      ctx.lineTo(x + cell * 0.15, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = highlight;
  ctx.lineWidth = cell * 0.18;
  for (let offset = -size; offset <= size * 2; offset += cell * 2) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + size, size);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.2;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
  for (let offset = -size; offset <= size * 2; offset += cell * 2) {
    ctx.beginPath();
    ctx.moveTo(offset + cell, 0);
    ctx.lineTo(offset + size + cell, size);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(tile, tile);
  const maxAnisotropy =
    (renderer?.capabilities &&
    typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? renderer.capabilities.getMaxAnisotropy()
      : renderer?.capabilities?.anisotropy) || 4;
  texture.anisotropy = Math.min(maxAnisotropy, 16);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createChairClothTexture(option, renderer) {
  if (typeof document === 'undefined') {
    return null;
  }
  const primary = option?.seatColor ?? '#8b0000';
  const accent = adjustHexColor(primary, -0.28);
  const highlight = option?.highlight ?? adjustHexColor(primary, 0.22);
  const chairClothTextureSize = getAdaptiveTextureSize(
    MURLAN_3D_ASSET_RESOLUTION.chairClothTextureSize
  );
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = chairClothTextureSize;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const shadow = adjustHexColor(accent, -0.22);
  const seam = adjustHexColor(accent, -0.35);

  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, adjustHexColor(primary, 0.2));
  gradient.addColorStop(0.5, primary);
  gradient.addColorStop(1, accent);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const spacing = canvas.width / CHAIR_CLOTH_REPEAT;
  const halfSpacing = spacing / 2;
  const lineWidth = Math.max(1.6, spacing * 0.06);

  ctx.strokeStyle = seam;
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = 0.9;
  for (
    let offset = -canvas.height;
    offset <= canvas.width + canvas.height;
    offset += spacing
  ) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset - canvas.height, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + canvas.height, canvas.height);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = adjustHexColor(highlight, 0.18);
  ctx.lineWidth = lineWidth * 0.55;
  ctx.globalAlpha = 0.55;
  for (
    let offset = -canvas.height;
    offset <= canvas.width + canvas.height;
    offset += spacing
  ) {
    ctx.beginPath();
    ctx.moveTo(offset + halfSpacing, 0);
    ctx.lineTo(offset + halfSpacing - canvas.height, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset + halfSpacing, 0);
    ctx.lineTo(offset + halfSpacing + canvas.height, canvas.height);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  const tuftRadius = Math.max(1.8, spacing * 0.08);
  for (let y = -spacing; y <= canvas.height + spacing; y += spacing) {
    for (let x = -spacing; x <= canvas.width + spacing; x += spacing) {
      ctx.beginPath();
      ctx.ellipse(
        x + halfSpacing,
        y + halfSpacing,
        tuftRadius,
        tuftRadius * 0.85,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  const sheenGradient = ctx.createRadialGradient(
    canvas.width * 0.28,
    canvas.height * 0.32,
    canvas.width * 0.05,
    canvas.width * 0.28,
    canvas.height * 0.32,
    canvas.width * 0.75
  );
  sheenGradient.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
  sheenGradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  sheenGradient.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  ctx.fillStyle = sheenGradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  ctx.globalAlpha = 0.08;
  for (let y = 0; y < canvas.height; y += 2) {
    for (let x = 0; x < canvas.width; x += 2) {
      ctx.fillStyle = Math.random() > 0.5 ? highlight : shadow;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(CHAIR_CLOTH_REPEAT, CHAIR_CLOTH_REPEAT);
  texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createChairFabricMaterial(option, renderer) {
  const texture = createChairClothTexture(option, renderer);
  const primary = option?.seatColor ?? '#8b0000';
  const sheenColor = option?.highlight ?? adjustHexColor(primary, 0.2);
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(adjustHexColor(primary, 0.04)),
    map: texture,
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.48,
    clearcoatRoughness: 0.28,
    sheen: 0.18
  });
  if ('sheenColor' in material) {
    material.sheenColor.set(sheenColor);
  }
  if ('sheenRoughness' in material) {
    material.sheenRoughness = 0.32;
  }
  if ('specularIntensity' in material) {
    material.specularIntensity = 0.65;
  }
  return material;
}

const CHAIR_DIMENSIONS = Object.freeze({
  seatWidth: SEAT_WIDTH,
  seatDepth: SEAT_DEPTH,
  seatThickness: SEAT_THICKNESS,
  backHeight: BACK_HEIGHT,
  backThickness: BACK_THICKNESS,
  armHeight: ARM_HEIGHT,
  armThickness: ARM_THICKNESS,
  armDepth: ARM_DEPTH,
  columnHeight: COLUMN_HEIGHT,
  baseThickness: BASE_THICKNESS,
  columnRadiusTop: COLUMN_RADIUS_TOP,
  columnRadiusBottom: COLUMN_RADIUS_BOTTOM,
  baseRadius: BASE_RADIUS,
  footRingRadius: FOOT_RING_RADIUS,
  footRingTube: FOOT_RING_TUBE
});

function createDominoChair(option, renderer, sharedMaterials = null) {
  const material =
    sharedMaterials?.fabric ?? createChairFabricMaterial(option, renderer);
  const legMaterial =
    sharedMaterials?.leg ??
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(option?.legColor ?? '#1f1f1f'),
      metalness: 0.6,
      roughness: 0.35
    });
  const metalAccent =
    sharedMaterials?.accent ??
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a2a2a'),
      metalness: 0.75,
      roughness: 0.32
    });

  const group = new THREE.Group();
  const dims = CHAIR_DIMENSIONS;

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(
      dims.baseRadius,
      dims.baseRadius * 1.02,
      dims.baseThickness,
      32
    ),
    legMaterial
  );
  base.position.y = dims.baseThickness / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(
      dims.columnRadiusBottom,
      dims.columnRadiusTop,
      dims.columnHeight,
      24
    ),
    legMaterial
  );
  column.position.y = dims.baseThickness + dims.columnHeight / 2;
  column.castShadow = true;
  column.receiveShadow = true;
  group.add(column);

  const footRing = new THREE.Mesh(
    new THREE.TorusGeometry(dims.footRingRadius, dims.footRingTube, 16, 48),
    metalAccent
  );
  footRing.rotation.x = Math.PI / 2;
  footRing.position.y = dims.baseThickness + dims.columnHeight * 0.45;
  footRing.castShadow = true;
  group.add(footRing);

  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(dims.seatWidth, dims.seatThickness, dims.seatDepth),
    material
  );
  seat.position.y =
    dims.baseThickness + dims.columnHeight + dims.seatThickness / 2;
  seat.castShadow = true;
  seat.receiveShadow = true;
  group.add(seat);

  const cushion = new THREE.Mesh(
    new THREE.BoxGeometry(
      dims.seatWidth * 0.92,
      dims.seatThickness * 0.6,
      dims.seatDepth * 0.92
    ),
    material
  );
  cushion.position.y = seat.position.y + dims.seatThickness * 0.2;
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(
      dims.seatWidth * 0.98,
      dims.backHeight,
      dims.backThickness
    ),
    material
  );
  back.position.set(
    0,
    seat.position.y + dims.backHeight / 2 - dims.seatThickness / 2,
    dims.seatDepth / 2 - dims.backThickness / 2
  );
  back.castShadow = true;
  back.receiveShadow = true;
  group.add(back);

  const armGeo = new THREE.BoxGeometry(
    dims.armThickness,
    dims.armHeight,
    dims.armDepth
  );
  const armY = seat.position.y + dims.armHeight / 2 - dims.seatThickness * 0.25;
  const armOffsetZ = (dims.armDepth - dims.seatDepth) / 2;
  const armLeft = new THREE.Mesh(armGeo, material);
  armLeft.position.set(
    -dims.seatWidth / 2 + dims.armThickness / 2,
    armY,
    armOffsetZ
  );
  armLeft.castShadow = true;
  armLeft.receiveShadow = true;
  group.add(armLeft);
  const armRight = new THREE.Mesh(armGeo, material);
  armRight.position.set(
    dims.seatWidth / 2 - dims.armThickness / 2,
    armY,
    armOffsetZ
  );
  armRight.castShadow = true;
  armRight.receiveShadow = true;
  group.add(armRight);

  const armCapGeo = new THREE.BoxGeometry(
    dims.armThickness * 0.9,
    dims.armThickness * 0.35,
    dims.armDepth * 0.92
  );
  const armCapY = armY + dims.armHeight / 2 - (dims.armThickness * 0.35) / 2;
  const armCapLeft = new THREE.Mesh(armCapGeo, material);
  armCapLeft.position.set(armLeft.position.x, armCapY, armOffsetZ * 0.94);
  armCapLeft.castShadow = true;
  armCapLeft.receiveShadow = true;
  group.add(armCapLeft);
  const armCapRight = new THREE.Mesh(armCapGeo, material);
  armCapRight.position.set(armRight.position.x, armCapY, armOffsetZ * 0.94);
  armCapRight.castShadow = true;
  armCapRight.receiveShadow = true;
  group.add(armCapRight);

  const columnCap = new THREE.Mesh(
    new THREE.CylinderGeometry(
      dims.columnRadiusTop * 1.05,
      dims.columnRadiusTop * 1.05,
      0.02,
      24
    ),
    metalAccent
  );
  columnCap.position.y = dims.baseThickness + dims.columnHeight + 0.01;
  columnCap.castShadow = true;
  columnCap.receiveShadow = true;
  group.add(columnCap);

  return group;
}

/* ---------- World / Groups ---------- */
const arenaG = new THREE.Group();
scene.add(arenaG);
// The wrapper injects the shared factory. Keep every mesh, shader and
// reflection target in the same Three namespace as the public runtime.
const placementAnimations = [];
const venue = installTonPlayGramArena(scene, renderer, {
  three: THREE, game: 'Domino Royal', radius: TABLE_RADIUS * 2.85, floorY: -.01,
  focusObject: () => placementAnimations[0]?.mesh,
  readout(show) {
    const won = gameFinished ? winnerIndex ?? lastHandWinnerIndex : null;
    if (gameFinished && won == null) return show('ROUND', 'END', 'WIN', '–');
    const index = won ?? current;
    const player = players[index];
    if (player) show(won == null ? 'TURN' : 'WIN', index + 1, 'TILES', player.hand.length, 0);
  },
  unitsPerMetre: TABLE_HEIGHT / 0.76,
  tableSize: [TABLE_RADIUS * 2, TABLE_RADIUS * 2]
});

const TABLE_OCTAGON_ROTATION = Math.PI / 8;
const tableG = new THREE.Group();
arenaG.add(tableG);
tableG.rotation.y = 0;
const proceduralTableG = new THREE.Group();
proceduralTableG.rotation.y = TABLE_OCTAGON_ROTATION;
proceduralTableG.scale.x = TABLE_LEFT_RIGHT_SHRINK_FACTOR;
tableG.add(proceduralTableG);
const piecesG = new THREE.Group();
tableG.add(piecesG);
const tableThemeG = new THREE.Group();
tableThemeG.rotation.y = TABLE_OCTAGON_ROTATION;
tableThemeG.scale.x = TABLE_LEFT_RIGHT_SHRINK_FACTOR;
arenaG.add(tableThemeG);

/* ---------- Arena Dressings (Carpet & Walls) ---------- */
let hallwayDoorState = null;
let hallwayDoorZ = 0;
let walkwayEntryZ = TABLE_RADIUS * 2.4;
let arenaFloorMesh = null;
let arenaCarpetMesh = null;

if (!USE_MINIMAL_STAGE) {
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(FLOOR_RADIUS, 96),
    new THREE.MeshStandardMaterial({
      color: 0x0b1120,
      roughness: 0.92,
      metalness: 0.12
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  arenaG.add(floor);
  arenaFloorMesh = floor;

  const carpetTextures = getPoolCarpetTextures(renderer);
  const carpetMat = new THREE.MeshStandardMaterial({
    color: 0x8c2a2e,
    roughness: 0.9,
    metalness: 0.025
  });
  if (carpetTextures.map) {
    carpetMat.map = carpetTextures.map;
    carpetMat.map.needsUpdate = true;
    carpetMat.map.repeat.set(5, 5);
  }
  if (carpetTextures.bump) {
    carpetMat.bumpMap = carpetTextures.bump;
    carpetMat.bumpScale = 0.18;
    carpetMat.bumpMap.needsUpdate = true;
    carpetMat.bumpMap.repeat.set(5, 5);
  }
  const carpet = new THREE.Mesh(
    new THREE.CircleGeometry(CARPET_RADIUS, 96),
    carpetMat
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.y = 0.01;
  carpet.receiveShadow = true;
  arenaG.add(carpet);
  arenaCarpetMesh = carpet;

  const wallMaterial = new THREE.MeshStandardMaterial({
    color: 0xb9ddff,
    roughness: 0.88,
    metalness: 0.06,
    side: THREE.DoubleSide
  });
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(
      ARENA_WALL_INNER_RADIUS,
      ARENA_WALL_INNER_RADIUS * 1.02,
      ARENA_WALL_HEIGHT,
      80,
      1,
      true
    ),
    wallMaterial
  );
  wall.position.y = ARENA_WALL_CENTER_Y;
  wall.receiveShadow = false;
  wall.castShadow = false;
  arenaG.add(wall);

  const ARENA_DOOR_DIMENSIONS = Object.freeze({
    width: 2.8,
    height: 3.4,
    thickness: 0.12
  });
  const carbonFiberTextureBase = createCarbonFiberTexture(renderer, {
    tile: 4.5
  });
  const hallwayDoorTexture = carbonFiberTextureBase
    ? carbonFiberTextureBase.clone()
    : null;
  if (hallwayDoorTexture) {
    hallwayDoorTexture.repeat.set(2.6, 2.8);
    hallwayDoorTexture.needsUpdate = true;
  }
  const hallwayDoorMaterialConfig = {
    color: 0x1a1f26,
    roughness: 0.32,
    metalness: 0.55,
    envMapIntensity: 1.05
  };
  if (hallwayDoorTexture) {
    hallwayDoorMaterialConfig.map = hallwayDoorTexture;
  }
  const hallwayDoorMaterial = new THREE.MeshStandardMaterial(
    hallwayDoorMaterialConfig
  );
  const hallwayHandleMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd87c,
    metalness: 1,
    roughness: 0.18,
    emissive: 0xffeab5,
    emissiveIntensity: dimIntensity(0.28)
  });
  hallwayDoorZ =
    ARENA_WALL_INNER_RADIUS - ARENA_DOOR_DIMENSIONS.thickness * 0.5;
  const hallwayDoorPivot = new THREE.Group();
  hallwayDoorPivot.position.set(
    -ARENA_DOOR_DIMENSIONS.width / 2,
    ARENA_DOOR_DIMENSIONS.height / 2,
    hallwayDoorZ
  );

  const hallwayDoor = new THREE.Mesh(
    new THREE.BoxGeometry(
      ARENA_DOOR_DIMENSIONS.width,
      ARENA_DOOR_DIMENSIONS.height,
      ARENA_DOOR_DIMENSIONS.thickness
    ),
    hallwayDoorMaterial
  );
  hallwayDoor.castShadow = true;
  hallwayDoor.receiveShadow = true;
  hallwayDoor.position.set(ARENA_DOOR_DIMENSIONS.width / 2, 0, 0);
  hallwayDoorPivot.add(hallwayDoor);

  const hallwayHandlePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.46, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0xffd87c,
      metalness: 0.95,
      roughness: 0.18,
      emissive: 0xffe6aa,
      emissiveIntensity: dimIntensity(0.32)
    })
  );
  hallwayHandlePlate.position.set(
    ARENA_DOOR_DIMENSIONS.width - 0.6,
    -0.35,
    ARENA_DOOR_DIMENSIONS.thickness / 2 - 0.005
  );
  hallwayHandlePlate.castShadow = false;
  hallwayHandlePlate.receiveShadow = false;
  hallwayDoor.add(hallwayHandlePlate);

  const hallwayHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.3, 24),
    hallwayHandleMaterial
  );
  hallwayHandle.rotation.z = Math.PI / 2;
  hallwayHandle.position.set(
    ARENA_DOOR_DIMENSIONS.width - 0.6,
    -0.35,
    ARENA_DOOR_DIMENSIONS.thickness / 2 + 0.03
  );
  hallwayHandle.castShadow = true;
  hallwayHandle.receiveShadow = false;
  hallwayDoor.add(hallwayHandle);

  const hallwayDoorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(
      ARENA_DOOR_DIMENSIONS.width + 0.32,
      ARENA_DOOR_DIMENSIONS.height + 0.28,
      ARENA_DOOR_DIMENSIONS.thickness * 0.8
    ),
    new THREE.MeshStandardMaterial({
      color: 0xf2d79b,
      roughness: 0.18,
      metalness: 0.94,
      emissive: 0xffe4b5,
      emissiveIntensity: dimIntensity(0.4)
    })
  );
  hallwayDoorFrame.position.set(
    ARENA_DOOR_DIMENSIONS.width / 2,
    0,
    -ARENA_DOOR_DIMENSIONS.thickness * 0.45
  );
  hallwayDoorFrame.castShadow = false;
  hallwayDoorFrame.receiveShadow = false;
  hallwayDoorPivot.add(hallwayDoorFrame);

  const hallwayDoorGroup = new THREE.Group();
  hallwayDoorGroup.add(hallwayDoorPivot);
  arenaG.add(hallwayDoorGroup);

  const ARENA_WALKWAY_LENGTH = 14;
  const ARENA_WALKWAY_WIDTH = 4.2;
  const walkwayFloorMaterial = new THREE.MeshStandardMaterial({
    color: 0x08090f,
    roughness: 0.24,
    metalness: 0.72,
    envMapIntensity: 1.1
  });
  const walkwayFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_WALKWAY_WIDTH, ARENA_WALKWAY_LENGTH),
    walkwayFloorMaterial
  );
  walkwayFloor.rotation.x = -Math.PI / 2;
  walkwayFloor.position.set(
    0,
    0.005,
    hallwayDoorZ +
      ARENA_WALKWAY_LENGTH / 2 -
      ARENA_DOOR_DIMENSIONS.thickness * 0.5
  );
  walkwayFloor.receiveShadow = true;
  arenaG.add(walkwayFloor);

  const walkwayRunnerMaterialConfig = {
    color: new THREE.Color(carpetMat.color.getHex()),
    roughness: carpetMat.roughness,
    metalness: carpetMat.metalness
  };
  if (carpetTextures.map) {
    const walkwayMap = carpetTextures.map.clone();
    walkwayMap.wrapS = walkwayMap.wrapT = THREE.RepeatWrapping;
    walkwayMap.repeat.set(
      ARENA_WALKWAY_WIDTH / 1.6,
      ARENA_WALKWAY_LENGTH / 3.2
    );
    walkwayMap.colorSpace = THREE.SRGBColorSpace;
    walkwayMap.needsUpdate = true;
    walkwayRunnerMaterialConfig.map = walkwayMap;
  }
  if (carpetTextures.bump) {
    const walkwayBump = carpetTextures.bump.clone();
    walkwayBump.wrapS = walkwayBump.wrapT = THREE.RepeatWrapping;
    walkwayBump.repeat.set(
      ARENA_WALKWAY_WIDTH / 1.6,
      ARENA_WALKWAY_LENGTH / 3.2
    );
    walkwayBump.needsUpdate = true;
    walkwayRunnerMaterialConfig.bumpMap = walkwayBump;
    walkwayRunnerMaterialConfig.bumpScale = 0.18;
  }
  const walkwayRunner = new THREE.Mesh(
    new THREE.PlaneGeometry(
      ARENA_WALKWAY_WIDTH * 0.42,
      ARENA_WALKWAY_LENGTH * 0.92
    ),
    new THREE.MeshStandardMaterial(walkwayRunnerMaterialConfig)
  );
  walkwayRunner.rotation.x = -Math.PI / 2;
  walkwayRunner.position.set(
    0,
    walkwayFloor.position.y + 0.008,
    walkwayFloor.position.z
  );
  walkwayRunner.receiveShadow = true;
  arenaG.add(walkwayRunner);

  const walkwayTrimMat = new THREE.MeshStandardMaterial({
    color: 0xba7c2c,
    roughness: 0.26,
    metalness: 0.88,
    emissive: 0xffc978,
    emissiveIntensity: dimIntensity(0.25)
  });
  const walkwayTrimGeo = new THREE.BoxGeometry(
    ARENA_WALKWAY_WIDTH + 0.2,
    0.12,
    0.4
  );
  const walkwayFrontTrim = new THREE.Mesh(walkwayTrimGeo, walkwayTrimMat);
  walkwayFrontTrim.position.set(0, 0.06, hallwayDoorZ - 0.2);
  walkwayFrontTrim.castShadow = false;
  walkwayFrontTrim.receiveShadow = false;
  arenaG.add(walkwayFrontTrim);
  const walkwayOuterTrim = walkwayFrontTrim.clone();
  walkwayOuterTrim.position.z =
    walkwayFloor.position.z + ARENA_WALKWAY_LENGTH / 2 - 0.2;
  arenaG.add(walkwayOuterTrim);

  const walkwaySideGeo = new THREE.BoxGeometry(0.35, 1.2, ARENA_WALKWAY_LENGTH);
  const walkwayWallTexture = textureLoader.load(
    'https://images.unsplash.com/photo-1549187774-b4e9b0445b41?auto=format&fit=crop&w=1600&q=80'
  );
  walkwayWallTexture.wrapS = THREE.RepeatWrapping;
  walkwayWallTexture.wrapT = THREE.RepeatWrapping;
  walkwayWallTexture.colorSpace = THREE.SRGBColorSpace;
  walkwayWallTexture.repeat.set(ARENA_WALKWAY_LENGTH / 2.2, 1.4);
  const walkwaySideMat = new THREE.MeshStandardMaterial({
    map: walkwayWallTexture,
    roughness: 0.48,
    metalness: 0.4,
    envMapIntensity: 0.8
  });
  const walkwaySideAccentGeo = new THREE.BoxGeometry(
    0.12,
    0.9,
    ARENA_WALKWAY_LENGTH - 0.6
  );
  const walkwaySideAccentMat = new THREE.MeshStandardMaterial({
    color: 0x321c46,
    roughness: 0.32,
    metalness: 0.58,
    emissive: 0xffb964,
    emissiveIntensity: dimIntensity(0.4)
  });
  const walkwaySideCrownGeo = new THREE.BoxGeometry(
    0.38,
    0.1,
    ARENA_WALKWAY_LENGTH
  );
  const walkwaySideCrownMat = new THREE.MeshStandardMaterial({
    color: 0xf2c36b,
    roughness: 0.22,
    metalness: 0.94
  });

  function createWalkwaySide(offsetX) {
    const sideGroup = new THREE.Group();
    const base = new THREE.Mesh(walkwaySideGeo, walkwaySideMat);
    base.castShadow = true;
    base.receiveShadow = true;
    sideGroup.add(base);

    const accent = new THREE.Mesh(walkwaySideAccentGeo, walkwaySideAccentMat);
    accent.position.set(offsetX > 0 ? -0.11 : 0.11, 0, 0);
    accent.castShadow = false;
    accent.receiveShadow = true;
    sideGroup.add(accent);

    const crown = new THREE.Mesh(walkwaySideCrownGeo, walkwaySideCrownMat);
    crown.position.y = 0.55;
    crown.castShadow = true;
    crown.receiveShadow = false;
    sideGroup.add(crown);

    const lightStripGeo = new THREE.BoxGeometry(
      0.18,
      0.08,
      ARENA_WALKWAY_LENGTH - 0.4
    );
    const lightStripMat = new THREE.MeshStandardMaterial({
      color: 0xffd27e,
      emissive: 0xfff1b5,
      emissiveIntensity: dimIntensity(0.85),
      metalness: 0.7,
      roughness: 0.18
    });
    const lightStrip = new THREE.Mesh(lightStripGeo, lightStripMat);
    lightStrip.position.set(offsetX > 0 ? -0.14 : 0.14, -0.25, 0);
    lightStrip.castShadow = false;
    lightStrip.receiveShadow = false;
    sideGroup.add(lightStrip);

    sideGroup.position.set(offsetX, 0.6, walkwayFloor.position.z);
    arenaG.add(sideGroup);
    return sideGroup;
  }

  const walkwaySideLeft = createWalkwaySide(-ARENA_WALKWAY_WIDTH / 2 - 0.175);
  const walkwaySideRight = createWalkwaySide(ARENA_WALKWAY_WIDTH / 2 + 0.175);

  const walkwayPortalHeaderTexture = carbonFiberTextureBase
    ? carbonFiberTextureBase.clone()
    : null;
  if (walkwayPortalHeaderTexture) {
    walkwayPortalHeaderTexture.repeat.set(
      (ARENA_WALKWAY_WIDTH + 0.4) / 1.4,
      1.6
    );
    walkwayPortalHeaderTexture.needsUpdate = true;
  }
  const walkwayPortalHeaderMaterialConfig = {
    color: 0x1c1f26,
    metalness: 0.68,
    roughness: 0.28,
    emissive: 0x140812,
    emissiveIntensity: dimIntensity(0.35),
    envMapIntensity: 0.9
  };
  if (walkwayPortalHeaderTexture) {
    walkwayPortalHeaderMaterialConfig.map = walkwayPortalHeaderTexture;
  }
  const walkwayPortalHeader = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_WALKWAY_WIDTH + 0.4, 0.22, 0.5),
    new THREE.MeshStandardMaterial(walkwayPortalHeaderMaterialConfig)
  );
  walkwayPortalHeader.position.set(0, 1.42, hallwayDoorZ - 0.05);
  walkwayPortalHeader.castShadow = true;
  arenaG.add(walkwayPortalHeader);

  const walkwayPortalCrown = new THREE.Mesh(
    new THREE.TorusGeometry((ARENA_WALKWAY_WIDTH + 0.4) / 2, 0.05, 16, 48),
    new THREE.MeshStandardMaterial({
      color: 0xf7d891,
      emissive: 0xffeeba,
      emissiveIntensity: dimIntensity(0.6),
      metalness: 0.92,
      roughness: 0.15
    })
  );
  walkwayPortalCrown.rotation.x = Math.PI / 2;
  walkwayPortalCrown.position.set(0, 1.52, hallwayDoorZ - 0.12);
  walkwayPortalCrown.castShadow = false;
  arenaG.add(walkwayPortalCrown);

  const walkwayCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(
      ARENA_WALKWAY_WIDTH + 0.8,
      ARENA_WALKWAY_LENGTH + 1.2
    ),
    new THREE.MeshStandardMaterial({
      color: 0x18111f,
      side: THREE.DoubleSide,
      roughness: 0.35,
      metalness: 0.45,
      emissive: 0x1a0a13,
      emissiveIntensity: dimIntensity(0.28)
    })
  );
  walkwayCeiling.rotation.x = Math.PI / 2;
  walkwayCeiling.position.set(0, 1.95, walkwayFloor.position.z);
  walkwayCeiling.receiveShadow = false;
  arenaG.add(walkwayCeiling);

  const chandelier = new THREE.Group();
  const chandelierRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.08, 24, 64),
    new THREE.MeshStandardMaterial({
      color: 0xf2d79b,
      emissive: 0xfff0c5,
      emissiveIntensity: dimIntensity(0.8),
      metalness: 0.9,
      roughness: 0.18
    })
  );
  chandelier.add(chandelierRing);
  const chandelierCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.16, 0.6, 24),
    new THREE.MeshStandardMaterial({
      color: 0x21142d,
      metalness: 0.65,
      roughness: 0.28,
      emissive: 0x110712,
      emissiveIntensity: dimIntensity(0.3)
    })
  );
  chandelierCore.position.y = -0.35;
  chandelier.add(chandelierCore);
  chandelier.position.set(
    0,
    walkwayCeiling.position.y - 0.18,
    walkwayFloor.position.z
  );
  arenaG.add(chandelier);

  const walkwayFrontLight = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_WALKWAY_WIDTH + 0.25, 0.08, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xffd89a,
      emissive: 0xffecb3,
      emissiveIntensity: dimIntensity(0.9),
      metalness: 0.78,
      roughness: 0.22
    })
  );
  walkwayFrontLight.position.set(0, 0.18, hallwayDoorZ + 0.18);
  arenaG.add(walkwayFrontLight);
  const walkwayRearLight = walkwayFrontLight.clone();
  walkwayRearLight.position.z =
    walkwayFloor.position.z + ARENA_WALKWAY_LENGTH / 2 - 0.25;
  arenaG.add(walkwayRearLight);

  const hallwayAmbient = new THREE.PointLight(
    0xffe2b5,
    dimIntensity(1.3),
    18,
    1.8
  );
  hallwayAmbient.position.set(
    0,
    walkwayCeiling.position.y - 0.05,
    walkwayFloor.position.z
  );
  hallwayAmbient.castShadow = true;
  arenaG.add(hallwayAmbient);

  hallwayDoorState = {
    pivot: hallwayDoorPivot,
    openAngle: THREE.MathUtils.degToRad(100),
    closedAngle: 0
  };
  const walkwayFarZ = walkwayFloor.position.z + ARENA_WALKWAY_LENGTH / 2;
  walkwayEntryZ = walkwayFarZ + 1.5;
}

function easeInOutCubic(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

let entrySequenceActive = false;
let entryStartTime = 0;
let entryCameraCurve = null;
let entryTargetCurve = null;
const ENTRY_TOTAL_DURATION = 6500;
const ENTRY_SEAT_REMOVAL_PROGRESS = 0.78;

function configureEntryCurves(finalPosition, target = CAMERA_TARGET) {
  const approachHeight = 1.55;
  const interiorHeight = CHAIR_BASE_HEIGHT + SEAT_THICKNESS + 0.35;
  entryCameraCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, approachHeight, walkwayEntryZ),
      new THREE.Vector3(0, approachHeight, hallwayDoorZ + 0.6),
      new THREE.Vector3(0, interiorHeight, hallwayDoorZ - 3.4),
      finalPosition.clone()
    ],
    false,
    'catmullrom',
    0.45
  );
  entryTargetCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 1.35, hallwayDoorZ - 1.4),
      new THREE.Vector3(0, interiorHeight, hallwayDoorZ - 2.8),
      target.clone()
    ],
    false,
    'catmullrom',
    0.45
  );
}

function startHallwayEntry() {
  fitCamera();
  const target = getActiveCameraTarget();
  const finalDesired = clampCameraPosition(
    getDesiredCameraPosition(target),
    target
  );
  configureEntryCurves(finalDesired, target);
  entrySequenceActive = true;
  entryStartTime = performance.now();
  controls.enabled = false;
  cameraHasUserControl = false;
  if (entryCameraCurve) {
    const startPoint = entryCameraCurve.getPoint(0);
    camera.position.copy(startPoint);
  }
  if (entryTargetCurve) {
    controls.target.copy(entryTargetCurve.getPoint(0));
  } else {
    controls.target.copy(CAMERA_TARGET);
  }
  if (hallwayDoorState) {
    hallwayDoorState.pivot.rotation.y = hallwayDoorState.closedAngle;
  }
}

function updateEntrySequence(now) {
  if (!entrySequenceActive) {
    return;
  }
  const timestamp = Number.isFinite(now) ? now : performance.now();
  const elapsed = Math.max(0, timestamp - entryStartTime);
  const progress = Math.min(elapsed / ENTRY_TOTAL_DURATION, 1);

  const doorPhase = easeInOutCubic(Math.min(progress / 0.35, 1));
  if (hallwayDoorState?.pivot) {
    const angle = THREE.MathUtils.lerp(
      hallwayDoorState.closedAngle,
      hallwayDoorState.closedAngle - hallwayDoorState.openAngle,
      doorPhase
    );
    hallwayDoorState.pivot.rotation.y = angle;
  }

  if (entryCameraCurve) {
    const cameraPhase = easeInOutCubic(
      Math.min(Math.max((progress - 0.05) / 0.85, 0), 1)
    );
    const point = entryCameraCurve.getPoint(cameraPhase);
    camera.position.copy(point);
  }

  if (entryTargetCurve) {
    const targetPhase = easeInOutCubic(
      Math.min(Math.max((progress - 0.08) / 0.75, 0), 1)
    );
    const targetPoint = entryTargetCurve.getPoint(targetPhase);
    controls.target.copy(targetPoint);
  }

  if (
    shouldRunHallwayEntry &&
    seatLabelShouldDisplay &&
    progress >= ENTRY_SEAT_REMOVAL_PROGRESS
  ) {
    disposeSeatLabel();
  }

  if (progress >= 1) {
    entrySequenceActive = false;
    controls.target.copy(CAMERA_TARGET);
    if (shouldRunHallwayEntry && seatLabelShouldDisplay) {
      disposeSeatLabel();
    }
    positionCameraForViewport({ force: true });
  }
}

/* ---------- Shapes & Table Build ---------- */
function createRegularPolygonShape(sides = 8, radius = 1) {
  const shape = new THREE.Shape();
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  return shape;
}

function makeClothTexture({
  top = '#155c2a',
  bottom = '#0b3a1d',
  border = '#041f10'
} = {}) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom ?? top);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const highlight = adjustHexColor(top, 0.12);
  const shadow = adjustHexColor(bottom ?? top, -0.12);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      ctx.globalAlpha = 0.04 + Math.random() * 0.04;
      ctx.fillStyle = Math.random() > 0.5 ? highlight : shadow;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const centerGradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.6
  );
  centerGradient.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  centerGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = centerGradient;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const baseRepeat = 12;
  const scaledRepeat = baseRepeat * 30 * 6 * 4;
  texture.repeat.set(scaledRepeat, scaledRepeat);
  const maxAnisotropy =
    renderer?.capabilities?.getMaxAnisotropy?.() ??
    renderer?.capabilities?.anisotropy ??
    4;
  texture.anisotropy = Math.min(maxAnisotropy, 16);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function roundedRectAbs(width, height, radius) {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(Math.max(radius, 0), Math.min(hw, hh));
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  shape.closePath();
  return shape;
}

const tableMaterials = {
  top: new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.12 }),
  rim: new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.14 }),
  accent: new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.32 }),
  felt: new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }),
  base: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.65 }),
  column: new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.72 }),
  trim: new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.85 })
};

function updateTableMaterials() {
  const wood =
    TABLE_WOOD_OPTIONS[appearance.tableWood] ?? TABLE_WOOD_OPTIONS[0];
  const signatureVeneer = arenaSignature?.tableOptions?.woodOption?.color;
  const { preset, grain } = resolveWoodComponents(wood);
  const mapped = signatureVeneer ? new THREE.Color(signatureVeneer)
    .getHSL({}, THREE.SRGBColorSpace) : null;
  const sharedKey = `domino-wood-${signatureVeneer ?? wood?.id ?? preset.id ?? 'default'}`;
  applyWoodTextures(tableMaterials.top, {
    hue: mapped ? mapped.h * 360 : preset.hue,
    sat: mapped ? mapped.s * 100 : preset.sat,
    light: mapped ? mapped.l * 100 : preset.light,
    contrast: preset.contrast,
    repeat: grain?.frame?.repeat ?? grain?.rail?.repeat ?? { x: 0.24, y: 0.38 },
    rotation: grain?.frame?.rotation ?? 0,
    textureSize: grain?.frame?.textureSize ?? DEFAULT_WOOD_TEXTURE_SIZE,
    roughnessBase: 0.16,
    roughnessVariance: 0.28,
    sharedKey,
    mapUrl: mapped ? undefined : grain?.frame?.mapUrl ?? grain?.rail?.mapUrl,
    roughnessMapUrl:
      mapped ? undefined : grain?.frame?.roughnessMapUrl ?? grain?.rail?.roughnessMapUrl,
    normalMapUrl: mapped ? undefined : grain?.frame?.normalMapUrl ?? grain?.rail?.normalMapUrl
  });
  applyWoodTextures(tableMaterials.rim, {
    hue: mapped ? mapped.h * 360 : preset.hue,
    sat: mapped ? mapped.s * 100 : preset.sat,
    light: mapped ? mapped.l * 100 : preset.light,
    contrast: preset.contrast,
    repeat: grain?.rail?.repeat ?? grain?.frame?.repeat ?? { x: 0.12, y: 0.62 },
    rotation: grain?.rail?.rotation ?? 0,
    textureSize: grain?.rail?.textureSize ?? DEFAULT_WOOD_TEXTURE_SIZE,
    roughnessBase: 0.18,
    roughnessVariance: 0.32,
    sharedKey,
    mapUrl: mapped ? undefined : grain?.rail?.mapUrl ?? grain?.frame?.mapUrl,
    roughnessMapUrl:
      mapped ? undefined : grain?.rail?.roughnessMapUrl ?? grain?.frame?.roughnessMapUrl,
    normalMapUrl: mapped ? undefined : grain?.rail?.normalMapUrl ?? grain?.frame?.normalMapUrl
  });
  if (!tableMaterials.top.map) {
    tableMaterials.top.color.set(signatureVeneer ?? wood.baseHex);
  }
  if (!tableMaterials.rim.map) {
    tableMaterials.rim.color.set(signatureVeneer ?? wood.rimHex ?? wood.baseHex);
  }
  tableMaterials.accent.color.set(arenaSignature?.tableOptions?.baseOption?.trimColor ?? wood.accentHex);
  tableMaterials.accent.needsUpdate = true;

  const cloth =
    arenaSignature?.tableOptions?.clothOption ?? TABLE_CLOTH_OPTIONS[appearance.tableCloth] ?? TABLE_CLOTH_OPTIONS[0];
  tableMaterials.felt.color.set(0xffffff);
  tableMaterials.felt.emissive.set(
    cloth.emissive ?? adjustHexColor(cloth.feltTop, 0.2)
  );
  tableMaterials.felt.emissiveIntensity = dimIntensity(
    cloth.emissiveIntensity ?? 0.34
  );
  if (tableMaterials.felt.map) {
    tableMaterials.felt.map.dispose();
  }
  tableMaterials.felt.map = makeClothTexture({
    top: cloth.feltTop,
    bottom: cloth.feltBottom,
    border: cloth.border
  });
  tableMaterials.felt.map.needsUpdate = true;
  tableMaterials.felt.needsUpdate = true;

  const base =
    TABLE_BASE_OPTIONS[appearance.tableBase] ?? TABLE_BASE_OPTIONS[0];
  tableMaterials.base.color.set(arenaSignature?.tableOptions?.baseOption?.baseColor ?? base.base);
  tableMaterials.column.color.set(arenaSignature?.tableOptions?.baseOption?.columnColor ?? arenaSignature?.tableOptions?.baseOption?.baseColor ?? base.column);
  tableMaterials.trim.color.set(arenaSignature?.tableOptions?.baseOption?.trimColor ?? base.trim);
}
updateTableMaterials();

function disposeObjectResources(object, { disposeTextures = true } = {}) {
  if (!object) return;
  object.traverse((child) => {
    if (!child.isMesh) return;
    if (child.geometry?.dispose) child.geometry.dispose();
    const mats = Array.isArray(child.material)
      ? child.material
      : [child.material];
    mats.forEach((mat) => {
      if (!mat) return;
      if (disposeTextures && mat.map && mat.map.dispose) {
        mat.map.dispose();
      }
      mat.dispose?.();
    });
  });
}

const LEGACY_NON_OCTAGON_TABLE_ROTATION = THREE.MathUtils.degToRad(4.1);
const STRAIGHT_TABLE_ROTATION = 0;
const NON_OCTAGON_TABLE_SIDE_SHRINK = 0.9;
const LEGACY_NON_OCTAGON_TABLE_SIDE_SHRINK = 0.94;
const GOTHIC_BASELINE_TABLE_THEME_ID = 'gothic_coffee_table';
const TABLE_PLAYFIELD_SIDE_EXPANSION = 1.08;
const NON_GOTHIC_TABLE_WIDTH_BOOST = 1.12;
const COFFEE_TABLE_TOP_BOTTOM_WIDTH_BOOST = 1.08;
const MODERN_COFFEE_LEFT_RIGHT_WIDTH_BOOST = 1.08;

function shouldKeepOriginalTableTransform(themeId = '') {
  const normalized = String(themeId || '').trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === 'murlan-default' ||
    normalized.includes('octagon') ||
    normalized.includes('oval') ||
    normalized.includes('diamond')
  );
}

function getTableAxisScale(themeId = '') {
  const normalized = String(themeId || '').trim().toLowerCase();
  if (!normalized || normalized === GOTHIC_BASELINE_TABLE_THEME_ID) {
    return { x: 1, z: 1 };
  }
  const axisScale = {
    x: NON_GOTHIC_TABLE_WIDTH_BOOST,
    z: NON_GOTHIC_TABLE_WIDTH_BOOST
  };
  if (normalized === 'coffeetable_01') {
    axisScale.z *= COFFEE_TABLE_TOP_BOTTOM_WIDTH_BOOST;
  } else if (normalized === 'modern_coffee_table_01') {
    axisScale.x *= MODERN_COFFEE_LEFT_RIGHT_WIDTH_BOOST;
  }
  return axisScale;
}

function fitTableModelToFootprint(
  model,
  {
    shrinkSides = true,
    sideShrinkScale = NON_OCTAGON_TABLE_SIDE_SHRINK,
    themeId = ''
  } = {}
) {
  if (!model) return;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const targetDiameter = TABLE_RADIUS * 2.04 * TABLE_PLAYFIELD_SIDE_EXPANSION;
  const maxSide = Math.max(size.x, size.z, 0.0001);
  const scale = targetDiameter / maxSide;
  model.scale.multiplyScalar(scale);
  model.scale.y *= 0.94;
  if (shrinkSides) {
    model.scale.x *= sideShrinkScale;
    model.scale.z *= sideShrinkScale;
  }
  const axisScale = getTableAxisScale(themeId);
  model.scale.x *= axisScale.x;
  model.scale.z *= axisScale.z;

  const scaled = new THREE.Box3().setFromObject(model);
  const offset = new THREE.Vector3(
    -(scaled.min.x + scaled.max.x) / 2,
    TABLE_HEIGHT - scaled.max.y,
    -(scaled.min.z + scaled.max.z) / 2
  );
  model.position.add(offset);
}

let tableThemeToken = 0;
let activeTableThemeId = null;
const proceduralTableParts = [];
function setProceduralTableVisible(flag = true) {
  proceduralTableParts.forEach((mesh) => {
    if (mesh) mesh.visible = flag;
  });
}

function resolveTableModelResolutions() {
  return ['4k', '2k'];
}

async function applyTableTheme(
  option = TABLE_THEME_OPTIONS[appearance.tableTheme] ?? DEFAULT_TABLE_THEME_OPTION
) {
  const theme = option || DEFAULT_TABLE_THEME_OPTION;
  const keepOriginalTransform = shouldKeepOriginalTableTransform(theme?.id);
  const themeId = String(theme?.id || '').trim().toLowerCase();
  const isOctagonTheme = themeId === 'murlan-default' || themeId.includes('octagon');
  tableThemeG.rotation.y = isOctagonTheme
    ? TABLE_OCTAGON_ROTATION
    : keepOriginalTransform
      ? LEGACY_NON_OCTAGON_TABLE_ROTATION
      : STRAIGHT_TABLE_ROTATION;
  tableThemeG.visible = false;
  while (tableThemeG.children.length) {
    const child = tableThemeG.children.pop();
    disposeObjectResources(child, { disposeTextures: false });
    child?.removeFromParent?.();
  }
  const token = ++tableThemeToken;
  // The React Arena owns its original table at the unchanged playing surface.
  if (buildArenaChair || !theme?.assetId) {
    activeTableThemeId = null;
    setProceduralTableVisible(true);
    syncArenaGroundToFurniture();
    return;
  }
  setProceduralTableVisible(true);
  try {
    const model = await loadPolyhavenModel(theme.assetId || theme.id, {
      preserveGltfTextureMapping: theme.preserveMaterials ?? true,
      preferredResolutionsOverride: resolveTableModelResolutions()
    });
    if (token !== tableThemeToken || !model) {
      disposeObjectResources(model, { disposeTextures: false });
      return;
    }
    fitTableModelToFootprint(model, {
      shrinkSides: true,
      themeId: theme?.id,
      sideShrinkScale: keepOriginalTransform
        ? LEGACY_NON_OCTAGON_TABLE_SIDE_SHRINK
        : NON_OCTAGON_TABLE_SIDE_SHRINK
    });
    tableThemeG.add(model);
    tableThemeG.visible = true;
    setProceduralTableVisible(false);
    activeTableThemeId = theme.id;
    syncArenaGroundToFurniture();
  } catch (error) {
    console.warn('Failed to load table theme', error);
    if (theme.id !== DEFAULT_TABLE_THEME_OPTION?.id && DEFAULT_TABLE_THEME_OPTION?.assetId) {
      try {
        const fallbackModel = await loadPolyhavenModel(
          DEFAULT_TABLE_THEME_OPTION.assetId,
          {
            preserveGltfTextureMapping: true,
            preferredResolutionsOverride: resolveTableModelResolutions()
          }
        );
        if (token !== tableThemeToken || !fallbackModel) {
          disposeObjectResources(fallbackModel, { disposeTextures: false });
          return;
        }
        fitTableModelToFootprint(fallbackModel, {
          shrinkSides: true,
          themeId: DEFAULT_TABLE_THEME_OPTION?.id,
          sideShrinkScale: keepOriginalTransform
            ? LEGACY_NON_OCTAGON_TABLE_SIDE_SHRINK
            : NON_OCTAGON_TABLE_SIDE_SHRINK
        });
        tableThemeG.add(fallbackModel);
        tableThemeG.visible = true;
        setProceduralTableVisible(false);
        activeTableThemeId = DEFAULT_TABLE_THEME_OPTION.id;
        syncArenaGroundToFurniture();
      } catch (fallbackError) {
        console.warn('Failed to load fallback Poly Haven table theme', fallbackError);
        setProceduralTableVisible(true);
        syncArenaGroundToFurniture();
      }
    } else {
      setProceduralTableVisible(true);
      syncArenaGroundToFurniture();
    }
  }
}

const tableParts = {};
const chairs = [];
let seatedPlayers = null;
let occupiedChairs = 0;
function updateTablePlayers(now) {
  seatedPlayers?.update(now, camera, current, cameraViewMode === VIEW_MODES.twoD);
}

function centerFurnitureInRoom() {
  const centerCandidates = [];
  const tableRoot = tableThemeG.visible ? tableThemeG : tableG;
  if (tableRoot?.children?.length) {
    const tableBounds = new THREE.Box3().setFromObject(tableRoot);
    const tableCenter = tableBounds.getCenter(new THREE.Vector3());
    if (Number.isFinite(tableCenter.x) && Number.isFinite(tableCenter.z)) {
      centerCandidates.push(tableCenter);
    }
  }
  chairs.forEach((chairRoot) => {
    if (!chairRoot) return;
    const chairBounds = new THREE.Box3().setFromObject(chairRoot);
    const chairCenter = chairBounds.getCenter(new THREE.Vector3());
    if (Number.isFinite(chairCenter.x) && Number.isFinite(chairCenter.z)) {
      centerCandidates.push(chairCenter);
    }
  });
  if (!centerCandidates.length) {
    arenaG.position.set(0, arenaG.position.y, 0);
    return;
  }
  const avgCenter = centerCandidates.reduce(
    (acc, center) => acc.add(center),
    new THREE.Vector3()
  );
  avgCenter.multiplyScalar(1 / centerCandidates.length);
  arenaG.position.x -= avgCenter.x;
  arenaG.position.z -= avgCenter.z;
}

function syncArenaGroundToFurniture() {
  if (!venue) return;
  const floorCandidates = [];
  const tableRoot = tableThemeG.visible ? tableThemeG : tableG;
  if (tableRoot?.children?.length) {
    const tableBounds = new THREE.Box3().setFromObject(tableRoot);
    if (Number.isFinite(tableBounds.min.y)) {
      floorCandidates.push(tableBounds.min.y);
    }
  }
  chairs.forEach((chairRoot) => {
    if (!chairRoot) return;
    const chairBounds = new THREE.Box3().setFromObject(chairRoot);
    if (Number.isFinite(chairBounds.min.y)) {
      floorCandidates.push(chairBounds.min.y);
    }
  });
  if (!floorCandidates.length) return;
  const groundedY = Math.min(...floorCandidates);
  venue.group.position.y = groundedY - .006;
  if (!arenaFloorMesh) return;
  arenaFloorMesh.position.y = groundedY;
  if (arenaCarpetMesh) {
    arenaCarpetMesh.position.y = groundedY + 0.01;
  }
  centerFurnitureInRoom();
}

let seatLabelMesh = null;
let seatLabelShouldDisplay = shouldShowSeatLabel;
const seatAvatars = [];
const seatNameTags = [];
const seatBadges = [];
let humanSeatBadgeAnchor = null;
const HUMAN_SEAT_BADGE_BOTTOM_OFFSET = 82;
const HUMAN_SEAT_BADGE_LEFT_OFFSET = -6;
const LANDSCAPE_BADGE_INSET = 60;
const seatOverlay = document.createElement('div');
seatOverlay.id = 'seatOverlay';
document.body.appendChild(seatOverlay);

function buildSeatNames(count = N) {
  return getSeatUsernames(count);
}

function isAvatarUrl(str = '') {
  return (
    /^https?:\/\//i.test(str) || str.startsWith('data:') || str.startsWith('/')
  );
}

function buildSeatAvatarSources(count = N) {
  const total = Math.max(1, count);
  if (DOMINO_ONLINE_MODE && Array.isArray(DOMINO_ONLINE_MATCH?.players) && DOMINO_ONLINE_MATCH.players.length) {
    return Array.from({ length: total }, (_, idx) => {
      const player = DOMINO_ONLINE_MATCH.players[idx];
      if (idx === human) return normalizeAvatarSource(seatAvatarPhoto) || player?.avatar || lobbyAvatarFallback || pickFlagForSeat(idx);
      return player?.avatar || pickFlagForSeat(idx);
    });
  }
  return Array.from({ length: total }, (_, idx) => {
    if (idx === HUMAN_SEAT_INDEX) {
      const preferred =
        normalizeAvatarSource(seatAvatarPhoto) ||
        lobbyAvatarFallback ||
        (aiAvatarMode === 'flags' ? selectedFlagAvatars[idx] : '');
      return preferred || pickFlagForSeat(idx);
    }
    if (aiAvatarMode === 'flags') {
      return pickFlagForSeat(idx);
    }
    return pickFlagForSeat(idx);
  });
}

async function createSeatAvatarTexture(
  source = DEFAULT_AVATAR_EMOJI,
  fallback = DEFAULT_AVATAR_EMOJI
) {
  const size = getAdaptiveAvatarTextureSize(512);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const center = size / 2;
  const label =
    typeof source === 'string' && source.trim()
      ? source.trim()
      : DEFAULT_AVATAR_EMOJI;
  ctx.fillStyle = '#fffbe6';
  ctx.font = `${size * 0.22}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let imageLoaded = false;
  if (isAvatarUrl(label)) {
    await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = label;
    }).then((img) => {
      if (!img) return;
      imageLoaded = true;
      const maxSide = Math.max(img.width, img.height) || 1;
      const drawSize = size * 0.44;
      const ratio = drawSize / maxSide;
      const w = img.width * ratio;
      const h = img.height * ratio;
      ctx.drawImage(img, center - w / 2, center - h / 2, w, h);
    });
  } else {
    ctx.fillText(label, center, center);
    imageLoaded = true;
  }

  if (!imageLoaded && fallback && fallback !== label) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillText(fallback, center, center);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(
    renderer.capabilities.getMaxAnisotropy?.() || 4,
    8
  );
  texture.needsUpdate = true;
  return texture;
}

async function applySeatAvatarTexture(sprite, source = DEFAULT_AVATAR_EMOJI) {
  if (!sprite) return null;
  const texture = await createSeatAvatarTexture(
    source,
    pickFlagForSeat(HUMAN_SEAT_INDEX)
  );
  if (!sprite.material) {
    sprite.material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false
    });
  } else {
    sprite.material.map?.dispose?.();
    sprite.material.map = texture;
    sprite.material.needsUpdate = true;
  }
  return sprite;
}

function refreshSeatAvatars() {
  const sources = buildSeatAvatarSources(N);
  return Promise.all(
    seatAvatars.map((sprite, idx) =>
      applySeatAvatarTexture(sprite, sources[idx] ?? DEFAULT_AVATAR_EMOJI)
    )
  ).catch((error) => console.warn('Failed to refresh seat avatars', error));
}

const projectedSeatTarget = new THREE.Vector3();
let anchoredSelfVideoElement = null;
let selfVideoObserver = null;

function pickSelfVideoCandidate() {
  if (anchoredSelfVideoElement?.isConnected) {
    return anchoredSelfVideoElement;
  }
  const explicitSelector = [
    '[data-local-video="true"]',
    '[data-self-video="true"]',
    '.local-video-frame',
    '.self-video-frame',
    '.participant-video--self',
    '.video-frame.self'
  ].join(',');
  const explicit = document.querySelector(explicitSelector);
  if (explicit) return explicit;
  const videoCandidate = Array.from(document.querySelectorAll('video')).find((video) => {
    if (!video || !video.isConnected) return false;
    if (!video.muted && !video.defaultMuted) return false;
    if (!(video.autoplay || video.playsInline)) return false;
    if (video.closest?.('#configPanel, #giftModal, #rules')) return false;
    return true;
  });
  if (!videoCandidate) return null;
  const parent = videoCandidate.parentElement;
  if (
    parent &&
    parent !== document.body &&
    parent.childElementCount <= 2 &&
    parent.querySelector('video') === videoCandidate
  ) {
    return parent;
  }
  return videoCandidate;
}

function hideSelfVideoUntilSeatAnchor(candidate) {
  if (!candidate) return;
  candidate.style.position = 'fixed';
  candidate.style.left = '-9999px';
  candidate.style.top = '-9999px';
  candidate.style.width = '56px';
  candidate.style.height = '56px';
  candidate.style.opacity = '0';
  candidate.style.pointerEvents = 'none';
}

function anchorSelfVideoToBottomSeat() {
  const candidate = pickSelfVideoCandidate();
  if (!candidate) return;
  anchoredSelfVideoElement = candidate;
  if (!humanSeatBadgeAnchor) {
    hideSelfVideoUntilSeatAnchor(candidate);
    return;
  }
  const width = 56;
  const height = 56;
  const x = humanSeatBadgeAnchor.x;
  const y = humanSeatBadgeAnchor.y;
  candidate.style.position = 'fixed';
  candidate.style.left = `${x}px`;
  candidate.style.top = `${y}px`;
  candidate.style.width = `${width}px`;
  candidate.style.height = `${height}px`;
  candidate.style.transform = 'translate(-50%, -50%)';
  candidate.style.borderRadius = '999px';
  candidate.style.overflow = 'hidden';
  candidate.style.objectFit = 'cover';
  candidate.style.zIndex = '5';
  candidate.style.border = '2px solid rgba(255,255,255,0.45)';
  candidate.style.boxShadow = '0 8px 18px rgba(0,0,0,0.36)';
  candidate.style.background = 'rgba(8,12,24,0.66)';
  candidate.style.pointerEvents = 'none';
  candidate.style.opacity = '1';
  if (candidate.tagName === 'VIDEO') {
    candidate.setAttribute('playsinline', 'true');
  }
  const nestedVideo = candidate.tagName === 'VIDEO' ? candidate : candidate.querySelector('video');
  if (nestedVideo) {
    nestedVideo.style.width = '100%';
    nestedVideo.style.height = '100%';
    nestedVideo.style.objectFit = 'cover';
    nestedVideo.style.transform = 'none';
    nestedVideo.style.borderRadius = 'inherit';
  }
}

// Keep opponent names beside their faces and inside a narrow phone viewport.
// Seat 2 faces the camera, including when the network match has two players.
function seatedBadgeX(projectedX, rect, slot) {
  const radius = Math.min(50, rect.width * 0.15);
  const facingLeftEdge = slot === 2 && projectedX - rect.left < radius + 70;
  const offset = slot === 3 || facingLeftEdge ? 76 : -76;
  return Math.max(rect.left + radius, Math.min(rect.left + rect.width - radius, projectedX + offset));
}

function seatedBadgeY(projectedY, rect, slot) {
  // Off-screen side chairs project onto the felt when the camera rotates.
  // Keep those labels on the rail, above the playable ends of the chain.
  if (slot === 2) return projectedY;
  return Math.min(projectedY, rect.top + rect.height * 0.336);
}

function updateSeatBadgePositions() {
  if (!seatBadges.length || !chairs.length || !renderer?.domElement) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const gradient =
    (currentHighlightStyle && currentHighlightStyle.gradient) ||
    'conic-gradient(#fbbf24 360deg, #22c55e 0deg)';
  seatBadges.forEach((badge) =>
    badge?.style?.setProperty?.('--timer-gradient', gradient)
  );
  seatBadges.forEach((badge, idx) => {
    const wrapper = chairs[visualSeat(idx)];
    if (!wrapper) return;
    if (!badge) return;
    const world = wrapper.getWorldPosition(projectedSeatTarget);
    world.y +=
      CHAIR_DIMENSIONS.seatThickness + CHAIR_DIMENSIONS.backHeight * 0.62;
    world.project(camera);
    const projectedX = (world.x * 0.5 + 0.5) * rect.width + rect.left;
    const projectedY = (1 - (world.y * 0.5 + 0.5)) * rect.height + rect.top;
    let x = projectedX;
    let y = projectedY;
    if (idx === human) {
      // In landscape the rack occupies the usual badge and selfie position.
      const anchorX = rect.left + (rect.width > rect.height
        ? LANDSCAPE_BADGE_INSET
        : rect.width * 0.5 + HUMAN_SEAT_BADGE_LEFT_OFFSET);
      const anchorY = rect.top + rect.height - HUMAN_SEAT_BADGE_BOTTOM_OFFSET;
      if (!humanSeatBadgeAnchor) humanSeatBadgeAnchor = { x: anchorX, y: anchorY };
      humanSeatBadgeAnchor.x = anchorX;
      humanSeatBadgeAnchor.y = anchorY;
      x = humanSeatBadgeAnchor.x;
      y = humanSeatBadgeAnchor.y;
    } else if (cameraViewMode === VIEW_MODES.threeD && seatedPlayers) {
      const slot = visualSeat(idx);
      x = seatedBadgeX(projectedX, rect, slot);
      y = seatedBadgeY(projectedY, rect, slot);
    } else if (cameraViewMode === VIEW_MODES.twoD && visualSeat(idx) === 2) {
      // The far chair can project directly under the turn prompt. On short
      // screens put its badge beside the table, clear of the far chain.
      y = Math.max(projectedY, topDownBadgeY);
      if (rect.width > rect.height) x = rect.left + rect.width * 0.3;
    }
    badge.style.left = `${x}px`;
    badge.style.top = `${y}px`;
    badge.style.opacity =
      idx === human ? '1' : world.z > 1 || world.z < -1 ? '0' : '1';
  });
  anchorSelfVideoToBottomSeat();
}

function disposeSeatAvatars() {
  while (seatAvatars.length) {
    const sprite = seatAvatars.pop();
    if (!sprite) continue;
    sprite.parent?.remove(sprite);
    try {
      sprite.material?.map?.dispose?.();
      sprite.material?.dispose?.();
      sprite.geometry?.dispose?.();
    } catch {}
  }
}

function disposeSeatNameTags() {
  while (seatNameTags.length) {
    const tag = seatNameTags.pop();
    if (!tag) continue;
    tag.parent?.remove(tag);
    try {
      tag.material?.map?.dispose?.();
      tag.material?.dispose?.();
      tag.geometry?.dispose?.();
    } catch {}
  }
}

function disposeSeatBadges() {
  humanSeatBadgeAnchor = null;
  while (seatBadges.length) {
    const badge = seatBadges.pop();
    badge?.remove?.();
  }
  seatOverlay.innerHTML = '';
}

function applyBadgeAvatar(target, source = DEFAULT_AVATAR_EMOJI) {
  if (!target) return;
  const label =
    typeof source === 'string' && source.trim()
      ? source.trim()
      : DEFAULT_AVATAR_EMOJI;
  target.textContent = label || DEFAULT_AVATAR_EMOJI;
  target.style.backgroundImage = '';
  target.classList.remove('has-photo');

  if (isAvatarUrl(label)) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      target.style.backgroundImage = `url(${label})`;
      target.textContent = '';
      target.classList.add('has-photo');
    };
    img.onerror = () => {
      target.style.backgroundImage = '';
      target.textContent = label || DEFAULT_AVATAR_EMOJI;
      target.classList.remove('has-photo');
    };
    img.src = label;
  }
}

function createSeatBadge({ avatar = '🎯', name = '', isSelf = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'seat-badge';
  if (isSelf) {
    wrap.dataset.selfPlayer = 'true';
    wrap.classList.add('is-self');
  }

  const avatarWrap = document.createElement('div');
  avatarWrap.className = 'seat-badge-avatar';

  const ring = document.createElement('div');
  ring.className = 'avatar-timer-ring';
  avatarWrap.appendChild(ring);

  const core = document.createElement('div');
  core.className = 'seat-badge-core';
  applyBadgeAvatar(core, avatar);
  avatarWrap.appendChild(core);

  wrap.appendChild(avatarWrap);

  const label = document.createElement('span');
  label.className = 'seat-badge-name';
  label.textContent = name || '';
  wrap.appendChild(label);

  seatOverlay.appendChild(wrap);
  return wrap;
}

function refreshSeatBadges(avatars = [], names = []) {
  disposeSeatBadges();
  const gradient =
    (currentHighlightStyle && currentHighlightStyle.gradient) ||
    'conic-gradient(#fbbf24 360deg, #22c55e 0deg)';
  const avatarSources = avatars.length ? avatars : buildSeatAvatarSources(N);
  const nameSources = names.length ? names : buildSeatNames(N);
  avatarSources.forEach((avatar, idx) => {
    const badge = createSeatBadge({
      avatar,
      name: nameSources[idx] ?? '',
      isSelf: idx === human
    });
    badge.style.setProperty('--timer-gradient', gradient);
    seatBadges.push(badge);
  });
  seatOverlay.style.setProperty('--timer-gradient', gradient);
}

function disposeSeatLabel({ persistPreference = true } = {}) {
  if (seatLabelMesh) {
    seatLabelMesh.parent?.remove(seatLabelMesh);
    if (seatLabelMesh.material?.map?.dispose) {
      seatLabelMesh.material.map.dispose();
    }
    if (seatLabelMesh.material?.dispose) {
      seatLabelMesh.material.dispose();
    }
    if (seatLabelMesh.geometry?.dispose) {
      seatLabelMesh.geometry.dispose();
    }
    seatLabelMesh = null;
  }
  if (persistPreference) {
    seatLabelShouldDisplay = false;
  }
}

function createSeatLabelMesh() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(12, 16, 24, 0.85)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 18;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  ctx.fillStyle = '#ffd24a';
  ctx.font = 'bold 140px "Inter", Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SEAT', canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = Math.min(
    renderer.capabilities.getMaxAnisotropy?.() || 4,
    8
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });
  const geometry = new THREE.PlaneGeometry(1.6, 0.8);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 12;
  return mesh;
}

function createSeatAvatarSprite(
  source = DEFAULT_AVATAR_EMOJI,
  scaleMultiplier = 1
) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      alphaTest: 0.4
    })
  );
  const diameter = DOMINO_WIDTH * 6.5 * scaleMultiplier;
  sprite.scale.set(diameter, diameter, diameter);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 2;
  applySeatAvatarTexture(sprite, source);
  return sprite;
}

function createSeatNameTag(label = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffe8a3';
  ctx.font = 'bold 46px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label || 'Player', canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(
    renderer.capabilities.getMaxAnisotropy?.() || 4,
    8
  );
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });
  const geometry = new THREE.PlaneGeometry(1.65, 0.52);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  return mesh;
}

const TABLE_OUTER_RADIUS = TABLE_RADIUS * TABLE_PLAYFIELD_SIDE_EXPANSION;
const TABLE_INNER_RADIUS = TABLE_OUTER_RADIUS * 0.84;
const CLOTH_RADIUS = TABLE_OUTER_RADIUS * 0.72;
const TABLE_TOP_DEPTH = 0.06 * MODEL_SCALE * TABLE_HEIGHT_SCALE;
const RIM_THICK = 0.08 * MODEL_SCALE;
const TABLE_BASE_Y = TABLE_HEIGHT - TABLE_TOP_DEPTH;
const RIM_BASE_Y = TABLE_BASE_Y + TABLE_TOP_DEPTH * 0.55;
const RIM_BEVEL = RIM_THICK * 0.45;
const RIM_TOP = RIM_BASE_Y + RIM_THICK + RIM_BEVEL;
const CLOTH_TOP = TABLE_HEIGHT;
const RAIL_TOP = CLOTH_TOP + 0.04 * MODEL_SCALE;

(function buildTable() {
  const sides = 8;
  const topShape = createRegularPolygonShape(sides, TABLE_OUTER_RADIUS);
  const feltShape = createRegularPolygonShape(sides, CLOTH_RADIUS);
  const rimInnerShape = createRegularPolygonShape(sides, TABLE_INNER_RADIUS);

  const topShapeWithHole = topShape.clone();
  topShapeWithHole.holes.push(feltShape);
  const topGeo = new THREE.ExtrudeGeometry(topShapeWithHole, {
    depth: TABLE_TOP_DEPTH,
    bevelEnabled: true,
    bevelThickness: TABLE_TOP_DEPTH * 0.55,
    bevelSize: TABLE_TOP_DEPTH * 0.5,
    bevelSegments: 8
  });
  topGeo.rotateX(-Math.PI / 2);
  const topMesh = new THREE.Mesh(topGeo, tableMaterials.top);
  topMesh.position.y = TABLE_BASE_Y;
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  proceduralTableG.add(topMesh);
  tableParts.top = topMesh;
  proceduralTableParts.push(topMesh);

  const feltGeo = new THREE.ExtrudeGeometry(feltShape, {
    depth: 0.01,
    bevelEnabled: false
  });
  feltGeo.rotateX(-Math.PI / 2);
  const feltMesh = new THREE.Mesh(feltGeo, tableMaterials.felt);
  feltMesh.position.y = CLOTH_TOP + 0.0025;
  feltMesh.receiveShadow = true;
  proceduralTableG.add(feltMesh);
  tableParts.felt = feltMesh;
  proceduralTableParts.push(feltMesh);

  const rimShape = topShape.clone();
  rimShape.holes.push(rimInnerShape);
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: RIM_THICK,
    bevelEnabled: true,
    bevelThickness: RIM_BEVEL,
    bevelSize: RIM_THICK * 0.42,
    bevelSegments: 6
  });
  rimGeo.rotateX(-Math.PI / 2);
  const rimMesh = new THREE.Mesh(rimGeo, tableMaterials.rim);
  rimMesh.position.y = RIM_BASE_Y;
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  proceduralTableG.add(rimMesh);
  tableParts.rim = rimMesh;
  proceduralTableParts.push(rimMesh);

  const accentShape = rimInnerShape.clone();
  accentShape.holes.push(feltShape);
  const accentGeo = new THREE.ExtrudeGeometry(accentShape, {
    depth: 0.012,
    bevelEnabled: false
  });
  accentGeo.rotateX(-Math.PI / 2);
  const accentMesh = new THREE.Mesh(accentGeo, tableMaterials.accent);
  accentMesh.position.y = CLOTH_TOP - 0.003;
  proceduralTableG.add(accentMesh);
  tableParts.accent = accentMesh;
  proceduralTableParts.push(accentMesh);

  const columnHeight = TABLE_HEIGHT * 0.58;
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(
      TABLE_OUTER_RADIUS * 0.34,
      TABLE_OUTER_RADIUS * 0.48,
      columnHeight,
      48
    ),
    tableMaterials.column
  );
  column.position.y = TABLE_BASE_Y - columnHeight / 2;
  column.castShadow = true;
  column.receiveShadow = true;
  proceduralTableG.add(column);
  tableParts.column = column;
  proceduralTableParts.push(column);

  const plaqueMap = arenaSignature?.createBrandPlateTexture?.({
    resolveTextureAnisotropy: () => renderer.capabilities.getMaxAnisotropy()
  });
  if (plaqueMap) {
    const width = TABLE_OUTER_RADIUS * 0.32;
    const depth = width * 0.25;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({ map: plaqueMap, roughness: 0.44, metalness: 0.25 })
    );
    plaque.name = 'TonPlayGram Pool Royal plaque';
    plaque.rotation.x = -Math.PI / 2;
    const angle = Math.PI / 4;
    plaque.rotateZ(-angle);
    plaque.position.set(
      TABLE_OUTER_RADIUS * 0.89 * Math.sin(angle),
      RIM_BASE_Y + RIM_THICK + RIM_BEVEL * 1.06,
      TABLE_OUTER_RADIUS * 0.89 * Math.cos(angle)
    );
    plaque.userData.arenaSignaturePlaque = true;
    proceduralTableG.add(plaque);
    proceduralTableParts.push(plaque);
  }

  // Base and trim intentionally omitted to remove the oversized pedestal.
})();

const SCALE = MODEL_SCALE * 0.92;
const DOMINO_SHRINK_FACTOR = 1;
const DOMINO_EXTRA_SHRINK_FACTOR = 0.54;
const DOMINO_SIZE_BOOST = 1.86;
const DOMINO_SCALE =
  1.5 *
  1.26 *
  DOMINO_SHRINK_FACTOR *
  DOMINO_EXTRA_SHRINK_FACTOR *
  DOMINO_SIZE_BOOST;
const DOMINO_HEIGHT_ADJUST = 0.9;
const DOMINO_WORLD_SCALE = SCALE * DOMINO_SCALE;
const DOMINO_WIDTH = DOMINO_WORLD_SCALE * 0.1;
const DOMINO_LENGTH = DOMINO_WORLD_SCALE * (0.016 / 0.22) * 2;
const DOUBLE_END_SHIFT = Math.max(0, (DOMINO_LENGTH - DOMINO_WIDTH) / 2);
const DOMINO_CHAIN_GAP = DOMINO_LENGTH * 0.0025; // keep chain tiles touching without visible overlap
const DOMINO_HAND_GAP = DOMINO_WIDTH + DOMINO_CHAIN_GAP;
// Keep player-hand dominoes compact while nudging opponent hands
// slightly higher and slightly inward (closer to the table center);
// the bottom player's hand anchor stays fixed.
const PLAYER_HAND_TILE_SCALE = 0.9;
const HUMAN_PLAYER_HAND_TILE_SCALE = 0.74;
const TOP_DOWN_RACK_SPACING = 1.1;
const PLAYER_HAND_GAP_SCALE = 0.5;
const PLAYER_HAND_MIN_GAP_SCALE = 0.76;
const PLAYER_HAND_OPPONENT_MIN_GAP_SCALE = 0.8;
const PLAYER_HAND_OUTWARD_OFFSET = DOMINO_WIDTH * 4.16;
const PLAYER_HAND_OPPONENT_OUTWARD_EXTRA = DOMINO_WIDTH * -0.3;
const PLAYER_HAND_SIDE_OUTWARD_EXTRA = DOMINO_WIDTH * -0.44;
// Only non-bottom racks move outward: keep the bottom player's dominoes untouched.
const PLAYER_HAND_TOP_OUTWARD_EXTRA = DOMINO_WIDTH * 0.4;
const PLAYER_HAND_SIDE_EDGE_OUTWARD_EXTRA = DOMINO_WIDTH * -0.03;
const HUMAN_PLAYER_HAND_OUTWARD_OFFSET = DOMINO_WIDTH * 4.34;
const PLAYER_HAND_VERTICAL_RAISE = DOMINO_WIDTH * 3.84;
const PLAYER_HAND_OPPONENT_VERTICAL_EXTRA = DOMINO_WIDTH * 1.02;
const PLAYER_HAND_CENTER_VERTICAL_DROP = DOMINO_WIDTH * 2.42;
const HUMAN_HAND_OUTWARD_OFFSET = DOMINO_WIDTH * 4.42;
const HUMAN_HAND_VERTICAL_OFFSET = DOMINO_WIDTH * 0.0;
const HUMAN_BOTTOM_EXTRA_OUTWARD = DOMINO_WIDTH * 1.48;
const HUMAN_BOTTOM_EXTRA_RAISE = DOMINO_WIDTH * 3.94;
// Keep the bottom player's upright tiles separated by a small visible gap.
const HUMAN_BOTTOM_HAND_GAP_SCALE = 0.88;
const DOMINO_DOUBLE_NEIGHBOR_EXTRA_GAP = 0;
const DOMINO_OPENING_DOUBLE_SIDE_GAP = DOMINO_LENGTH * 0.11;
const TILE_UP_H = 0.2 * DOMINO_WORLD_SCALE * DOMINO_HEIGHT_ADJUST;
const TILE_UP_HALF = TILE_UP_H / 2;
const CHAIN_EDGE_PADDING = Math.max(0.12, DOMINO_LENGTH * 0.38);
const CHAIN_CLAMP_MARGIN = Math.max(DOMINO_CHAIN_GAP * 1.5, DOMINO_LENGTH * 0.06);
const XMAX = CLOTH_RADIUS - CHAIN_EDGE_PADDING;
const ZMAX = CLOTH_RADIUS - CHAIN_EDGE_PADDING;
const DOMINO_LIFT_OFFSET = DOMINO_WIDTH * 0.035;
const HAND_Y = RAIL_TOP + TILE_UP_HALF - DOMINO_WIDTH * 0.03 + DOMINO_LIFT_OFFSET;
const CHAIN_TILE_Y = CLOTH_TOP + DOMINO_WIDTH * 0.02 + DOMINO_LIFT_OFFSET;

function getTileSpanAlongChain(isDouble = false) {
  return (isDouble ? DOMINO_WIDTH : DOMINO_LENGTH) * 0.5;
}

function getChainSpacing(
  prevSpan = getTileSpanAlongChain(false),
  nextSpan = getTileSpanAlongChain(false)
) {
  const doubleSpan = getTileSpanAlongChain(true);
  const prevIsDouble = Math.abs(prevSpan - doubleSpan) <= 0.000001;
  const nextIsDouble = Math.abs(nextSpan - doubleSpan) <= 0.000001;
  const needsDoubleBuffer = prevIsDouble !== nextIsDouble;
  return (
    prevSpan +
    nextSpan +
    DOMINO_CHAIN_GAP +
    (needsDoubleBuffer ? DOMINO_DOUBLE_NEIGHBOR_EXTRA_GAP : 0)
  );
}

/* ---------- Materials ---------- */
const SHARED_DOMINO_MATERIALS = new Set();
const DOMINO_BODY_SEGMENTS = 12;
const DOMINO_PIP_SEGMENTS = 48;
const DOMINO_PIP_RING_SEGMENTS = 96;
const SHARED_DOMINO_PIP_GEOMETRY = new THREE.SphereGeometry(
  DOMINO_STYLE_OPTIONS[0]?.pip?.radius ?? 0.085,
  DOMINO_PIP_SEGMENTS,
  DOMINO_PIP_SEGMENTS
);
const dominoPipRingGeometryCache = new Map();
const sharedDominoGeometry = new Set([SHARED_DOMINO_PIP_GEOMETRY]);

function getDominoPipRingGeometry(innerRadius, outerRadius) {
  const inner = Number(innerRadius.toFixed(4));
  const outer = Number(outerRadius.toFixed(4));
  const key = `${inner}:${outer}`;
  if (!dominoPipRingGeometryCache.has(key)) {
    dominoPipRingGeometryCache.set(
      key,
      new THREE.RingGeometry(inner, outer, DOMINO_PIP_RING_SEGMENTS)
    );
    sharedDominoGeometry.add(dominoPipRingGeometryCache.get(key));
  }
  return dominoPipRingGeometryCache.get(key);
}

function getDominoPipGeometry(radius) {
  const nextRadius = Number(radius.toFixed(4));
  const baseRadius = Number(
    (DOMINO_STYLE_OPTIONS[0]?.pip?.radius ?? 0.085).toFixed(4)
  );
  if (Math.abs(nextRadius - baseRadius) <= 0.0001) {
    return SHARED_DOMINO_PIP_GEOMETRY;
  }
  return new THREE.SphereGeometry(nextRadius, DOMINO_PIP_SEGMENTS, DOMINO_PIP_SEGMENTS);
}
let porcelainMat = null;
let pipMat = null;
let accentMat = null;
let currentDominoStyleOption =
  DOMINO_STYLE_OPTIONS[DEFAULT_APPEARANCE.dominoStyle] ??
  DOMINO_STYLE_OPTIONS[0];
let currentDominoDotStyleOption =
  DOMINO_DOT_STYLE_OPTIONS[DEFAULT_APPEARANCE.dominoDotStyle] ??
  DOMINO_DOT_STYLE_OPTIONS[0];
let currentDominoFrameStyleOption =
  DOMINO_FRAME_STYLE_OPTIONS[DEFAULT_APPEARANCE.dominoFrameStyle] ??
  DOMINO_FRAME_STYLE_OPTIONS[0];
let dominoStyleProfile = {
  ringInner: currentDominoStyleOption?.accent?.ringInner ?? 0.107,
  ringOuter: currentDominoStyleOption?.accent?.ringOuter ?? 0.12,
  midlineDepth: currentDominoStyleOption?.accent?.midlineDepth ?? 0.01,
  pipRadius: currentDominoStyleOption?.pip?.radius ?? 0.085,
  ringEmissiveIntensity:
    currentDominoStyleOption?.accent?.ringEmissiveIntensity ?? 0.55
};
let currentHighlightStyle =
  HIGHLIGHT_STYLE_OPTIONS[DEFAULT_APPEARANCE.highlightStyle] ??
  HIGHLIGHT_STYLE_OPTIONS[0];
let markers = { L: null, R: null };

function disposeDominoBaseMaterials() {
  if (porcelainMat) {
    porcelainMat.dispose?.();
    porcelainMat = null;
  }
  if (accentMat) {
    accentMat.dispose?.();
    accentMat = null;
  }
  if (pipMat) {
    SHARED_DOMINO_MATERIALS.delete(pipMat);
    pipMat.dispose?.();
    pipMat = null;
  }
}

function buildDominoMaterial(options = {}, defaults = {}) {
  const params = { ...defaults, ...options };
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(params.color ?? defaults.color ?? '#ffffff'),
    roughness: params.roughness ?? 0.2,
    metalness: params.metalness ?? 0.2,
    clearcoat: params.clearcoat ?? 1.0,
    clearcoatRoughness: params.clearcoatRoughness ?? 0.05,
    reflectivity: params.reflectivity ?? 0.6,
    transmission: params.transmission ?? 0,
    thickness: params.thickness ?? 0,
    iridescence: params.iridescence ?? 0,
    iridescenceIOR: params.iridescenceIOR ?? 1.3,
    sheen: params.sheen ?? 0,
    sheenRoughness: params.sheenRoughness ?? 0.7,
    specularIntensity: params.specularIntensity ?? 1.0
  });
  if (params.emissive) {
    material.emissive.set(params.emissive);
  }
  if (typeof params.emissiveIntensity === 'number') {
    material.emissiveIntensity = dimIntensity(params.emissiveIntensity);
  }
  if (params.sheenColor) {
    material.sheenColor.set(params.sheenColor);
  }
  if (params.specularColor) {
    material.specularColor.set(params.specularColor);
  }
  if (typeof params.envMapIntensity === 'number') {
    material.envMapIntensity = params.envMapIntensity;
  }
  if (typeof params.ior === 'number') {
    material.ior = params.ior;
  }
  if (typeof params.opacity === 'number') {
    material.opacity = params.opacity;
  }
  if (typeof params.transparent === 'boolean') {
    material.transparent = params.transparent;
  }
  if (typeof params.side === 'number') {
    material.side = params.side;
  }
  return material;
}


const getDominoSurfaceTextures = (() => {
  let cache = null;
  let cachedPreferredSize = 0;
  let cachedPipToneKey = '';
  const disposeCachedTextures = () => {
    if (!cache) return;
    cache.porcelainMap?.dispose?.();
    cache.porcelainRoughness?.dispose?.();
    cache.pipMap?.dispose?.();
    cache = null;
  };
  return (pipStyle = null) => {
    const targetSize = getAdaptiveDominoTextureSize(4096);
    const sizeCap = getRendererTextureSizeCap();
    const preferredSize = Math.max(2048, Math.min(sizeCap, targetSize));
    const toneHex = pipStyle?.color || '#111111';
    const toneKey = `${toneHex}-${pipStyle?.id || 'default'}`;
    if (
      cache &&
      cachedPreferredSize === preferredSize &&
      cachedPipToneKey === toneKey
    )
      return cache;
    if (typeof document === 'undefined') {
      cache = { porcelainMap: null, porcelainRoughness: null, pipMap: null };
      return cache;
    }
    disposeCachedTextures();
    let size = preferredSize;
    let porcelainCanvas = document.createElement('canvas');
    porcelainCanvas.width = porcelainCanvas.height = size;
    let pctx = porcelainCanvas.getContext('2d', { willReadFrequently: true });
    while (!pctx && size > 1024) {
      size = Math.max(1024, Math.floor(size / 2));
      porcelainCanvas = document.createElement('canvas');
      porcelainCanvas.width = porcelainCanvas.height = size;
      pctx = porcelainCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!pctx) {
      cache = { porcelainMap: null, porcelainRoughness: null, pipMap: null };
      return cache;
    }
    const grad = pctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#eceff4');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, size, size);
    const image = pctx.getImageData(0, 0, size, size);
    const data = image.data;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < data.length; i += 4) {
      const n = Math.floor((rand() - 0.5) * 8);
      data[i] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
    }
    pctx.putImageData(image, 0, 0);

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = roughCanvas.height = size;
    const rctx = roughCanvas.getContext('2d', { willReadFrequently: true });
    if (!rctx) {
      cache = { porcelainMap: null, porcelainRoughness: null, pipMap: null };
      return cache;
    }
    rctx.fillStyle = '#8b8b8b';
    rctx.fillRect(0, 0, size, size);

    const pipCanvas = document.createElement('canvas');
    pipCanvas.width = pipCanvas.height = size;
    const pipCtx = pipCanvas.getContext('2d', { willReadFrequently: true });
    if (!pipCtx) {
      cache = { porcelainMap: null, porcelainRoughness: null, pipMap: null };
      return cache;
    }
    const basePipColor = new THREE.Color(toneHex);
    const pipStart = `#${basePipColor.clone().offsetHSL(0, 0.04, 0.14).getHexString()}`;
    const pipEnd = `#${basePipColor.clone().offsetHSL(0, -0.06, -0.2).getHexString()}`;
    const pipGrad = pipCtx.createLinearGradient(0, 0, size, size);
    pipGrad.addColorStop(0, pipStart);
    pipGrad.addColorStop(1, pipEnd);
    pipCtx.fillStyle = pipGrad;
    pipCtx.fillRect(0, 0, size, size);
    pipCtx.globalAlpha = 0.12;
    pipCtx.fillStyle = '#ffffff';
    const dotStep = Math.max(6, Math.floor(size / 24));
    for (let y = 0; y < size; y += dotStep) {
      for (let x = 0; x < size; x += dotStep) {
        pipCtx.fillRect(x, y, 1, 1);
      }
    }
    pipCtx.globalAlpha = 1;

    const maxAnisotropy = getRendererAnisotropyCap();
    const porcelainMap = new THREE.CanvasTexture(porcelainCanvas);
    porcelainMap.colorSpace = THREE.SRGBColorSpace;
    porcelainMap.anisotropy = Math.min(maxAnisotropy, 16);
    porcelainMap.generateMipmaps = true;
    porcelainMap.minFilter = THREE.LinearMipmapLinearFilter;
    porcelainMap.magFilter = THREE.LinearFilter;

    const porcelainRoughness = new THREE.CanvasTexture(roughCanvas);
    porcelainRoughness.anisotropy = Math.min(maxAnisotropy, 8);
    porcelainRoughness.generateMipmaps = true;
    porcelainRoughness.minFilter = THREE.LinearMipmapLinearFilter;
    porcelainRoughness.magFilter = THREE.LinearFilter;

    const pipMap = new THREE.CanvasTexture(pipCanvas);
    pipMap.colorSpace = THREE.SRGBColorSpace;
    pipMap.anisotropy = Math.min(maxAnisotropy, 16);
    pipMap.generateMipmaps = true;
    pipMap.minFilter = THREE.LinearMipmapLinearFilter;
    pipMap.magFilter = THREE.LinearFilter;

    cache = { porcelainMap, porcelainRoughness, pipMap };
    cachedPreferredSize = preferredSize;
    cachedPipToneKey = toneKey;
    return cache;
  };
})();

function applyDominoStyle(
  option = DOMINO_STYLE_OPTIONS[0],
  dotOption = currentDominoDotStyleOption,
  frameOption = currentDominoFrameStyleOption
) {
  const style = option ?? DOMINO_STYLE_OPTIONS[0];
  const pipStyle = dotOption ?? DOMINO_DOT_STYLE_OPTIONS[0];
  const frameStyle = frameOption ?? DOMINO_FRAME_STYLE_OPTIONS[0];
  currentDominoStyleOption = style;
  currentDominoDotStyleOption = pipStyle;
  currentDominoFrameStyleOption = frameStyle;
  const customBodyColor = appearance?.dominoBodyColor || null;
  const customDotColor = appearance?.dominoDotColor || null;
  const customFrameColor = appearance?.dominoFrameColor || null;
  disposeDominoBaseMaterials();
  porcelainMat = buildDominoMaterial(style.body, {
    color: customBodyColor || '#f8f8fb',
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.68,
    sheen: 0.25,
    sheenColor: '#fefaf2',
    envMapIntensity: 1.18
  });
  pipMat = buildDominoMaterial(
    {
      ...(style.pip || {}),
      color: pipStyle?.color ?? customDotColor ?? style.pip?.color,
      emissive: pipStyle?.emissive ?? style.pip?.emissive,
      emissiveIntensity: pipStyle?.emissiveIntensity ?? style.pip?.emissiveIntensity,
      metalness: pipStyle?.metalness ?? style.pip?.metalness,
      roughness: pipStyle?.roughness ?? style.pip?.roughness,
      transmission: pipStyle?.transmission ?? style.pip?.transmission,
      ior: pipStyle?.ior ?? style.pip?.ior,
      thickness: pipStyle?.thickness ?? style.pip?.thickness
    },
    {
      color: '#0a0a0a',
      roughness: 0.05,
      metalness: 0.6,
      clearcoat: 0.9,
      clearcoatRoughness: 0.04,
      sheen: 0.12,
      envMapIntensity: 0.85
    }
  );
  const dominoTextures = getDominoSurfaceTextures(pipStyle);
  porcelainMat.map = dominoTextures.porcelainMap;
  porcelainMat.roughnessMap = dominoTextures.porcelainRoughness;
  pipMat.map = null;

  accentMat = buildDominoMaterial(
    {
      ...(style.accent || {}),
      color: customFrameColor ?? frameStyle?.color ?? style.accent?.color,
      emissive: frameStyle?.emissive ?? style.accent?.emissive,
      metalness: frameStyle?.metalness ?? style.accent?.metalness,
      roughness: frameStyle?.roughness ?? style.accent?.roughness
    },
    {
      color: '#d7b03b',
      emissive: '#593d00',
      emissiveIntensity: dimIntensity(0.55),
      metalness: 1.0,
      roughness: 0.18,
      reflectivity: 1.0,
      envMapIntensity: 1.42,
      side: THREE.DoubleSide
    }
  );
  accentMat.polygonOffset = true;
  accentMat.polygonOffsetFactor = -1;
  accentMat.polygonOffsetUnits = -1;
  SHARED_DOMINO_MATERIALS.add(pipMat);
  const ringIntensitySource = style.accent?.ringEmissiveIntensity;
  dominoStyleProfile = {
    ringInner: style.accent?.ringInner ?? 0.107,
    ringOuter: style.accent?.ringOuter ?? 0.12,
    midlineDepth: style.accent?.midlineDepth ?? 0.01,
    pipRadius: style.pip?.radius ?? 0.085,
    ringEmissiveIntensity:
      typeof ringIntensitySource === 'number'
        ? dimIntensity(ringIntensitySource)
        : (accentMat.emissiveIntensity ?? dimIntensity(0.55))
  };
}

applyDominoStyle(currentDominoStyleOption);
const markerMat = new THREE.MeshStandardMaterial({
  color: '#facc15',
  emissive: new THREE.Color('#eab308'),
  roughness: 0.6,
  metalness: 0,
  transparent: true,
  opacity: 0.62,
  side: THREE.DoubleSide
});

function applyHighlightStyle(option = HIGHLIGHT_STYLE_OPTIONS[0]) {
  currentHighlightStyle = option ?? HIGHLIGHT_STYLE_OPTIONS[0];
  const gradient =
    currentHighlightStyle.gradient ??
    'conic-gradient(#fbbf24 360deg, #22c55e 0deg)';
  markerMat.color.set(currentHighlightStyle.color ?? '#15d16f');
  if (markerMat.emissive) {
    markerMat.emissive.set(currentHighlightStyle.emissive ?? '#0f172a');
    markerMat.emissiveIntensity = 0.5;
  }
  markerMat.opacity = currentHighlightStyle.opacity ?? 0.6;
  markerMat.needsUpdate = true;
  if (markers?.L?.material) {
    markers.L.material.color.copy(markerMat.color);
    markers.L.material.emissive?.copy?.(
      markerMat.emissive ?? new THREE.Color('#0f172a')
    );
    markers.L.material.opacity = markerMat.opacity;
    markers.L.material.needsUpdate = true;
  }
  if (markers?.R?.material) {
    markers.R.material.color.copy(markerMat.color);
    markers.R.material.emissive?.copy?.(
      markerMat.emissive ?? new THREE.Color('#0f172a')
    );
    markers.R.material.opacity = markerMat.opacity;
    markers.R.material.needsUpdate = true;
  }
  seatBadges.forEach((badge) => {
    badge?.style?.setProperty?.('--timer-gradient', gradient);
    const core = badge?.querySelector?.('.seat-badge-core');
    if (core) {
      core.textContent = currentHighlightStyle.icon || core.textContent || '🎯';
    }
  });
  seatOverlay.style.setProperty('--timer-gradient', gradient);
}

/* ---------- Game Collections (pre-declare for style refresh) ---------- */
let N = 4;
let players = [];
let boneyard = [];
let chain = [];

const boneyardStackG = new THREE.Group();
const BONEYARD_STACK_POSITION = new THREE.Vector3(
  0,
  CLOTH_TOP + 0.006,
  CLOTH_RADIUS * 0.45
);
boneyardStackG.position.copy(BONEYARD_STACK_POSITION);
piecesG.add(boneyardStackG);
const BONEYARD_STACK_STEP = DOMINO_WORLD_SCALE * 0.22 * 0.1 * 1.02;
const MAX_BONEYARD_DISPLAY = 12;
let boneyardStackVisible = 0;
let boneyardStackTopLocal = 0;

const drawAnimations = [];
const DRAW_ANIM_DURATION = 760;
const OPENING_SHUFFLE_ANIM_DURATION = 620;
const OPENING_DEAL_ANIM_DURATION = 560;
const OPENING_DEAL_STEP_DELAY = 76;
const PLACE_ANIM_DURATION = 1450;
const PLACE_ANIM_PICK_HOLD = 0.18;
const PLACE_ANIM_LIFT_END = 0.34;
const PLACE_ANIM_CARRY_END = 0.74;
const PLACE_ANIM_LOWER_END = 0.92;
const PLACE_ANIM_ARC = 0.075;
// Placement now uses the seated character rigs directly; no procedural contact hand overlay.
const CPU_PLAY_DELAY = 2600;


function disposeDominoMesh(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  try {
    mesh.traverse((child) => {
      if (!child.isMesh && !child.isLine) return;
      if (child.geometry?.dispose && !sharedDominoGeometry.has(child.geometry)) {
        try {
          child.geometry.dispose();
        } catch {}
      }
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      materials.forEach((material) => {
        if (!material || SHARED_DOMINO_MATERIALS.has(material)) return;
        if (material.dispose) {
          try {
            material.dispose();
          } catch {}
        }
      });
    });
  } catch {}
}

function clearExistingDominoMeshes() {
  if (Array.isArray(players)) {
    players.forEach((player) => {
      player?.hand?.forEach((tile) => {
        if (tile?.mesh) {
          disposeDominoMesh(tile.mesh);
          tile.mesh = null;
        }
      });
    });
  }
  activeHandMeshes.clear();
  if (Array.isArray(chain)) {
    chain.forEach((segment) => {
      if (segment?.mesh) {
        disposeDominoMesh(segment.mesh);
        segment.mesh = null;
      }
    });
  }
  drawAnimations.forEach((anim) => {
    if (anim?.mesh) {
      disposeDominoMesh(anim.mesh);
    }
  });
  drawAnimations.length = 0;
  placementAnimations.forEach((anim) => {
    // A theme change rebuilds the chain immediately, even mid-throw.
    if (anim?.segment) anim.segment.animating = false;
    if (anim?.mesh) {
      disposeDominoMesh(anim.mesh);
    }
  });
  placementAnimations.length = 0;
  while (boneyardStackG.children.length) disposeDominoMesh(boneyardStackG.children.at(-1));
  boneyardStackVisible = 0;
  boneyardStackTopLocal = 0;
}

const configButtonEl = document.getElementById('configButton');
const configPanelEl = document.getElementById('configPanel');
const configSectionsEl = document.getElementById('configSections');
const configCloseEl = document.getElementById('configClose');
if (configButtonEl) {
  configButtonEl.setAttribute('aria-controls', 'configPanel');
  configButtonEl.setAttribute('aria-expanded', 'false');
}
if (configPanelEl) {
  configPanelEl.setAttribute('aria-hidden', 'true');
}

function saveAppearance() {
  try {
    const normalized = sanitizeAppearance(appearance);
    appearance = normalized;
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(normalized));
  } catch (error) {
    console.warn('Failed to persist Domino appearance', error);
  }
}

function applyAppearanceChange({ refresh = true } = {}) {
  appearance = sanitizeAppearance(appearance);
  applyTableTheme(
    TABLE_THEME_OPTIONS[appearance.tableTheme] ?? TABLE_THEME_OPTIONS[0]
  );
  clearExistingDominoMeshes();
  updateTableMaterials();
  applyDominoStyle(
    DOMINO_STYLE_OPTIONS[appearance.dominoStyle] ?? DOMINO_STYLE_OPTIONS[0],
    DOMINO_DOT_STYLE_OPTIONS[appearance.dominoDotStyle] ??
      DOMINO_DOT_STYLE_OPTIONS[0],
    DOMINO_FRAME_STYLE_OPTIONS[appearance.dominoFrameStyle] ??
      DOMINO_FRAME_STYLE_OPTIONS[0]
  );
  applyHighlightStyle(
    HIGHLIGHT_STYLE_OPTIONS[appearance.highlightStyle] ??
      HIGHLIGHT_STYLE_OPTIONS[0]
  );
  Object.values(tableMaterials).forEach((material) => {
    if (material && typeof material.needsUpdate === 'boolean') {
      material.needsUpdate = true;
    }
    if (material?.map) {
      material.map.needsUpdate = true;
    }
    if (material?.roughnessMap) {
      material.roughnessMap.needsUpdate = true;
    }
  });
  buildChairs(
    CHAIR_THEME_OPTIONS[appearance.chairTheme] ?? DEFAULT_CHAIR_THEME
  );
  renderHands();
  renderChain();
  renderBoneyardStack();
  refreshSeatBadges(buildSeatAvatarSources(N), buildSeatNames(N));
  saveAppearance();
  if (refresh) {
    refreshConfigUI();
  }
}

function applyFrameRateSelection(
  optionId,
  { refreshUi = true, source = 'system' } = {}
) {
  const resolvedId =
    FRAME_RATE_OPTIONS_BY_ID[optionId] ||
    FRAME_RATE_OPTIONS_BY_ID[LEGACY_FRAME_RATE_ALIASES[optionId]]
      ? LEGACY_FRAME_RATE_ALIASES[optionId] || optionId
      : DEFAULT_FRAME_RATE_ID;
  if (source === 'manual') {
    lastManualFrameRateSelectionAt = performance.now();
    slowFrameAccumulatorMs = 0;
  }
  frameRateId = resolvedId;
  frameQuality = buildFrameQuality(resolvedId);
  frameTiming = buildFrameTiming(frameQuality);
  persistFrameRateSelection(resolvedId);
  applyRendererQuality(frameQuality);
  applyDominoStyle(
    currentDominoStyleOption,
    currentDominoDotStyleOption,
    currentDominoFrameStyleOption
  );
  buildChairs(
    CHAIR_THEME_OPTIONS[appearance.chairTheme] ?? DEFAULT_CHAIR_THEME
  );
  renderChain();
  renderBoneyardStack();
  if (refreshUi) {
    refreshConfigUI();
  }
}

window.addEventListener('dominoRoyalInventoryUpdate', (event) => {
  const targetAccount = resolveDominoAccountId(event?.detail?.accountId);
  const currentAccount = resolveDominoAccountId();
  if (!event?.detail?.accountId || targetAccount === currentAccount) {
    dominoInventory = getDominoInventory(currentAccount);
    appearance = sanitizeAppearance(appearance, dominoInventory);
    applyAppearanceChange({ refresh: true });
  }
}, { signal: listenerSignal });

function createOptionPreview(key, option) {
  const swatch = document.createElement('div');
  swatch.style.width = '100%';
  swatch.style.height = '1.5rem';
  swatch.style.borderRadius = '0.75rem';
  swatch.style.border = '1px solid rgba(255,255,255,0.12)';
  if (option?.thumbnail) {
    swatch.style.position = 'relative';
    swatch.style.overflow = 'hidden';
    swatch.style.height = '3rem';
    const thumbImage = document.createElement('img');
    thumbImage.src = option.thumbnail;
    thumbImage.alt = `${option?.label || option?.id || 'Option'} thumbnail`;
    thumbImage.loading = 'lazy';
    thumbImage.decoding = 'async';
    thumbImage.style.width = '100%';
    thumbImage.style.height = '100%';
    thumbImage.style.objectFit = 'cover';
    swatch.appendChild(thumbImage);
  }
  switch (key) {
    case 'tableTheme': {
      swatch.style.background = 'linear-gradient(135deg, #0f172a, #1f2937)';
      const label = document.createElement('span');
      label.textContent = option?.label || 'Table';
      label.style.display = 'inline-block';
      label.style.padding = '0.12rem 0.4rem';
      label.style.borderRadius = '0.5rem';
      label.style.background = 'rgba(255,255,255,0.08)';
      label.style.fontSize = '0.72rem';
      label.style.fontWeight = '700';
      label.style.letterSpacing = '0.04em';
      swatch.appendChild(label);
      break;
    }
    case 'tableWood':
      swatch.style.position = 'relative';
      swatch.style.overflow = 'hidden';
      swatch.style.background = `linear-gradient(135deg, ${option.baseHex ?? option.top}, ${option.accentHex ?? option.rim})`;
      if (option?.thumbnail) {
        const thumbImage = document.createElement('img');
        thumbImage.src = option.thumbnail;
        thumbImage.alt = `${option?.label || option?.id || 'Table finish'} thumbnail`;
        thumbImage.loading = 'lazy';
        thumbImage.decoding = 'async';
        thumbImage.style.position = 'absolute';
        thumbImage.style.inset = '0';
        thumbImage.style.width = '100%';
        thumbImage.style.height = '100%';
        thumbImage.style.objectFit = 'cover';
        swatch.appendChild(thumbImage);
      }
      {
        const sheen = document.createElement('div');
        sheen.style.position = 'absolute';
        sheen.style.inset = '0';
        sheen.style.background =
          'linear-gradient(135deg, rgba(255,255,255,0.14), rgba(15,23,42,0.55))';
        sheen.style.pointerEvents = 'none';
        swatch.appendChild(sheen);
      }
      {
        const grain =
          (option?.grainId && WOOD_GRAIN_OPTIONS_BY_ID[option.grainId]) ||
          WOOD_GRAIN_OPTIONS[0];
        if (grain?.label) {
          const badge = document.createElement('span');
          badge.textContent = grain.label.slice(0, 16);
          badge.style.position = 'absolute';
          badge.style.right = '0.4rem';
          badge.style.bottom = '0.35rem';
          badge.style.padding = '0.12rem 0.4rem';
          badge.style.borderRadius = '999px';
          badge.style.fontSize = '0.5rem';
          badge.style.fontWeight = '700';
          badge.style.letterSpacing = '0.12em';
          badge.style.textTransform = 'uppercase';
          badge.style.color = 'rgba(226,232,240,0.92)';
          badge.style.background = 'rgba(15,23,42,0.7)';
          badge.style.pointerEvents = 'none';
          swatch.appendChild(badge);
        }
      }
      break;
    case 'tableCloth':
      swatch.style.background = `linear-gradient(135deg, ${option.feltTop}, ${option.feltBottom})`;
      break;
    case 'dominoStyle':
      swatch.style.position = 'relative';
      swatch.style.overflow = 'hidden';
      {
        const [topColor, bottomColor] =
          Array.isArray(option.preview) && option.preview.length >= 2
            ? option.preview
            : ['#1f2937', '#0f172a'];
        swatch.style.background = `linear-gradient(135deg, ${topColor}, ${bottomColor})`;
      }
      {
        const pip = document.createElement('div');
        pip.style.position = 'absolute';
        pip.style.width = '0.58rem';
        pip.style.height = '0.58rem';
        pip.style.borderRadius = '50%';
        pip.style.left = '0.5rem';
        pip.style.top = '0.46rem';
        pip.style.background = option.pip?.color ?? '#111827';
        pip.style.boxShadow = `0 0 0 2px ${option.accent?.color ?? '#d8af37'}`;
        pip.style.opacity = '0.95';
        pip.style.pointerEvents = 'none';
        swatch.appendChild(pip);
      }
      {
        const inset = document.createElement('div');
        inset.style.position = 'absolute';
        inset.style.inset = 'auto 0.4rem 0.3rem 0.4rem';
        inset.style.height = '0.22rem';
        inset.style.borderRadius = '999px';
        inset.style.background = option.accent?.color ?? '#d8af37';
        inset.style.opacity = '0.9';
        inset.style.boxShadow = '0 0.15rem 0.35rem rgba(0,0,0,0.32)';
        inset.style.pointerEvents = 'none';
        swatch.appendChild(inset);
      }
      break;
    case 'dominoDotStyle': {
      swatch.style.position = 'relative';
      swatch.style.overflow = 'hidden';
      swatch.style.background = 'linear-gradient(135deg, #111827, #0f172a)';
      const dot = document.createElement('div');
      dot.style.position = 'absolute';
      dot.style.left = '50%';
      dot.style.top = '50%';
      dot.style.transform = 'translate(-50%, -50%)';
      dot.style.width = '0.95rem';
      dot.style.height = '0.95rem';
      dot.style.borderRadius = '999px';
      dot.style.background = option.color ?? '#121314';
      dot.style.boxShadow = `0 0 0 2px ${option.emissive ?? '#d8af37'}`;
      dot.style.display = 'grid';
      dot.style.placeItems = 'center';
      dot.style.fontSize = '0.62rem';
      dot.style.fontWeight = '800';
      dot.style.color = '#111827';
      dot.textContent = option.icon ?? '♟';
      swatch.appendChild(dot);
      break;
    }
    case 'dominoFrameStyle': {
      swatch.style.position = 'relative';
      swatch.style.overflow = 'hidden';
      swatch.style.background = 'linear-gradient(135deg, #f8fafc, #e2e8f0)';
      const frame = document.createElement('div');
      frame.style.position = 'absolute';
      frame.style.inset = '0.25rem';
      frame.style.borderRadius = '0.5rem';
      frame.style.border = `3px solid ${option.color ?? '#d8af37'}`;
      frame.style.boxShadow = `0 0 0 1px rgba(15,23,42,0.3), inset 0 0 0 1px ${option.emissive ?? '#7a5300'}`;
      swatch.appendChild(frame);
      break;
    }
    case 'highlightStyle': {
      swatch.style.position = 'relative';
      swatch.style.overflow = 'hidden';
      swatch.style.background =
        'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.18), rgba(0,0,0,0.1))';
      const ring = document.createElement('div');
      ring.className = 'avatar-timer-ring';
      ring.style.position = 'absolute';
      ring.style.inset = '0.25rem';
      ring.style.setProperty(
        '--timer-gradient',
        option.gradient ?? 'conic-gradient(#fbbf24 360deg, #22c55e 0deg)'
      );
      swatch.appendChild(ring);
      const icon = document.createElement('div');
      icon.style.position = 'absolute';
      icon.style.inset = '0';
      icon.style.display = 'grid';
      icon.style.placeItems = 'center';
      icon.style.fontSize = '1rem';
      icon.style.fontWeight = '800';
      icon.textContent = option.icon || '🎯';
      swatch.appendChild(icon);
      break;
    }
    case 'chairTheme':
      swatch.style.background = option.seatColor;
      break;
    default:
      swatch.style.background = '#1f2937';
  }
  return swatch;
}

function refreshConfigUI() {
  if (!configSectionsEl) return;
  configSectionsEl.replaceChildren();
  if (arenaSignature) {
    const summary = document.createElement('p');
    summary.textContent = (arenaSignature.label || 'Existing arena styles') + ' · Equip a Signature set in Store before the next match.';
    configSectionsEl.appendChild(summary);
  }
  getVisibleTableSetupSections().forEach((section) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'config-section';
    const label = document.createElement('h4');
    label.textContent = section.label;
    wrapper.appendChild(label);
    const optionsGrid = document.createElement('div');
    optionsGrid.className = 'config-options';
    optionsGrid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(110px, 1fr))';
    const availableOptions = getUnlockedOptions(section.key, dominoInventory);
    availableOptions.forEach((option) => {
      const idx = findDominoOptionIndex(section.key, option.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'config-option';
      button.style.alignItems = 'stretch';
      if (appearance[section.key] === idx) {
        button.classList.add('active');
      }
      button.appendChild(createOptionPreview(section.key, option));
      const name = document.createElement('span');
      name.textContent = option.label ?? option.id;
      button.appendChild(name);
      button.addEventListener('click', () => {
        if (appearance[section.key] === idx) return;
        appearance[section.key] = idx;
        applyAppearanceChange({ refresh: false });
        refreshConfigUI();
      });
      optionsGrid.appendChild(button);
    });
    wrapper.appendChild(optionsGrid);
    configSectionsEl.appendChild(wrapper);
  });

  const feedbackWrapper = document.createElement('div');
  feedbackWrapper.className = 'config-section';
  const feedbackLabel = document.createElement('h4');
  feedbackLabel.textContent = 'Audio & haptics';
  feedbackWrapper.appendChild(feedbackLabel);
  const feedbackGrid = document.createElement('div');
  feedbackGrid.className = 'config-options';
  feedbackGrid.style.gridTemplateColumns =
    'repeat(auto-fit, minmax(140px, 1fr))';
  [
    {
      key: 'sound',
      label: feedbackSettings.sound ? 'Sound on' : 'Sound muted',
      helper: 'Procedural knocks & win jingles'
    },
    {
      key: 'haptics',
      label: feedbackSettings.haptics ? 'Haptics on' : 'Haptics off',
      helper: 'Short vibrations on plays'
    }
  ].forEach((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'config-option';
    if (feedbackSettings[option.key]) {
      button.classList.add('active');
    }
    button.setAttribute('aria-pressed', String(!!feedbackSettings[option.key]));
    const label = document.createElement('span');
    label.textContent = option.label;
    button.appendChild(label);
    const helper = document.createElement('div');
    helper.textContent = option.helper;
    helper.style.fontSize = '0.65rem';
    helper.style.color = 'rgba(226,232,240,0.78)';
    helper.style.fontWeight = '700';
    helper.style.lineHeight = '1.35';
    button.appendChild(helper);
    button.addEventListener('click', () => {
      setFeedbackSettings({ [option.key]: !feedbackSettings[option.key] });
    });
    feedbackGrid.appendChild(button);
  });
  const feedbackHint = document.createElement('p');
  feedbackHint.textContent =
    'Follows system “reduced motion” — haptics stay off if your OS prefers it.';
  feedbackHint.style.margin = '0';
  feedbackHint.style.fontSize = '0.65rem';
  feedbackHint.style.color = 'rgba(226,232,240,0.7)';
  feedbackHint.style.lineHeight = '1.4';
  feedbackWrapper.appendChild(feedbackGrid);
  feedbackWrapper.appendChild(feedbackHint);
  configSectionsEl.appendChild(feedbackWrapper);

  const graphicsWrapper = document.createElement('div');
  graphicsWrapper.className = 'config-section';
  const graphicsLabel = document.createElement('h4');
  graphicsLabel.textContent = 'Graphics';
  graphicsWrapper.appendChild(graphicsLabel);
  const graphicsGrid = document.createElement('div');
  graphicsGrid.className = 'config-options';
  graphicsGrid.style.gridTemplateColumns =
    'repeat(auto-fit, minmax(200px, 1fr))';
  FRAME_RATE_OPTIONS.forEach((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'config-option';
    if (frameRateId === option.id) {
      button.classList.add('active');
    }
    button.setAttribute('aria-pressed', String(frameRateId === option.id));
    const label = document.createElement('span');
    label.textContent = option.label;
    button.appendChild(label);
    const line = document.createElement('div');
    line.style.display = 'flex';
    line.style.width = '100%';
    line.style.justifyContent = 'space-between';
    line.style.alignItems = 'center';
    line.style.gap = '0.35rem';
    line.style.fontSize = '0.72rem';
    line.style.fontWeight = '700';
    line.style.letterSpacing = '0.04em';
    const fpsTag = document.createElement('strong');
    fpsTag.textContent = `${option.fps} FPS`;
    fpsTag.style.fontSize = '0.78rem';
    fpsTag.style.color = 'var(--fg)';
    line.appendChild(fpsTag);
    const resolution = document.createElement('span');
    resolution.textContent = option.resolution || '';
    resolution.style.color = 'rgba(226,232,240,0.76)';
    resolution.style.fontSize = '0.65rem';
    resolution.style.textAlign = 'right';
    resolution.style.flex = '1';
    resolution.style.letterSpacing = '0.05em';
    line.appendChild(resolution);
    button.appendChild(line);
    if (option.description) {
      const desc = document.createElement('p');
      desc.textContent = option.description;
      desc.style.margin = '0';
      desc.style.fontSize = '0.65rem';
      desc.style.lineHeight = '1.35';
      desc.style.color = 'rgba(226,232,240,0.74)';
      desc.style.fontWeight = '600';
      button.appendChild(desc);
    }
    button.addEventListener('click', () => {
      if (frameRateId === option.id) return;
      applyFrameRateSelection(option.id, { refreshUi: false, source: 'manual' });
      refreshConfigUI();
    });
    graphicsGrid.appendChild(button);
  });
  graphicsWrapper.appendChild(graphicsGrid);
  configSectionsEl.appendChild(graphicsWrapper);
}

function closeConfigPanel() {
  configPanelEl?.classList.remove('active');
  configPanelEl?.setAttribute('aria-hidden', 'true');
  configButtonEl?.setAttribute('aria-expanded', 'false');
}

configButtonEl?.addEventListener('click', () => {
  const isOpen = configPanelEl?.classList.toggle('active');
  if (typeof isOpen === 'boolean') {
    configPanelEl?.setAttribute('aria-hidden', String(!isOpen));
    configButtonEl?.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      refreshConfigUI();
      window.requestAnimationFrame(() => {
        try {
          configPanelEl?.focus?.();
        } catch {}
      });
    }
  }
});
configCloseEl?.addEventListener('click', () => closeConfigPanel());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeConfigPanel();
  }
}, { signal: listenerSignal });

if (typeof MutationObserver !== 'undefined') {
  selfVideoObserver = new MutationObserver(() => {
    anchoredSelfVideoElement = null;
    anchorSelfVideoToBottomSeat();
  });
  selfVideoObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}

/* ---------- Domino Royal seated human characters ---------- */
const POLYHAVEN_CLOTH_MATERIALS = Object.freeze({
  denim: {
    source: 'Poly Haven denim_fabric 1k glTF CC0',
    gltf: 'https://dl.polyhaven.org/file/ph-assets/Textures/gltf/1k/denim_fabric/denim_fabric_1k.gltf',
    color: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_nor_gl_1k.jpg',
    roughness: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_rough_1k.jpg',
    tint: 0x314d86
  },
  check: {
    source: 'Poly Haven gingham_check 1k glTF CC0',
    gltf: 'https://dl.polyhaven.org/file/ph-assets/Textures/gltf/1k/gingham_check/gingham_check_1k.gltf',
    color: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gingham_check/gingham_check_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gingham_check/gingham_check_nor_gl_1k.jpg',
    roughness: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gingham_check/gingham_check_rough_1k.jpg',
    tint: 0x9f3651
  },
  hessian: {
    source: 'Poly Haven hessian_230 1k glTF CC0',
    gltf: 'https://dl.polyhaven.org/file/ph-assets/Textures/gltf/1k/hessian_230/hessian_230_1k.gltf',
    color: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/hessian_230_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/hessian_230_nor_gl_1k.jpg',
    roughness: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/hessian_230_rough_1k.jpg',
    tint: 0xa27445
  },
  floral: {
    source: 'Poly Haven floral_jacquard 1k glTF CC0',
    gltf: 'https://dl.polyhaven.org/file/ph-assets/Textures/gltf/1k/floral_jacquard/floral_jacquard_1k.gltf',
    color: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/floral_jacquard/floral_jacquard_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/floral_jacquard/floral_jacquard_nor_gl_1k.jpg',
    roughness: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/floral_jacquard/floral_jacquard_rough_1k.jpg',
    tint: 0x6d3f7f
  },
  fleece: {
    source: 'Poly Haven knitted_fleece 1k glTF CC0',
    gltf: 'https://dl.polyhaven.org/file/ph-assets/Textures/gltf/1k/knitted_fleece/knitted_fleece_1k.gltf',
    color: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/knitted_fleece/knitted_fleece_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/knitted_fleece/knitted_fleece_nor_gl_1k.jpg',
    roughness: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/knitted_fleece/knitted_fleece_rough_1k.jpg',
    tint: 0x4b5563
  },
  picnic: {
    source: 'Poly Haven fabric_pattern_07 1k glTF CC0',
    gltf: 'https://dl.polyhaven.org/file/ph-assets/Textures/gltf/1k/fabric_pattern_07/fabric_pattern_07_1k.gltf',
    color: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_col_1_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_nor_gl_1k.jpg',
    roughness: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_rough_1k.jpg',
    tint: 0xc44f42
  }
});

const DOMINO_CHARACTER_CLOTH_COMBOS = Object.freeze({
  royalDenim: {
    upper: { material: 'denim', tint: 0x2f5f9f, repeat: 4.2 },
    lower: { material: 'hessian', tint: 0x9b6b3f, repeat: 3.4 },
    accent: { material: 'fleece', tint: 0xd8dee9, repeat: 5.0 }
  },
  casinoCheck: {
    upper: { material: 'check', tint: 0xb7375d, repeat: 3.8 },
    lower: { material: 'denim', tint: 0x243e70, repeat: 4.4 },
    accent: { material: 'hessian', tint: 0xf4d7a1, repeat: 3.2 }
  },
  linenStreet: {
    upper: { material: 'hessian', tint: 0xb68452, repeat: 3.6 },
    lower: { material: 'fleece', tint: 0x374151, repeat: 5.2 },
    accent: { material: 'denim', tint: 0x4a6fa4, repeat: 4.0 }
  },
  jacquardNight: {
    upper: { material: 'floral', tint: 0x7c3f88, repeat: 3.2 },
    lower: { material: 'denim', tint: 0x1f335f, repeat: 4.5 },
    accent: { material: 'check', tint: 0xe3c16f, repeat: 4.0 }
  },
  softFleece: {
    upper: { material: 'fleece', tint: 0x556070, repeat: 5.3 },
    lower: { material: 'hessian', tint: 0x8b633f, repeat: 3.7 },
    accent: { material: 'floral', tint: 0xb88ab8, repeat: 3.0 }
  },
  patternedRed: {
    upper: { material: 'picnic', tint: 0xc44f42, repeat: 3.4 },
    lower: { material: 'denim', tint: 0x263f73, repeat: 4.7 },
    accent: { material: 'fleece', tint: 0xf1f5f9, repeat: 5.0 }
  },
  mixedDenim: {
    upper: { material: 'denim', tint: 0x3b6ea8, repeat: 4.0 },
    lower: { material: 'check', tint: 0x4f6f93, repeat: 4.2 },
    accent: { material: 'hessian', tint: 0xd6a35f, repeat: 3.2 }
  }
});

const DOMINO_CHARACTER_THEMES = Object.freeze([
  {
    id: 'rpm-current-domino',
    urls: ['https://threejs.org/examples/models/gltf/readyplayer.me.glb'],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'royalDenim',
    hairColor: 0x24150f,
    eyeColor: 0x2f5d7c,
    skinTone: 0xd9a27d
  },
  {
    id: 'rpm-67d411-domino',
    urls: [
      'https://models.readyplayer.me/67d411b30787acbf58ce58ac.glb',
      'https://api.readyplayer.me/v1/avatars/67d411b30787acbf58ce58ac.glb',
      'https://avatars.readyplayer.me/67d411b30787acbf58ce58ac.glb'
    ],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'casinoCheck',
    hairColor: 0x14100c,
    eyeColor: 0x5a3d2b,
    skinTone: 0xc78f68
  },
  {
    id: 'rpm-67f433-domino',
    urls: [
      'https://models.readyplayer.me/67f433b69dc08cf26d2cf585.glb',
      'https://api.readyplayer.me/v1/avatars/67f433b69dc08cf26d2cf585.glb',
      'https://avatars.readyplayer.me/67f433b69dc08cf26d2cf585.glb'
    ],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'linenStreet',
    hairColor: 0x2c1b12,
    eyeColor: 0x406a45,
    skinTone: 0xe0b18d
  },
  {
    id: 'rpm-67e1b5-domino',
    urls: [
      'https://models.readyplayer.me/67e1b51ae11c93725e4395c9.glb',
      'https://api.readyplayer.me/v1/avatars/67e1b51ae11c93725e4395c9.glb',
      'https://avatars.readyplayer.me/67e1b51ae11c93725e4395c9.glb'
    ],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'jacquardNight',
    hairColor: 0x3a2418,
    eyeColor: 0x364f7d,
    skinTone: 0xb87957
  },
  {
    id: 'webgl-vietnam-human-domino',
    urls: ['https://raw.githubusercontent.com/hmthanh/3d-human-model/main/TranThiNgocTham.glb'],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'softFleece',
    hairColor: 0x120d0a,
    eyeColor: 0x33271e,
    skinTone: 0xd39a72
  },
  {
    id: 'webgl-ai-teacher-domino',
    urls: ['https://raw.githubusercontent.com/Surbh77/AI-teacher/main/avatar.glb'],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'patternedRed',
    hairColor: 0x231915,
    eyeColor: 0x3d5f73,
    skinTone: 0xc88b64
  },
  {
    id: 'webgl-ai-teacher-1-domino',
    urls: ['https://raw.githubusercontent.com/Surbh77/AI-teacher/main/avatar1.glb'],
    scale: 1,
    seatOffsetY: -0.56,
    seatOffsetZ: 0.52,
    handLift: 1.04,
    clothCombo: 'mixedDenim',
    hairColor: 0x0f0b08,
    eyeColor: 0x4c3425,
    skinTone: 0xe3b08b
  }
]);
const DOMINO_PLAYER_CHARACTER = typeof window !== 'undefined' && window.__DOMINO_ROYAL_PLAYER_CHARACTER__
  ? Object.freeze({
      ...window.__DOMINO_ROYAL_PLAYER_CHARACTER__,
      urls: window.__DOMINO_ROYAL_PLAYER_CHARACTER__.modelUrls,
      scale: 1, seatOffsetY: -0.56, seatOffsetZ: 0.52, handLift: 1.04
    })
  : null;
const DOMINO_CHARACTER_PROPORTION_SCALE = 2.5;
const DOMINO_HUMAN_CHARACTER_SCALE_BOOST = 0.63;
// Seat avatars from the chair footprint instead of adding a table-facing Z offset.
// This keeps every human visually aligned with the chair that owns the seat.
const DOMINO_CHARACTER_CHAIR_SEAT_OUTWARD_BIAS = 0.02;
// Slide only the AI/upper-seat characters inward so their hands sit closer to their domino racks.
const DOMINO_CHARACTER_INWARD_DOMINO_REACH_BIAS = 0.04;
const DOMINO_HUMAN_CHARACTER_CHAIR_SEAT_OUTWARD_BIAS = 0.12;
const DOMINO_CHARACTER_EXTRA_LOWER_OFFSET = 1.76;
const DOMINO_HUMAN_CHARACTER_EXTRA_LOWER_OFFSET = -0.2;
const ENABLE_DOMINO_CHARACTER_HELD_RACKS = false;
const DOMINO_CHARACTER_CACHE = new Map();
const DOMINO_CHARACTER_TEXTURE_CACHE = new Map();
let dominoCharacterThemeOrder = DOMINO_CHARACTER_THEMES.map((_, index) => index);
const dominoCharacterInstances = [];
const dominoCharacterRigs = new Map();
const dominoCharacterActions = [];
let dominoCharacterBuildToken = 0;

const ENABLE_DOMINO_SEATED_HUMANS =
  typeof window === 'undefined' || window.__DOMINO_ROYAL_ENABLE_SEATED_HUMANS !== false;

function buildDominoFallbackCharacterTemplate() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf2c7a5, roughness: 0.72, metalness: 0.02 });
  const suit = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.78, metalness: 0.04 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.84, metalness: 0.02 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 18), skin);
  head.position.set(0, 1.42, 0.02);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 8, 18), suit);
  torso.position.set(0, 1.02, 0.01);
  torso.rotation.x = THREE.MathUtils.degToRad(-7);
  const makeLimb = (radius, depth, material) => new THREE.Mesh(new THREE.CapsuleGeometry(radius, depth, 6, 12), material);
  const leftArm = makeLimb(0.045, 0.46, suit);
  leftArm.position.set(-0.22, 0.8, 0.24);
  leftArm.rotation.set(THREE.MathUtils.degToRad(62), 0, THREE.MathUtils.degToRad(-14));
  const rightArm = makeLimb(0.045, 0.46, suit);
  rightArm.position.set(0.22, 0.8, 0.24);
  rightArm.rotation.set(THREE.MathUtils.degToRad(62), 0, THREE.MathUtils.degToRad(14));
  const leftLeg = makeLimb(0.055, 0.56, dark);
  leftLeg.position.set(-0.1, 0.48, 0.27);
  leftLeg.rotation.set(THREE.MathUtils.degToRad(86), 0, THREE.MathUtils.degToRad(-4));
  const rightLeg = makeLimb(0.055, 0.56, dark);
  rightLeg.position.set(0.1, 0.48, 0.27);
  rightLeg.rotation.set(THREE.MathUtils.degToRad(86), 0, THREE.MathUtils.degToRad(4));
  group.add(head, torso, leftArm, rightArm, leftLeg, rightLeg);
  group.traverse((obj) => {
    if (!obj?.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  return group;
}

async function loadDominoCharacterTemplate(theme) {
  const urls = Array.isArray(theme?.urls) ? theme.urls.filter(Boolean) : [];
  if (!urls.length) throw new Error('Missing Domino character URLs');
  const cacheKey = `${theme.id}:${urls.join('|')}`;
  if (DOMINO_CHARACTER_CACHE.has(cacheKey)) return DOMINO_CHARACTER_CACHE.get(cacheKey);
  const promise = (async () => {
    const loader = createConfiguredGltfLoader();
    let lastError = null;
    for (const url of urls) {
      try {
        const gltf = await loader.loadAsync(url);
        const root = gltf?.scene || gltf?.scenes?.[0];
        if (root) {
          prepareLoadedModel(root, { preserveGltfTextureMapping: true });
          return root;
        }
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error(`Unable to load Domino character ${theme.id}`);
  })();
  DOMINO_CHARACTER_CACHE.set(cacheKey, promise);
  promise.catch(() => DOMINO_CHARACTER_CACHE.delete(cacheKey));
  return promise;
}


function shuffleDominoCharacterThemeOrder() {
  const order = DOMINO_CHARACTER_THEMES.map((_, index) => index);
  const seedSource =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? crypto.getRandomValues(new Uint32Array(order.length))
      : null;
  for (let index = order.length - 1; index > 0; index -= 1) {
    const randomValue = seedSource?.[index] ?? Math.floor(Math.random() * 0xffffffff);
    const swapIndex = randomValue % (index + 1);
    [order[index], order[swapIndex]] = [order[swapIndex], order[index]];
  }
  dominoCharacterThemeOrder = order;
}

function getDominoCharacterThemeForSeat(seatIndex) {
  if (seatIndex === human && DOMINO_PLAYER_CHARACTER) return DOMINO_PLAYER_CHARACTER;
  const orderIndex = dominoCharacterThemeOrder[seatIndex % dominoCharacterThemeOrder.length];
  return DOMINO_CHARACTER_THEMES[orderIndex] || DOMINO_CHARACTER_THEMES[seatIndex % DOMINO_CHARACTER_THEMES.length] || DOMINO_CHARACTER_THEMES[0];
}

function loadDominoCharacterTexture(url, { isColor = false, repeat = 3 } = {}) {
  if (!url) return null;
  const cacheKey = `${url}|${isColor ? 'srgb' : 'linear'}|${repeat}`;
  if (DOMINO_CHARACTER_TEXTURE_CACHE.has(cacheKey)) return DOMINO_CHARACTER_TEXTURE_CACHE.get(cacheKey);
  const texture = textureLoader.load(
    url,
    (loaded) => {
      loaded.wrapS = THREE.RepeatWrapping;
      loaded.wrapT = THREE.RepeatWrapping;
      loaded.repeat.set(repeat, repeat);
      normalizePbrTexture(loaded, {
        isColor,
        maxAnisotropy: getRendererAnisotropyCap()
      });
    },
    undefined,
    () => DOMINO_CHARACTER_TEXTURE_CACHE.delete(cacheKey)
  );
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  normalizePbrTexture(texture, {
    isColor,
    maxAnisotropy: getRendererAnisotropyCap()
  });
  texture.userData.dominoCanDispose = false;
  DOMINO_CHARACTER_TEXTURE_CACHE.set(cacheKey, texture);
  return texture;
}

function isNearlyWhiteMaterial(mat) {
  if (!mat?.color) return false;
  return mat.color.r > 0.82 && mat.color.g > 0.82 && mat.color.b > 0.82 && !mat.map;
}

function isLowSaturationLightMaterial(mat) {
  if (!mat?.color || mat.map) return false;
  const max = Math.max(mat.color.r, mat.color.g, mat.color.b);
  const min = Math.min(mat.color.r, mat.color.g, mat.color.b);
  return max > 0.72 && max - min < 0.18;
}

function classifyDominoHumanSurface(obj, mat) {
  const name = `${obj?.name || ''} ${mat?.name || ''}`.toLowerCase();
  if (/eye|iris|pupil|cornea|wolf3d_eyes/.test(name)) return 'eye';
  if (/hair|brow|beard|mustache|moustache|lash|wolf3d_hair|wolf3d_beard|wolf3d_eyebrow/.test(name)) return 'hair';
  if (/teeth|tooth|tongue|mouth|gum/.test(name)) return 'mouth';
  if (/shoe|boot|sole|sneaker|footwear|wolf3d_outfit_footwear/.test(name)) return 'shoe';
  if (/skin|head|face|neck|hand|finger|wolf3d_head|wolf3d_body|bodymesh/.test(name) && !/outfit|shirt|pants|trouser|shoe|sock|cloth|jacket|hood|dress|skirt|uniform|suit/.test(name)) return 'skin';
  if (/shirt|top|torso|chest|jacket|hood|dress|skirt|sleeve|upper|outfit_top|wolf3d_outfit_top/.test(name)) return 'upperCloth';
  if (/pants|trouser|jean|short|legging|bottom|outfit_bottom|wolf3d_outfit_bottom/.test(name)) return 'lowerCloth';
  if (/tie|scarf|belt|strap|bag|hat|cap|glove|sock|accessory|accent/.test(name)) return 'accentCloth';
  if (/cloth|clothing|uniform|outfit|suit/.test(name)) return 'upperCloth';
  if (isNearlyWhiteMaterial(mat) && /torso|chest|spine|pelvis|hip|leg|arm|body|mesh/.test(name)) return 'upperCloth';
  return 'other';
}

function resolveDominoClothSlot(theme, slot, seatIndex) {
  const combo = DOMINO_CHARACTER_CLOTH_COMBOS[theme?.clothCombo] || DOMINO_CHARACTER_CLOTH_COMBOS.royalDenim;
  const slotConfig = combo?.[slot] || combo?.upper || { material: 'denim' };
  const material = POLYHAVEN_CLOTH_MATERIALS[slotConfig.material] || POLYHAVEN_CLOTH_MATERIALS.denim;
  const repeatBoost = seatIndex === human ? 0.75 : 0;
  return {
    ...material,
    tint: slotConfig.tint ?? material.tint ?? 0xffffff,
    repeat: (slotConfig.repeat ?? 3.5) + repeatBoost
  };
}

function applyDominoClothMaterial(mat, cloth) {
  mat.map = loadDominoCharacterTexture(cloth.color, { isColor: true, repeat: cloth.repeat });
  mat.normalMap = loadDominoCharacterTexture(cloth.normal, { repeat: cloth.repeat });
  mat.roughnessMap = loadDominoCharacterTexture(cloth.roughness, { repeat: cloth.repeat });
  mat.color = new THREE.Color(cloth.tint ?? 0xffffff);
  mat.normalScale = new THREE.Vector2(0.28, 0.28);
  mat.roughness = 0.86;
  mat.metalness = 0.015;
  mat.userData = { ...(mat.userData || {}), polyhavenCloth: cloth.source, polyhavenGltf: cloth.gltf };
}

function enhanceDominoCharacterMaterials(instance, theme, seatIndex) {
  const clothSlots = {
    upperCloth: resolveDominoClothSlot(theme, 'upper', seatIndex),
    lowerCloth: resolveDominoClothSlot(theme, 'lower', seatIndex),
    accentCloth: resolveDominoClothSlot(theme, 'accent', seatIndex)
  };
  const skinColor = new THREE.Color(theme?.skinTone ?? 0xd2a07c);
  const hairColor = new THREE.Color(theme?.hairColor ?? 0x21150f);
  const eyeColor = new THREE.Color(theme?.eyeColor ?? 0x3f5f75);

  instance.traverse((obj) => {
    if (!obj?.isMesh) return;
    const sourceMaterials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const enhancedMaterials = sourceMaterials.map((sourceMat) => {
      if (!sourceMat) return sourceMat;
      const mat = sourceMat.clone ? sourceMat.clone() : new THREE.MeshStandardMaterial();
      const surface = classifyDominoHumanSurface(obj, mat);
      if (clothSlots[surface]) {
        applyDominoClothMaterial(mat, clothSlots[surface]);
      } else if (surface === 'hair') {
        mat.map = null;
        mat.color = hairColor.clone();
        mat.roughness = 0.56;
        mat.metalness = 0.02;
        mat.envMapIntensity = 0.28;
      } else if (surface === 'eye') {
        mat.map = null;
        mat.color = eyeColor.clone();
        mat.roughness = 0.18;
        mat.metalness = 0;
        mat.envMapIntensity = 1.1;
      } else if (surface === 'skin') {
        if (isLowSaturationLightMaterial(mat)) {
          mat.color = skinColor.clone();
        }
        mat.roughness = Math.min(mat.roughness ?? 0.62, 0.62);
        mat.metalness = 0;
      } else if (surface === 'shoe') {
        if (isLowSaturationLightMaterial(mat)) {
          mat.color = new THREE.Color(0x111827);
        }
        mat.roughness = 0.78;
        mat.metalness = 0.02;
      } else if (surface === 'mouth') {
        if (isNearlyWhiteMaterial(mat)) {
          mat.color = new THREE.Color(0xf8fafc);
        }
        mat.roughness = 0.32;
        mat.metalness = 0;
      } else if (isNearlyWhiteMaterial(mat)) {
        mat.color = skinColor.clone();
        mat.roughness = 0.58;
        mat.metalness = 0;
      }
      normalizeMaterialTextures(mat, getRendererAnisotropyCap());
      mat.needsUpdate = true;
      return mat;
    });
    obj.material = Array.isArray(obj.material) ? enhancedMaterials : enhancedMaterials[0];
  });
}

function clearDominoCharacters() {
  dominoCharacterActions.splice(0);
  dominoCharacterRigs.clear();
  while (dominoCharacterInstances.length) {
    const root = dominoCharacterInstances.pop();
    root?.userData?.dispose?.();
    root?.parent?.remove(root);
  }
}

function findDominoBone(root, hints) {
  // Match the joint itself before descendants such as HeadTop_End or HandIndex4.
  const normalize = (name) => String(name || '').toLowerCase()
    .replace(/mixamorig\d*|[^a-z0-9]/g, '')
    .replace(/(left|right)hand(thumb|index|middle|ring|pinky)/, '$1$2');
  const bones = [];
  root?.traverse?.((bone) => {
    if (bone?.isBone) bones.push({ bone, name: normalize(bone.name) });
  });
  for (const hint of hints || []) {
    const name = normalize(hint);
    const exact = bones.find((entry) => entry.name === name || entry.name === `${name}1`);
    if (exact) return exact.bone;
  }
  for (const hint of hints || []) {
    const name = normalize(hint);
    const partial = bones.find((entry) => entry.name.includes(name));
    if (partial) return partial.bone;
  }
  return null;
}

function findDominoFingerChain(root, hints) {
  const first = findDominoBone(root, hints);
  if (!first) return [];
  const chain = [first];
  let current = first;
  while (chain.length < 3) {
    const next = current.children?.find((child) => child?.isBone);
    if (!next) break;
    chain.push(next);
    current = next;
  }
  return chain;
}

function applyDominoFingerGrip(chain, amount, isThumb = false) {
  const grip = THREE.MathUtils.clamp(amount, 0, 1);
  chain.forEach((bone, index) => {
    const home = bone?.userData?.dominoGripHome;
    if (!bone || !home) return;
    const curl = isThumb ? [0.24, 0.42, 0.38][index] : [0.42, 0.72, 0.5][index];
    bone.quaternion.copy(home).multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), curl * grip)
    );
  });
}

// Domino uses Chess Battle Royal's synchronized contact principle: the tile
// stays down while the fingers close, the arm follows its real world position,
// and the grip opens only after the tile touches the cloth.
function updateDominoPhysicalGrip(rig, placement, t) {
  if (!rig?.bones?.rightHand || !placement?.mesh) return;
  const phase = (from, to) => {
    const value = THREE.MathUtils.clamp((t - from) / (to - from), 0, 1);
    return value * value * (3 - 2 * value);
  };
  const grip = phase(0.12, PLACE_ANIM_PICK_HOLD) * (1 - phase(PLACE_ANIM_LOWER_END, 0.98));
  const reach = phase(0, PLACE_ANIM_PICK_HOLD) * (1 - phase(0.96, 1));
  const targetPose = makeDominoPose(rig.seatedPose, {
    rightUpperArm: { x: -0.54, y: -0.12, z: -0.26 },
    rightForeArm: { x: -0.58, y: -0.12, z: -0.2 },
    rightHand: { x: -0.18, y: 0.12, z: -0.12 },
    spine: { x: 0.12 }
  });
  applyDominoRigPose(rig, targetPose, reach);
  applyDominoFingerGrip(rig.rightFingerChains.thumb, grip, true);
  applyDominoFingerGrip(rig.rightFingerChains.index, grip);
  applyDominoFingerGrip(rig.rightFingerChains.middle, grip);

  placement.mesh.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(placement.mesh);
  const contact = bounds.getCenter(new THREE.Vector3());
  contact.y = bounds.max.y;
  const hand = rig.bones.rightHand;
  const fingertip = () => {
    const tips = [rig.rightFingerChains.thumb.at(-1), rig.rightFingerChains.index.at(-1), rig.rightFingerChains.middle.at(-1)].filter(Boolean);
    if (!tips.length) return hand.getWorldPosition(new THREE.Vector3());
    return tips.reduce((sum, bone) => sum.add(bone.getWorldPosition(new THREE.Vector3())), new THREE.Vector3()).multiplyScalar(1 / tips.length);
  };
  for (let iteration = 0; iteration < 18; iteration += 1) {
    for (const joint of [rig.bones.rightForeArm, rig.bones.rightUpperArm]) {
      if (!joint) continue;
      joint.updateWorldMatrix(true, false);
      const origin = joint.getWorldPosition(new THREE.Vector3());
      const from = fingertip().sub(origin).normalize();
      const to = contact.clone().sub(origin).normalize();
      if (!Number.isFinite(from.x) || !Number.isFinite(to.x)) continue;
      const worldDelta = new THREE.Quaternion().setFromUnitVectors(from, to);
      worldDelta.slerp(new THREE.Quaternion(), 0.45);
      const parentWorld = joint.parent?.getWorldQuaternion(new THREE.Quaternion()) || new THREE.Quaternion();
      const localDelta = parentWorld.clone().invert().multiply(worldDelta).multiply(parentWorld);
      joint.quaternion.premultiply(localDelta).normalize();
      joint.updateWorldMatrix(false, true);
    }
  }
}

function addDominoBoneOffset(bone, x = 0, y = 0, z = 0) {
  if (!bone) return;
  bone.rotation.x += x;
  bone.rotation.y += y;
  bone.rotation.z += z;
}

function captureDominoPose(bones) {
  return Object.fromEntries(
    Object.entries(bones || {}).map(([key, bone]) => [key, bone ? bone.rotation.clone() : null])
  );
}

function makeDominoPose(base, offsets = {}) {
  const pose = { ...base };
  Object.entries(offsets).forEach(([key, delta]) => {
    const currentPose = base?.[key];
    if (!currentPose) return;
    pose[key] = new THREE.Euler(
      currentPose.x + (delta.x || 0),
      currentPose.y + (delta.y || 0),
      currentPose.z + (delta.z || 0)
    );
  });
  return pose;
}

function applyDominoRigPose(rig, pose, alpha = 1) {
  Object.entries(rig?.bones || {}).forEach(([key, bone]) => {
    const target = pose?.[key];
    const home = rig?.seatedPose?.[key] || rig?.defaultPose?.[key];
    if (!bone || !target || !home) return;
    bone.rotation.x = THREE.MathUtils.lerp(home.x, target.x, alpha);
    bone.rotation.y = THREE.MathUtils.lerp(home.y, target.y, alpha);
    bone.rotation.z = THREE.MathUtils.lerp(home.z, target.z, alpha);
  });
}

function applyDominoRigPoseBetween(rig, fromPose, targetPose, alpha = 1) {
  Object.entries(rig?.bones || {}).forEach(([key, bone]) => {
    const from = fromPose?.[key] || rig?.seatedPose?.[key] || rig?.defaultPose?.[key];
    const target = targetPose?.[key] || rig?.seatedPose?.[key] || from;
    if (!bone || !from || !target) return;
    bone.rotation.x = THREE.MathUtils.lerp(from.x, target.x, alpha);
    bone.rotation.y = THREE.MathUtils.lerp(from.y, target.y, alpha);
    bone.rotation.z = THREE.MathUtils.lerp(from.z, target.z, alpha);
  });
}

function normalizeDominoCharacterRoot(root) {
  const bounds = new THREE.Box3().setFromObject(root);
  if (!bounds.isEmpty()) root.position.y -= bounds.min.y;
}

const DOMINO_HELD_RACK_HAND_LIFT = 0.82 * MODEL_SCALE;
// Keep the non-bottom players' held domino fans lifted and pushed farther
// outward so their hands read clearly around the top and side seats.
const DOMINO_HELD_RACK_OUTWARD_OFFSET = 1.1 * MODEL_SCALE;
const DOMINO_HELD_RACK_BOTTOM_HAND_LIFT = 0.78 * MODEL_SCALE;
const DOMINO_HELD_RACK_BOTTOM_OUTWARD_OFFSET = 1.04 * MODEL_SCALE;

function createHeldDominoRack(seatIndex, handTiles = []) {
  const rack = new THREE.Group();
  const isBottom = seatIndex === human;
  const horizontalTileSpacing = isBottom ? 0.084 : 0.12;
  const visibleTiles = Array.isArray(handTiles) ? handTiles.slice(0, 5) : [];
  const desiredSignature = visibleTiles.map((tile) => `${tile.a}:${tile.b}`).join('|');
  const tiles = visibleTiles.length ? visibleTiles : [{ a: 6, b: 6 }, { a: 5, b: 4 }];
  tiles.forEach((tile, index) => {
    const mini = makeDomino(tile.a ?? 0, tile.b ?? 0, { flat: false, faceUp: true });
    const centered = index - (tiles.length - 1) / 2;
    mini.scale.setScalar(0.3);
    mini.position.set(centered * horizontalTileSpacing * MODEL_SCALE, (1.42 + Math.abs(centered) * 0.014) * MODEL_SCALE, 0.5 * MODEL_SCALE + index * 0.006);
    mini.rotation.set(THREE.MathUtils.degToRad(-74), THREE.MathUtils.degToRad(centered * -7), THREE.MathUtils.degToRad(centered * 10));
    rack.add(mini);
  });
  const handLift = isBottom ? DOMINO_HELD_RACK_BOTTOM_HAND_LIFT : DOMINO_HELD_RACK_HAND_LIFT;
  const outwardOffset = isBottom ? DOMINO_HELD_RACK_BOTTOM_OUTWARD_OFFSET : DOMINO_HELD_RACK_OUTWARD_OFFSET;
  rack.position.set(
    0,
    (isBottom ? 1.62 * MODEL_SCALE : 2.58 * MODEL_SCALE) + handLift,
    (isBottom ? -0.2 * MODEL_SCALE : -1.66 * MODEL_SCALE) - outwardOffset
  );
  rack.rotation.set(THREE.MathUtils.degToRad(-18), 0, 0);
  rack.scale.setScalar(isBottom ? 1.12 : 1.02);
  rack.userData.signature = desiredSignature;
  rack.userData.dispose = () => {};
  return rack;
}

function createDominoCharacterRig(instance, seatRoot, seatIndex, player) {
  const bones = {
    hips: findDominoBone(instance, ['hips', 'pelvis']),
    spine: findDominoBone(instance, ['spine', 'chest', 'torso']),
    head: findDominoBone(instance, ['head', 'neck']),
    rightUpperArm: findDominoBone(instance, ['rightarm', 'arm.r', 'r_upperarm', 'rightshoulder']),
    rightForeArm: findDominoBone(instance, ['rightforearm', 'r_forearm', 'rightlowerarm', 'forearmr', 'elbowr']),
    rightHand: findDominoBone(instance, ['righthand', 'hand.r', 'r_hand']),
    rightThumb: findDominoBone(instance, ['rightthumb', 'thumb.r', 'r_thumb', 'right_hand_thumb']),
    rightIndex: findDominoBone(instance, ['rightindex', 'index.r', 'r_index', 'right_hand_index']),
    rightMiddle: findDominoBone(instance, ['rightmiddle', 'middle.r', 'r_middle', 'right_hand_middle']),
    leftUpperArm: findDominoBone(instance, ['leftarm', 'arm.l', 'l_upperarm', 'leftshoulder']),
    leftForeArm: findDominoBone(instance, ['leftforearm', 'l_forearm', 'leftlowerarm', 'forearml', 'elbowl']),
    leftHand: findDominoBone(instance, ['lefthand', 'hand.l', 'l_hand']),
    leftThigh: findDominoBone(instance, ['leftupleg', 'leftthigh', 'l_thigh']),
    leftCalf: findDominoBone(instance, ['leftleg', 'leftcalf', 'l_calf']),
    rightThigh: findDominoBone(instance, ['rightupleg', 'rightthigh', 'r_thigh']),
    rightCalf: findDominoBone(instance, ['rightleg', 'rightcalf', 'r_calf'])
  };
  const rightFingerChains = {
    thumb: findDominoFingerChain(instance, ['righthandthumb1', 'rightthumb1', 'thumb1.r', 'r_thumb_01', 'right_hand_thumb_1']),
    index: findDominoFingerChain(instance, ['righthandindex1', 'rightindex1', 'index1.r', 'r_index_01', 'right_hand_index_1']),
    middle: findDominoFingerChain(instance, ['righthandmiddle1', 'rightmiddle1', 'middle1.r', 'r_middle_01', 'right_hand_middle_1'])
  };
  Object.values(rightFingerChains).flat().forEach((bone) => {
    bone.userData.dominoGripHome = bone.quaternion.clone();
  });
  const rig = { seatIndex, seatRoot, instance, bones, rightFingerChains, defaultPose: captureDominoPose(bones), heldRack: null, seatedPose: null };
  addDominoBoneOffset(bones.hips, THREE.MathUtils.degToRad(-9), 0, 0);
  addDominoBoneOffset(bones.spine, THREE.MathUtils.degToRad(-3), 0, 0);
  addDominoBoneOffset(bones.head, THREE.MathUtils.degToRad(5), 0, 0);
  addDominoBoneOffset(bones.leftUpperArm, THREE.MathUtils.degToRad(-65), THREE.MathUtils.degToRad(-5), THREE.MathUtils.degToRad(-2));
  addDominoBoneOffset(bones.leftForeArm, THREE.MathUtils.degToRad(39), THREE.MathUtils.degToRad(-2), THREE.MathUtils.degToRad(-1));
  addDominoBoneOffset(bones.leftHand, THREE.MathUtils.degToRad(11), THREE.MathUtils.degToRad(-3), THREE.MathUtils.degToRad(-1));
  addDominoBoneOffset(bones.rightUpperArm, THREE.MathUtils.degToRad(-72), THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(5));
  addDominoBoneOffset(bones.rightForeArm, THREE.MathUtils.degToRad(41), THREE.MathUtils.degToRad(5), THREE.MathUtils.degToRad(3));
  addDominoBoneOffset(bones.rightHand, THREE.MathUtils.degToRad(12), THREE.MathUtils.degToRad(5), THREE.MathUtils.degToRad(3));
  addDominoBoneOffset(bones.leftThigh, THREE.MathUtils.degToRad(-90.5), THREE.MathUtils.degToRad(9.2), THREE.MathUtils.degToRad(2.9));
  addDominoBoneOffset(bones.rightThigh, THREE.MathUtils.degToRad(-90.5), THREE.MathUtils.degToRad(1.7), THREE.MathUtils.degToRad(-1.1));
  addDominoBoneOffset(bones.leftCalf, THREE.MathUtils.degToRad(-95.1), THREE.MathUtils.degToRad(1.1), THREE.MathUtils.degToRad(0.6));
  addDominoBoneOffset(bones.rightCalf, THREE.MathUtils.degToRad(-95.1), THREE.MathUtils.degToRad(-1.1), THREE.MathUtils.degToRad(-0.6));
  if (seatIndex === human) {
    addDominoBoneOffset(bones.leftUpperArm, THREE.MathUtils.degToRad(8), THREE.MathUtils.degToRad(-1), THREE.MathUtils.degToRad(0));
    addDominoBoneOffset(bones.leftForeArm, THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(-1), THREE.MathUtils.degToRad(0));
    addDominoBoneOffset(bones.rightUpperArm, THREE.MathUtils.degToRad(8), THREE.MathUtils.degToRad(1), THREE.MathUtils.degToRad(0));
    addDominoBoneOffset(bones.rightForeArm, THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(1), THREE.MathUtils.degToRad(0));
    addDominoBoneOffset(bones.head, THREE.MathUtils.degToRad(-7), 0, 0);
  }
  if (getDominoCharacterThemeForSeat(seatIndex)?.id === DOMINO_PLAYER_CHARACTER?.id) {
    window.__DOMINO_ROYAL_POSE_TURI__?.(instance);
  }
  rig.seatedPose = captureDominoPose(bones);
  instance.position.y -= 0.24 * MODEL_SCALE;
  refreshDominoRigRack(rig, player?.hand || []);
  return rig;
}

function refreshDominoRigRack(rig, handTiles = []) {
  if (!rig) return;
  if (!ENABLE_DOMINO_CHARACTER_HELD_RACKS) {
    rig.heldRack?.userData?.dispose?.();
    rig.heldRack?.parent?.remove(rig.heldRack);
    rig.heldRack = null;
    return;
  }
  const signature = (Array.isArray(handTiles) ? handTiles.slice(0, 5) : []).map((tile) => `${tile.a}:${tile.b}`).join('|');
  if (rig.heldRack?.userData?.signature === signature) return;
  const parent = rig.heldRack?.parent || rig.instance;
  rig.heldRack?.userData?.dispose?.();
  rig.heldRack?.parent?.remove(rig.heldRack);
  rig.heldRack = createHeldDominoRack(rig.seatIndex, handTiles);
  parent.add(rig.heldRack);
}

function refreshAllDominoCharacterRacks() {
  dominoCharacterRigs.forEach((rig, seatIndex) => {
    refreshDominoRigRack(rig, players[seatIndex]?.hand || []);
  });
}

function getDominoChairLocalFootprint(chairWrapper) {
  const chairModel = chairWrapper?.userData?.dominoCharacterChair;
  if (!chairWrapper || !chairModel) {
    return {
      center: new THREE.Vector3(
        0,
        0,
        TARGET_CHAIR_CENTER_Z * CHAIR_VISUAL_SCALE
      ),
      size: new THREE.Vector3(
        TARGET_CHAIR_SIZE.x * CHAIR_VISUAL_SCALE,
        TARGET_CHAIR_SIZE.y * CHAIR_VISUAL_SCALE,
        TARGET_CHAIR_SIZE.z * CHAIR_VISUAL_SCALE
      )
    };
  }
  chairWrapper.updateWorldMatrix(true, true);
  const worldBounds = new THREE.Box3().setFromObject(chairModel);
  if (worldBounds.isEmpty()) {
    return {
      center: new THREE.Vector3(
        0,
        0,
        TARGET_CHAIR_CENTER_Z * CHAIR_VISUAL_SCALE
      ),
      size: new THREE.Vector3(
        TARGET_CHAIR_SIZE.x * CHAIR_VISUAL_SCALE,
        TARGET_CHAIR_SIZE.y * CHAIR_VISUAL_SCALE,
        TARGET_CHAIR_SIZE.z * CHAIR_VISUAL_SCALE
      )
    };
  }
  const min = chairWrapper.worldToLocal(worldBounds.min.clone());
  const max = chairWrapper.worldToLocal(worldBounds.max.clone());
  const localBounds = new THREE.Box3().setFromPoints([min, max]);
  return {
    center: localBounds.getCenter(new THREE.Vector3()),
    size: localBounds.getSize(new THREE.Vector3())
  };
}

function getDominoChairLocalOutwardDirection(chairWrapper) {
  if (!chairWrapper) return new THREE.Vector3(0, 0, -1);
  chairWrapper.updateWorldMatrix(true, false);
  const originWorld = chairWrapper.getWorldPosition(new THREE.Vector3());
  const tableWorld = tableG?.getWorldPosition
    ? tableG.getWorldPosition(new THREE.Vector3())
    : new THREE.Vector3(0, originWorld.y, 0);
  const outwardWorld = originWorld.clone().sub(tableWorld);
  outwardWorld.y = 0;
  if (outwardWorld.lengthSq() === 0) {
    outwardWorld.set(0, 0, 1);
  } else {
    outwardWorld.normalize();
  }
  const localOrigin = chairWrapper.worldToLocal(originWorld.clone());
  const localOutward = chairWrapper.worldToLocal(
    originWorld.clone().add(outwardWorld)
  );
  localOutward.sub(localOrigin);
  localOutward.y = 0;
  if (localOutward.lengthSq() === 0) {
    localOutward.set(0, 0, -1);
  } else {
    localOutward.normalize();
  }
  return localOutward;
}

function resolveDominoCharacterSeatPosition(
  chairWrapper,
  theme,
  scaleDelta,
  isHumanSeat
) {
  const visibleSeatLift = Number.isFinite(
    chairWrapper?.userData?.dominoCharacterSeatLift
  )
    ? chairWrapper.userData.dominoCharacterSeatLift
    : 0;
  const footprint = getDominoChairLocalFootprint(chairWrapper);
  const outward = getDominoChairLocalOutwardDirection(chairWrapper);
  const seatDepth = Math.max(
    0.01,
    footprint.size.z || CHAIR_DIMENSIONS.seatDepth * CHAIR_VISUAL_SCALE
  );
  const outwardBias =
    DOMINO_CHARACTER_CHAIR_SEAT_OUTWARD_BIAS +
    (isHumanSeat
      ? DOMINO_HUMAN_CHARACTER_CHAIR_SEAT_OUTWARD_BIAS
      : -DOMINO_CHARACTER_INWARD_DOMINO_REACH_BIAS);
  const position = footprint.center
    .clone()
    .addScaledVector(outward, seatDepth * outwardBias);
  position.y =
    visibleSeatLift +
    (theme.seatOffsetY ?? -0.4) -
    0.22 -
    scaleDelta * 0.08 -
    DOMINO_CHARACTER_EXTRA_LOWER_OFFSET +
    (isHumanSeat ? DOMINO_HUMAN_CHARACTER_EXTRA_LOWER_OFFSET : 0);
  return position;
}

function attachDominoCharacterToChair(template, chair, seatIndex, player) {
  const theme = getDominoCharacterThemeForSeat(seatIndex);
  const instance = cloneSkeleton(template);
  instance.traverse((obj) => {
    if (!obj?.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      [mat.map, mat.emissiveMap].filter(Boolean).forEach(applySRGBColorSpace);
      mat.needsUpdate = true;
    });
  });
  if (theme.preserveMaterials) {
    instance.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const originals = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const copies = originals.map((material) => material?.clone?.() || material);
      mesh.material = Array.isArray(mesh.material) ? copies : copies[0];
    });
    instance.updateMatrixWorld(true);
    const height = new THREE.Box3().setFromObject(instance).getSize(new THREE.Vector3()).y;
    if (height > 0) instance.scale.multiplyScalar(1.74 / height);
  } else {
    enhanceDominoCharacterMaterials(instance, theme, seatIndex);
  }
  normalizeDominoCharacterRoot(instance);
  const seatRoot = new THREE.Group();
  const isHumanSeat = seatIndex === human;
  const characterScale = DOMINO_CHARACTER_PROPORTION_SCALE +
    (isHumanSeat ? DOMINO_HUMAN_CHARACTER_SCALE_BOOST : 0);
  const seatScale = (theme.scale || 1) * characterScale;
  const scaleDelta = Math.max(0, characterScale - 1);
  seatRoot.scale.setScalar(seatScale);
  seatRoot.position.copy(
    resolveDominoCharacterSeatPosition(chair, theme, scaleDelta, isHumanSeat)
  );
  seatRoot.add(instance);
  const rig = createDominoCharacterRig(instance, seatRoot, seatIndex, player);
  seatRoot.userData.dispose = () => rig.heldRack?.userData?.dispose?.();
  chair.add(seatRoot);
  dominoCharacterInstances.push(seatRoot);
  dominoCharacterRigs.set(seatIndex, rig);
}

async function loadDominoSeatCharacterTemplate(seatIndex) {
  const primaryTheme = getDominoCharacterThemeForSeat(seatIndex);
  const fallbackTheme = DOMINO_CHARACTER_THEMES[0];
  try {
    return await loadDominoCharacterTemplate(primaryTheme);
  } catch (primaryError) {
    if (primaryTheme?.id === DOMINO_PLAYER_CHARACTER?.id) {
      console.warn('Turi could not load for the local Domino player', primaryError);
      return null;
    }
    console.warn('Domino seat character load failed, trying default avatar', primaryTheme?.id, primaryError);
    if (fallbackTheme && fallbackTheme !== primaryTheme) {
      try {
        return await loadDominoCharacterTemplate(fallbackTheme);
      } catch (fallbackError) {
        console.warn('Domino default character load failed, using procedural seated fallback', fallbackError);
      }
    }
  }
  return buildDominoFallbackCharacterTemplate();
}

async function rebuildDominoCharactersForChairs() {
  // Socket snapshots change hands frequently. Reuse the same skinned actors
  // unless the chair layout or the number of occupied seats really changed.
  if (createTablePlayers) {
    if (!chairs.length || (seatedPlayers && occupiedChairs === N)) return;
    seatedPlayers?.dispose();
    occupiedChairs = N;
    seatedPlayers = createTablePlayers({
      parent: tableG, chairs: Array.from({length: N}, (_, i) => chairs[visualSeat(i)]),
      human, tableHeight: TABLE_HEIGHT, kind: 'domino',
      actorStature: {local: 2.6, opponent: 2.76},
      seatedAnkleAdvance: {local: 0.125, opponent: 0.165},
      onPassKnock: SFX.passKnock,
      getPassSurfaces: () => proceduralTableG.visible ? [tableParts.rim, tableParts.top, tableParts.felt].filter(Boolean) : [tableThemeG],
      load: async url => (await new GLTFLoader().loadAsync(url)).scene
    });
    return;
  }
  const token = ++dominoCharacterBuildToken;
  clearDominoCharacters();
  if (!ENABLE_DOMINO_SEATED_HUMANS || !chairs.length) return;
  const templates = await Promise.all(
    chairs.map((_, seatIndex) => loadDominoSeatCharacterTemplate(seatIndex))
  );
  if (token !== dominoCharacterBuildToken) return;
  chairs.forEach((chair, seatIndex) => {
    const template = templates[seatIndex];
    if (!template) return;
    attachDominoCharacterToChair(template, chair, seatIndex, players[seatIndex] || null);
  });
}

function runDominoCharacterAction(seatIndex, type = 'PLAY') {
  if (seatedPlayers) {
    seatedPlayers.gesture(seatIndex, type, performance.now());
    return;
  }
  const rig = dominoCharacterRigs.get(seatIndex);
  if (!rig?.seatedPose) return;
  const now = performance.now();
  const base = rig.seatedPose;
  const existingAnimations = dominoCharacterActions.filter((anim) => anim?.rig === rig);
  existingAnimations.forEach((anim) => anim.complete?.());
  for (let i = dominoCharacterActions.length - 1; i >= 0; i--) {
    if (dominoCharacterActions[i]?.rig === rig) dominoCharacterActions.splice(i, 1);
  }

  if (type === 'PASS') {
    // Match Murlan Royale's exact right arm / hand pass gesture and timing.
    const loosePassFingers = {
      rightIndex: { x: THREE.MathUtils.degToRad(18), y: THREE.MathUtils.degToRad(-2), z: THREE.MathUtils.degToRad(-1) },
      rightThumb: { x: THREE.MathUtils.degToRad(-8), y: THREE.MathUtils.degToRad(3), z: THREE.MathUtils.degToRad(7) },
      rightMiddle: { x: THREE.MathUtils.degToRad(16), y: THREE.MathUtils.degToRad(-1), z: THREE.MathUtils.degToRad(-1) }
    };
    const passHandDownGesture = makeDominoPose(base, {
      rightUpperArm: { x: THREE.MathUtils.degToRad(-24), y: THREE.MathUtils.degToRad(-6), z: THREE.MathUtils.degToRad(-7) },
      rightForeArm: { x: THREE.MathUtils.degToRad(-38), y: THREE.MathUtils.degToRad(-2), z: THREE.MathUtils.degToRad(-1) },
      rightHand: { x: THREE.MathUtils.degToRad(-18), y: THREE.MathUtils.degToRad(-4), z: THREE.MathUtils.degToRad(-3) },
      ...loosePassFingers
    });
    const passTinyLiftGesture = makeDominoPose(base, {
      rightUpperArm: { x: THREE.MathUtils.degToRad(-17), y: THREE.MathUtils.degToRad(-6), z: THREE.MathUtils.degToRad(-7) },
      rightForeArm: { x: THREE.MathUtils.degToRad(-30), y: THREE.MathUtils.degToRad(-2), z: THREE.MathUtils.degToRad(-1) },
      rightHand: { x: THREE.MathUtils.degToRad(-12), y: THREE.MathUtils.degToRad(-4), z: THREE.MathUtils.degToRad(-3) },
      ...loosePassFingers
    });

    dominoCharacterActions.push(
      { rig, start: now, duration: 240, update: (t) => applyDominoRigPose(rig, passHandDownGesture, t) },
      { rig, start: now + 240, duration: 140, update: (t) => applyDominoRigPoseBetween(rig, passHandDownGesture, passTinyLiftGesture, t) },
      { rig, start: now + 380, duration: 140, update: (t) => applyDominoRigPoseBetween(rig, passTinyLiftGesture, passHandDownGesture, t) },
      { rig, start: now + 520, duration: 260, update: (t) => applyDominoRigPoseBetween(rig, passHandDownGesture, base, t) }
    );
    return;
  }

  if (type === 'PLAY' || type === 'DRAW') {
    if (type === 'PLAY') {
      const placement = [...placementAnimations].reverse().find((anim) => anim.sourceSeat === seatIndex);
      if (placement) {
        dominoCharacterActions.push({
          rig,
          start: placement.startTime,
          duration: placement.duration || PLACE_ANIM_DURATION,
          update: (t) => updateDominoPhysicalGrip(rig, placement, t),
          complete: () => applyDominoRigPose(rig, base, 1)
        });
        return;
      }
    }
    // Match Murlan Royale's exact single-card/place gesture for domino table placements.
    const releaseFingers = {
      rightIndex: { x: THREE.MathUtils.degToRad(-5), y: THREE.MathUtils.degToRad(2) },
      rightThumb: { x: THREE.MathUtils.degToRad(8), z: THREE.MathUtils.degToRad(-6) },
      rightMiddle: { x: THREE.MathUtils.degToRad(-4), y: THREE.MathUtils.degToRad(1) }
    };
    const singlePlaceGesture = makeDominoPose(base, {
      rightUpperArm: { x: THREE.MathUtils.degToRad(-20), y: THREE.MathUtils.degToRad(-18), z: THREE.MathUtils.degToRad(-14) },
      rightForeArm: { x: THREE.MathUtils.degToRad(-24), y: THREE.MathUtils.degToRad(-1) },
      rightHand: { x: THREE.MathUtils.degToRad(-14), y: THREE.MathUtils.degToRad(-5), z: THREE.MathUtils.degToRad(-1) },
      ...releaseFingers
    });

    dominoCharacterActions.push(
      { rig, start: now, duration: 560, update: (t) => applyDominoRigPose(rig, singlePlaceGesture, t) },
      { rig, start: now + 560, duration: 300, update: (t) => applyDominoRigPoseBetween(rig, singlePlaceGesture, base, t) }
    );
  }
}

function stepDominoCharacterActions(now = performance.now()) {
  for (let i = dominoCharacterActions.length - 1; i >= 0; i--) {
    const action = dominoCharacterActions[i];
    const elapsed = now - action.start;
    if (elapsed < 0) continue;
    const t = Math.min(1, elapsed / Math.max(1, action.duration || 1));
    action.update?.(easeInOutCubic(t));
    if (t >= 1) dominoCharacterActions.splice(i, 1);
  }
}

/* ---------- Seating (Texas Hold'em Style Chairs) ---------- */
const CHAIR_TEXTURE_PROPS = Object.freeze([
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'alphaMap',
  'emissiveMap',
  'bumpMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
  'specularMap',
  'sheenColorMap',
  'sheenRoughnessMap'
]);
function disposeChairResources(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    if (child.geometry?.dispose) {
      child.geometry.dispose();
    }
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    materials.forEach((material) => {
      if (!material) return;
      CHAIR_TEXTURE_PROPS.forEach((prop) => {
        const texture = material[prop];
        // GLTF material clones share underlying texture instances.
        // Disposing them here can blank textures on active chairs and cached templates.
        // Only dispose textures explicitly marked as disposable by this game.
        if (texture?.isTexture && texture.userData?.dominoCanDispose === true) {
          texture.dispose();
        }
      });
      if (material.dispose) {
        material.dispose();
      }
    });
  });
}

function placeChairsWithOption(option, chairData, token) {
  if (token !== chairBuildToken || !chairData || isGameShuttingDown) return;
  // Changing chair materials or the graphics preset keeps each independent
  // actor frame in place, including a play that is already in progress.
  disposeSeatLabel({ persistPreference: false });
  disposeSeatAvatars();
  disposeSeatNameTags();
  disposeSeatBadges();
  while (chairs.length) {
    const chair = chairs.pop();
    chair.parent?.remove(chair);
    disposeChairResources(chair);
  }

  const seatBottomOffset = -chairTemplateBounds.min.y;
  const labelHeight = seatBottomOffset + chairTemplateBounds.max.y + 0.12;
  const labelDepth = -chairTemplateBounds.getSize(new THREE.Vector3()).z * 0.35;

  const seatAvatarSources = buildSeatAvatarSources(N);

  CHAIR_SEAT_ANGLES.forEach((angle, index) => {
    const radius = createTablePlayers
      ? TABLE_OUTER_RADIUS * (index % 2 ? TABLE_LEFT_RIGHT_SHRINK_FACTOR : 1) + .365 * TABLE_HEIGHT / .76
      : CHAIR_SEAT_RADII[index] ?? CHAIR_RADIUS;
    const basis = seatBasisForAngle(angle, radius);
    const wrapper = new THREE.Group();
    wrapper.position.set(basis.position.x, 0, basis.position.z);
    wrapper.lookAt(new THREE.Vector3(0, wrapper.position.y, 0));

    const chair = cloneChairWithTheme(chairData, option);
    // Original floor and cushion coordinates already match the humanoid rig.
    if (!chair.userData.arenaChair) {
      if (fitSeatModel) fitSeatModel(chair, TABLE_HEIGHT);
      else {
        chair.scale.multiplyScalar(CHAIR_VISUAL_SCALE);
        chair.position.y = -seatBottomOffset - CHAIR_VERTICAL_DROP;
      }
    }
    wrapper.add(chair);
    wrapper.userData.dominoCharacterChair = chair;
    wrapper.userData.dominoCharacterSeatLift = TABLE_HEIGHT - 0.06 * MODEL_SCALE;

    wrapper.updateWorldMatrix(true, true);
    tableG.add(wrapper);
    chairs.push(wrapper);

    if (
      seatLabelShouldDisplay &&
      shouldShowSeatLabel &&
      index === HUMAN_SEAT_INDEX
    ) {
      seatLabelMesh = createSeatLabelMesh();
      seatLabelMesh.position.set(0, labelHeight, labelDepth);
      seatLabelMesh.rotation.x = -Math.PI / 16;
      wrapper.add(seatLabelMesh);
    }
  });

  refreshSeatBadges(seatAvatarSources, buildSeatNames(N));
  syncArenaGroundToFurniture();
  rebuildDominoCharactersForChairs();
  if (seatedPlayers && players.length) renderHands();
}

async function buildChairs(
  option = CHAIR_THEME_OPTIONS[appearance.chairTheme] ?? DEFAULT_CHAIR_THEME
) {
  const token = ++chairBuildToken;
  try {
    const chairData = await ensureChairTemplateForTheme(option);
    placeChairsWithOption(option, chairData, token);
  } catch (error) {
    console.warn('Failed to load GLTF chair theme for Domino', error);
  }
}

/* ---------- Tile Helpers (ensure defined before use) ---------- */
function isValidTile(t) {
  if (!t || typeof t.a !== 'number' || typeof t.b !== 'number') return false;
  if (t.a < 0 || t.b < 0 || t.a > 6 || t.b > 6) return false;
  return true;
}
function canonTile(t) {
  if (!isValidTile(t)) return null;
  let { a, b } = t;
  if (a > b) {
    const k = a;
    a = b;
    b = k;
  }
  return { a, b };
}

/* ---------- Domino EXACT for your request ---------- */
function pipPositions() {
  return [
    [-0.3, 0.6],
    [0, 0.6],
    [0.3, 0.6],
    [-0.3, 0.3],
    [0, 0.3],
    [0.3, 0.3],
    [-0.3, 0.0],
    [0, 0.0],
    [0.3, 0.0]
  ];
}
const INDEX_SETS = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

function addAccentPerimeter(domino) {
  const inset = 0.04;
  const w = 1 - inset * 2;
  const h = 2 - inset * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.lineTo(-w / 2, -h / 2);
  const hole = new THREE.Path();
  const t = 0.015;
  hole.moveTo(-w / 2 + t, -h / 2 + t);
  hole.lineTo(w / 2 - t, -h / 2 + t);
  hole.lineTo(w / 2 - t, h / 2 - t);
  hole.lineTo(-w / 2 + t, h / 2 - t);
  hole.lineTo(-w / 2 + t, -h / 2 + t);
  shape.holes.push(hole);
  const frameDepth = Math.max(0.004, dominoStyleProfile.midlineDepth ?? 0.01);
  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: frameDepth,
    bevelEnabled: false
  });
  const frame = new THREE.Mesh(extrude, accentMat.clone());
  frame.material.emissiveIntensity =
    dominoStyleProfile.ringEmissiveIntensity ??
    frame.material.emissiveIntensity;
  frame.position.z = 0.11;
  frame.renderOrder = 5; // sit on top
  domino.add(frame);
}

function addPips(dominoFace, count, yOffset) {
  const positions = pipPositions();
  const idxs = INDEX_SETS[Math.max(0, Math.min(6, count))];
  const pipRadius = dominoStyleProfile.pipRadius ?? 0.085;
  const pipGeo = getDominoPipGeometry(pipRadius);
  idxs.forEach((i) => {
    const [px, py] = positions[i];
    const sphere = new THREE.Mesh(pipGeo, pipMat);
    sphere.position.set(px, py + yOffset, 0.11);
    dominoFace.add(sphere);

    // Luxury accent ring around each pip
    const innerR = dominoStyleProfile.ringInner ?? 0.107;
    const outerR = dominoStyleProfile.ringOuter ?? 0.12;
    const ringGeo = getDominoPipRingGeometry(innerR, outerR);
    const ring = new THREE.Mesh(ringGeo, accentMat.clone());
    ring.material.emissiveIntensity =
      dominoStyleProfile.ringEmissiveIntensity ??
      ring.material.emissiveIntensity;
    ring.position.set(px, py + yOffset, 0.11);
    ring.renderOrder = 6; // above porcelain & pip
    dominoFace.add(ring);
  });
}

function makeDomino(
  a,
  b,
  { flat = true, faceUp = true, preserveOrder = false } = {}
) {
  const tile = { a, b };
  if (!isValidTile(tile)) {
    return new THREE.Group();
  }
  const oriented = preserveOrder ? tile : canonTile(tile);
  if (!oriented) {
    return new THREE.Group();
  }
  ({ a, b } = oriented);

  const group = new THREE.Group();

  // Body EXACTLY as in your code
  const bodyGeo = new RoundedBoxGeometry(1, 2, 0.22, DOMINO_BODY_SEGMENTS, 0.06);
  const bodyMaterial = porcelainMat.clone();
  bodyMaterial.envMapIntensity = porcelainMat.envMapIntensity;
  const body = new THREE.Mesh(bodyGeo, bodyMaterial);
  body.name = 'dominoBody';
  body.castShadow = true;
  body.receiveShadow = true;

  // Center line — accent
  const midW = 1 - 0.08; // sipas kodit
  const midH = 0.03;
  const midR = 0.06;
  const midShape = roundedRectAbs(midW, midH, Math.min(midR, midH / 2));
  const midDepth = Math.max(0.004, dominoStyleProfile.midlineDepth ?? 0.01);
  const midGeo = new THREE.ExtrudeGeometry(midShape, {
    depth: midDepth,
    bevelEnabled: false
  });
  const midLine = new THREE.Mesh(midGeo, accentMat.clone());
  midLine.material.emissiveIntensity =
    dominoStyleProfile.ringEmissiveIntensity ??
    midLine.material.emissiveIntensity;
  midLine.position.z = 0.11;
  midLine.renderOrder = 5;
  body.add(midLine);

  // Luxurious surrounding frame — accent
  addAccentPerimeter(body);

  // Dots per your code — top & bottom faces (in body coordinates)
  if (faceUp) {
    addPips(body, a, -0.8);
    addPips(body, b, 0.2);
  }

  group.add(body);

  // Invisible collider to make touch / pick detection more forgiving on mobile
  const colliderGeo = new THREE.BoxGeometry(1, 1, 1);
  const colliderMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const collider = new THREE.Mesh(colliderGeo, colliderMat);
  collider.name = 'touchCollider';
  collider.renderOrder = -1;
  collider.castShadow = false;
  collider.receiveShadow = false;
  group.add(collider);

  // Integration with the existing system: on the board they must be flat (face up)
  if (flat) {
    group.rotation.x = -Math.PI / 2;
  }

  // Keep the existing world scale (same as before the change)
  const sx = 0.1 / 1.0,
    sy = flat ? 0.016 / 0.22 : 0.2 / 2.0,
    sz = flat ? 0.2 / 2.0 : 0.016 / 0.22;
  const scaleVec = new THREE.Vector3(
    DOMINO_WORLD_SCALE * sx,
    DOMINO_WORLD_SCALE * sy,
    DOMINO_WORLD_SCALE * sz
  );
  group.scale.copy(scaleVec);

  // The body is 1 × 2 × 0.22 in local space. The parent already applies
  // the correct physical dimensions and orientation for each view.
  collider.scale.set(1.1, 2.1, 0.26);

  group.userData.val = [a, b];
  return group;
}

/* ---------- Game State ---------- */
const statusEl = document.getElementById('status');
const btnDraw = document.getElementById('draw');
const btnPass = document.getElementById('pass');
const rackChoice = document.getElementById('rackChoice');
const endButtons = [document.getElementById('playEndA'), document.getElementById('playEndB')];
function enableDominoControl(control, enabled) {
  if (!control) return;
  control.disabled = !enabled;
  control.setAttribute('aria-disabled', String(!enabled));
}
function setControlEnabled(enabled) {
  for (const control of [btnDraw, btnPass, rackChoice, ...endButtons]) {
    enableDominoControl(control, enabled);
  }
}
setControlEnabled(false);
const btnRules = document.getElementById('btnRules');
const viewToggle = document.getElementById('viewToggle');
const panelRules = document.getElementById('rules');
const closeRules = document.getElementById('closeRules');
const quickActions = document.getElementById('quickActions');
const giftModal = document.getElementById('giftModal');
const giftPlayersEl = document.getElementById('giftPlayers');
const giftTiersEl = document.getElementById('giftTiers');
const giftSend = document.getElementById('giftSend');
const giftClose = document.getElementById('giftClose');
const muteButton = document.getElementById('muteButton');
const muteIcon = document.getElementById('muteIcon');
const muteLabel = document.getElementById('muteLabel');
const winnerOverlay = document.getElementById('winnerOverlay');
const winnerOverlayAvatar = document.getElementById('winnerAvatar');
const winnerOverlayName = document.getElementById('winnerName');
const winnerOverlayReason = document.getElementById('winnerReason');
const winnerPlayAgainButton = document.getElementById('winnerPlayAgain');
const winnerReturnLobbyButton = document.getElementById('winnerReturnLobby');
const winnerCoinBurst = document.getElementById('winnerCoinBurst');
const leaderboardToggleButton = document.getElementById('leaderboardToggle');
const leaderboardCard = null;

function updateLeaderboardVisibility() {
  if (!leaderboardToggleButton) return;
  leaderboardToggleButton.style.display = 'none';
  leaderboardToggleButton.setAttribute('aria-hidden', 'true');
}
updateLeaderboardVisibility();


function updateLeaderboardCard() {
  return;
}

function hideWinnerOverlay() {
  if (!winnerOverlay) return;
  winnerOverlay.classList.remove('active');
  winnerOverlay.setAttribute('aria-hidden', 'true');
}

function showWinnerOverlay({ winner = null, reason = '' } = {}) {
  if (!winnerOverlay || !isVsAiMatch) return;
  const names = getSeatUsernames(N);
  const avatars = buildSeatAvatarSources(N);
  const safeWinner = Number.isInteger(winner) && winner >= 0 ? winner : human;
  if (winnerOverlayName) {
    winnerOverlayName.textContent =
      safeWinner === human ? 'You win!' : `${names[safeWinner] || `Player ${safeWinner + 1}`} wins!`;
  }
  if (winnerOverlayReason) {
    winnerOverlayReason.textContent = reason || 'Round finished.';
  }
  if (winnerOverlayAvatar) {
    const source = avatars[safeWinner] || DEFAULT_AVATAR_EMOJI;
    winnerOverlayAvatar.classList.remove('has-photo');
    winnerOverlayAvatar.style.backgroundImage = '';
    winnerOverlayAvatar.textContent = source;
    if (isAvatarUrl(source)) {
      winnerOverlayAvatar.classList.add('has-photo');
      winnerOverlayAvatar.style.backgroundImage = `url(${source})`;
      winnerOverlayAvatar.textContent = '';
    }
  }
  if (winnerCoinBurst) {
    winnerCoinBurst.innerHTML = '';
    for (let i = 0; i < 20; i += 1) {
      const coin = document.createElement('span');
      coin.className = 'winner-coin';
      coin.textContent = 'TPC';
      coin.style.setProperty('--angle', `${(360 / 20) * i}deg`);
      coin.style.setProperty('--distance', `${52 + (i % 4) * 14}px`);
      coin.style.setProperty('--delay', `${i * 30}ms`);
      winnerCoinBurst.appendChild(coin);
    }
  }
  winnerOverlay.classList.add('active');
  winnerOverlay.setAttribute('aria-hidden', 'false');
}

winnerPlayAgainButton?.addEventListener('click', () => {
  hideWinnerOverlay();
  startGame();
});

function navigateToDominoLobby() {
  shutdownDominoRoyal('return-to-lobby');
  const route = '/games/domino-royal/lobby?return=1';
  if (typeof window !== 'undefined' && window.location) {
    window.location.replace(route);
  }
}

winnerReturnLobbyButton?.addEventListener('click', () => {
  hideWinnerOverlay();
  navigateToDominoLobby();
});

let statusPrefix = '';
let ends = null; // {L:{v,x,z,dir:[dx,dz]}, R:{...}}
let current = 0;
let selectedTile = null;
let selectedHighlight = null;
let selectedHighlightHost = null;
let selectedHighlightMaterials = [];
let selectedHighlightExtras = [];
let flipDir = false; // alternate chain direction after each game
const usedTileKeys = new Set();
let gameFinished = false;
let winnerIndex = null;
let lastHandWinnerIndex = null;
let racePenaltyTotals = [];
let raceDisqualifiedPlayers = [];
let raceRoundNumber = 1;
let revealAllHands = false;
let winnerHighlight = null;
let winnerHighlightStart = 0;
let cpuMoveTimeout = null;
let pendingTurnAdvanceTimeout = null;
const activeHandMeshes = new Set();

function tileKey(tile) {
  const ct = canonTile(tile);
  return ct ? `${ct.a}|${ct.b}` : '';
}

function setStatus(t) {
  statusEl.textContent = statusPrefix ? `${statusPrefix} • ${t}` : t;
}

function revealStatus(message = '') {
  if (!statusEl) return;
  statusEl.style.display = 'block';
  statusEl.style.opacity = '1';
  if (message) {
    statusEl.textContent = message;
  }
}


let contextLost = false;
let contextLossReloadTimer = null;
const CONTEXT_LOSS_RELOAD_DELAY_MS = 1500;
const CONTEXT_LOSS_RESTORE_GRACE_MS = 8000;

function clearContextLossTimer() {
  if (!contextLossReloadTimer || typeof window === 'undefined') return;
  window.clearTimeout(contextLossReloadTimer);
  contextLossReloadTimer = null;
}

function scheduleContextLossRecovery(reason = '') {
  if (contextLossReloadTimer || typeof window === 'undefined') return;
  const autoReloadEnabled = !IS_TELEGRAM_RUNTIME;
  const message = autoReloadEnabled
    ? reason
      ? `Graphics reset (${reason}). Reloading...`
      : 'Graphics reset. Reloading...'
    : reason
      ? `Graphics reset (${reason}). Reconnecting renderer…`
      : 'Graphics reset. Reconnecting renderer…';
  setStatus(message);
  contextLossReloadTimer = window.setTimeout(
    () => {
      if (!contextLost) {
        clearContextLossTimer();
        return;
      }
      if (autoReloadEnabled) {
        window.location.reload();
        return;
      }
      setStatus(
        'Graphics paused to protect Telegram stability. Reopen the game if visuals do not recover.'
      );
      clearContextLossTimer();
    },
    autoReloadEnabled
      ? CONTEXT_LOSS_RELOAD_DELAY_MS
      : CONTEXT_LOSS_RESTORE_GRACE_MS
  );
}

function handleWebglContextLoss(event) {
  event?.preventDefault?.();
  contextLost = true;
  setControlEnabled(false);
  scheduleContextLossRecovery('WebGL context lost');
}

function handleWebglContextRestored() {
  contextLost = false;
  clearContextLossTimer();
  applyFrameRateSelection(frameRateId, {
    refreshUi: true,
    source: 'context-recovery'
  });
  setStatus('Graphics restored.');
  refreshTurnControls();
}

renderer.domElement.addEventListener(
  'webglcontextlost',
  handleWebglContextLoss,
  { passive: false }
);
renderer.domElement.addEventListener(
  'webglcontextrestored',
  handleWebglContextRestored
);

function genSet() {
  const set = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      set.push({ a, b });
    }
  }
  return set;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const requestedPlayers = Number.parseInt(
  urlParams.get('players') || urlParams.get('playerCount') || '',
  10
);
const selectedGameType = (urlParams.get('game') || 'single').toLowerCase();
const raceTargetPoints = Number.parseInt(urlParams.get('points') || '', 10);
const isPointsRace =
  selectedGameType === 'points' &&
  Number.isFinite(raceTargetPoints) &&
  raceTargetPoints > 0;
if (requestedPlayers >= 2 && requestedPlayers <= 4) {
  N = requestedPlayers;
}
if (DOMINO_ONLINE_MODE && Array.isArray(DOMINO_ONLINE_MATCH?.players)) {
  const onlineSeatIndex = DOMINO_ONLINE_MATCH.players.findIndex(
    (player) => String(player?.id || '') === String(DOMINO_ONLINE_ACCOUNT_ID || DOMINO_ONLINE_MATCH?.accountId || '')
  );
  if (onlineSeatIndex >= 0) {
    human = onlineSeatIndex;
  }
  if (DOMINO_ONLINE_MATCH.players.length >= 2 && DOMINO_ONLINE_MATCH.players.length <= 4) {
    N = DOMINO_ONLINE_MATCH.players.length;
  }
}
const stakeAmount = Number.parseInt(urlParams.get('amount') || '', 10);
const stakeToken = urlParams.get('token') || 'TPC';
if (Number.isFinite(stakeAmount) && stakeAmount > 0) {
  statusPrefix = `Stake ${stakeAmount.toLocaleString('en-US')} ${stakeToken.toUpperCase()}`;
  setStatus('Ready');
}
if (isPointsRace) {
  statusPrefix = statusPrefix
    ? `${statusPrefix} • Race ${raceTargetPoints} pts`
    : `Race ${raceTargetPoints} pts`;
}

applyAppearanceChange({ refresh: false });
refreshConfigUI();

function layoutSeat(idx) {
  const EDGE = CLOTH_RADIUS;
  const MARGIN = EDGE * 0.16;
  const horizontalEdge = EDGE * TABLE_LEFT_RIGHT_SHRINK_FACTOR;
  const horizontalMargin = MARGIN * TABLE_LEFT_RIGHT_SHRINK_FACTOR;
  const south = [0, EDGE - MARGIN, 0];
  const east = [horizontalEdge - horizontalMargin, 0, Math.PI / 2];
  const north = [0, -(EDGE - MARGIN), Math.PI];
  const west = [-(horizontalEdge - horizontalMargin), 0, -Math.PI / 2];
  const seats = [south, east, north, west];
  return seats[visualSeat(idx)];
}

// The flat rack is farther from the overhead camera than the upright rack
// is from the seated camera. Give it a consistent gap even after long draws.
function topDownRackScale(count) {
  return Math.min(1.8, 2 * XMAX / (count * DOMINO_WIDTH * TOP_DOWN_RACK_SPACING));
}

function computeHandSlotPosition(
  seatIndex,
  slotIndex,
  handCount,
  { isTopDown = cameraViewMode === VIEW_MODES.twoD } = {}
) {
  const [x0, z0] = layoutSeat(seatIndex);
  const isHuman = seatIndex === human;
  const visual = visualSeat(seatIndex);
  const isSide = visual === 1 || visual === 3;
  const safeCount = Math.max(1, handCount | 0);
  const safeSlot = THREE.MathUtils.clamp(slotIndex | 0, 0, safeCount - 1);
  if (isTopDown && isHuman) {
    const width = DOMINO_WIDTH * topDownRackScale(safeCount);
    return new THREE.Vector3(
      x0 + (safeSlot - (safeCount - 1) / 2) * width * TOP_DOWN_RACK_SPACING,
      // Keep the underside of the 0.22-thick tile clear of the raised rim.
      RIM_TOP + width * 0.11 + DOMINO_LIFT_OFFSET,
      z0 + PLAYER_HAND_OUTWARD_OFFSET + PLAYER_HAND_OPPONENT_OUTWARD_EXTRA
    );
  }

  const EDGE_SPAN = CLOTH_RADIUS - 0.28;
  const BASE_GAP = DOMINO_HAND_GAP;
  const minGapScale = isHuman
    ? PLAYER_HAND_MIN_GAP_SCALE
    : PLAYER_HAND_OPPONENT_MIN_GAP_SCALE;
  const MIN_GAP = DOMINO_LENGTH * 0.82 * minGapScale;
  const MAX_SPAN = Math.max(0, EDGE_SPAN * 2 - DOMINO_LENGTH * 0.6);

  const gapBase = BASE_GAP * 0.94 * PLAYER_HAND_GAP_SCALE;
  const handVerticalDrop = isHuman ? 0 : PLAYER_HAND_CENTER_VERTICAL_DROP;
  const handY = HAND_Y + PLAYER_HAND_VERTICAL_RAISE - handVerticalDrop +
    (isHuman ? 0 : PLAYER_HAND_OPPONENT_VERTICAL_EXTRA);
  const seatLength = Math.hypot(x0, z0) || 1;
  const handOutwardOffset = isHuman
    ? HUMAN_PLAYER_HAND_OUTWARD_OFFSET
    : PLAYER_HAND_OUTWARD_OFFSET + PLAYER_HAND_OPPONENT_OUTWARD_EXTRA +
      (visual === 2 ? PLAYER_HAND_TOP_OUTWARD_EXTRA : 0) +
      (isSide ? PLAYER_HAND_SIDE_OUTWARD_EXTRA + PLAYER_HAND_SIDE_EDGE_OUTWARD_EXTRA : 0);
  const outwardX = (x0 / seatLength) * handOutwardOffset;
  const outwardZ = (z0 / seatLength) * handOutwardOffset;

  let span = 0;
  let gap = 0;
  if (safeCount > 1) {
    const desiredSpan = gapBase * (safeCount - 1);
    const minSpan = Math.min(MIN_GAP * (safeCount - 1), MAX_SPAN);
    span = Math.min(Math.max(desiredSpan, minSpan), MAX_SPAN);
    gap = span / (safeCount - 1);
  }

  let start = safeCount > 1 ? -span / 2 : 0;
  if (safeCount > 1) {
    const axisCenter = isSide ? z0 : x0;
    const minLimit = -EDGE_SPAN;
    const maxLimit = EDGE_SPAN;
    const minStart = minLimit - axisCenter;
    const maxStart = maxLimit - axisCenter - span;
    if (minStart <= maxStart) {
      if (start < minStart) start = minStart;
      if (start > maxStart) start = maxStart;
    } else {
      start = (minStart + maxStart) / 2;
    }
  }

  const baseOffset = safeCount > 1 ? start + gap * safeSlot : 0;
  const offset = isHuman ? baseOffset * HUMAN_BOTTOM_HAND_GAP_SCALE : baseOffset;

  if (isHuman) {
    const handAnchorZ = z0 + HUMAN_HAND_OUTWARD_OFFSET;
    const humanExtraOutwardX = (x0 / seatLength) * HUMAN_BOTTOM_EXTRA_OUTWARD;
    const humanExtraOutwardZ = (z0 / seatLength) * HUMAN_BOTTOM_EXTRA_OUTWARD;
    return new THREE.Vector3(
      x0 + outwardX + humanExtraOutwardX + offset,
      handY - HUMAN_HAND_VERTICAL_OFFSET + HUMAN_BOTTOM_EXTRA_RAISE,
      handAnchorZ + outwardZ + humanExtraOutwardZ
    );
  }
  if (isSide) {
    return new THREE.Vector3(x0 + outwardX, handY, z0 + outwardZ + offset);
  }
  return new THREE.Vector3(x0 + outwardX + offset, handY, z0 + outwardZ);
}

// Fit the physical rack to the local turn, even when it is being dealt
// during a camera sweep. Keep the usual spacing until a stock draw would
// clip the end tiles, then centre two rows above the action buttons.
function fitLocalDominoRack(hand, railY, rightEdge) {
  if (!hand?.length || cameraViewMode !== VIEW_MODES.threeD) return;
  const transferPortraitRack = camera.fov === CAMERA_PORTRAIT_FOV;
  const view = new THREE.PerspectiveCamera(transferPortraitRack ? CAMERA_FOV : camera.fov, camera.aspect, camera.near, camera.far);
  const eye = view.position.copy(getSeatedCameraLockedPosition(!transferPortraitRack));
  view.lookAt(getTurnSeatTarget(human, new THREE.Vector3(), !transferPortraitRack));
  view.updateMatrixWorld();
  let receivingView = null;
  let recipientRotation = null;
  let recipientDepth = 1;
  if (transferPortraitRack) {
    receivingView = new THREE.PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far);
    receivingView.position.copy(getSeatedCameraLockedPosition());
    receivingView.lookAt(getTurnSeatTarget(human, new THREE.Vector3()));
    receivingView.updateMatrixWorld();
    recipientRotation = receivingView.quaternion.clone().multiply(view.quaternion.clone().invert());
    recipientDepth = Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) /
      Math.tan(THREE.MathUtils.degToRad(receivingView.fov / 2));
  }
  const center = computeHandSlotPosition(human, 0, 1);
  const width = DOMINO_WIDTH * HUMAN_PLAYER_HAND_TILE_SCALE;
  const step = computeHandSlotPosition(human, 1, 2).x * 2;
  // Intersect the screen-space button edge with the upright rack plane.
  const atHeight = ndcY => {
    const p = new THREE.Vector3(0, ndcY, 0).unproject(view);
    return eye.y + (p.y - eye.y) * (center.z - eye.z) / (p.z - eye.z);
  };
  const floor = atHeight(railY);
  const ceiling = atHeight(-0.12); // Reserve the upper 56% of the canvas for play.
  const pitch = width * 2.26; // Each upright tile is twice as tall as it is wide.
  // The upper front corners are closest to the seated camera.
  const top = Math.min(ceiling, Math.max(center.y + pitch, floor + 2 * pitch));
  const front = new THREE.Vector3(1, top, center.z + width * 0.1).project(view);
  const availableWidth = 2 * rightEdge / front.x;
  const rows = step * hand.length > availableWidth ? 2 : 1;
  const columns = Math.ceil(hand.length / rows);
  const scale = Math.min(
    1,
    availableWidth / (columns * step),
    Math.max(0.6, (ceiling - floor) / (rows * pitch))
  );
  // Telephoto seating leaves the original touch strip just above the rail,
  // separate from the stock and playing surface.
  const railCenteredY = floor + rows * pitch * scale / 2;
  const y = transferPortraitRack ? railCenteredY : Math.max(center.y, railCenteredY);
  hand.forEach((tile, i) => {
    if (!tile.mesh) return;
    const row = Math.floor(i / columns);
    const count = row ? hand.length - columns : columns;
    const x = i % columns - (count - 1) / 2;
    // On rotation, retarget a draw without restarting it or moving its
    // in-flight mesh. A selected tile keeps its mesh and highlight too.
    const draw = drawAnimations.find(anim => anim.tile === tile);
    const size = draw?.endScale ?? tile.mesh.scale;
    const position = draw?.end ?? tile.mesh.position;
    const facing = draw?.endQuat ?? tile.mesh.quaternion;
    const rackFacing = tile.mesh.userData.rackFacing ??= facing.clone();
    facing.copy(rackFacing);
    if (recipientRotation) facing.premultiply(recipientRotation);
    size.multiplyScalar(width * scale / size.x);
    position.set(x * step * scale, y + ((rows - 1) / 2 - row) * pitch * scale, center.z);
    if (receivingView) {
      // Preserve the original physical rack centres in the local-turn image.
      // Equal screen-space centres and scale result from compensating the
      // narrower cone with camera-relative depth, not changing tile dimensions.
      position.applyMatrix4(view.matrixWorldInverse);
      position.z *= recipientDepth;
      position.applyMatrix4(receivingView.matrixWorld);
    }
  });
}

function layoutLocalDominoRack() {
  if (cameraViewMode !== VIEW_MODES.threeD) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const rail = document.getElementById('railControls')?.getBoundingClientRect();
  if (!rect.width || !rect.height || !rail?.height) return;
  // Leave three percent on either edge, or space for the landscape badge.
  const gutter = rect.width > rect.height ? LANDSCAPE_BADGE_INSET * 2 : 0;
  const rightEdge = THREE.MathUtils.clamp(1 - 2 * gutter / rect.width, 0.5, 0.94);
  const railY = 1 - 2 * (rail.top - rect.top - 8) / rect.height;
  fitLocalDominoRack(players[human]?.hand, railY, rightEdge);
}

function renderHands() {
  clearSelectedHighlight();
  activeHandMeshes.forEach((mesh) => {
    disposeDominoMesh(mesh);
  });
  activeHandMeshes.clear();
  players.forEach((p) => {
    p.hand.forEach((h) => {
      h.mesh = null;
    });
  });

  const isTopDown = cameraViewMode === VIEW_MODES.twoD;

  players.forEach((p, pi) => {
    const [x0, z0] = layoutSeat(pi);
    const isHuman = pi === human;
    const faceUp =
      revealAllHands || isHuman || (gameFinished && pi === winnerIndex);
    const count = p.hand.length;
    const openFlat = isTopDown && isHuman;

    p.hand.forEach((h, hi) => {
      const m = makeDomino(h.a, h.b, {
        flat: openFlat,
        faceUp
      });
      const slotPosition = computeHandSlotPosition(pi, hi, count, {
        isTopDown
      });
      const grip = !isTopDown && seatedPlayers?.slot(pi, hi, count, slotPosition);
      const scale = openFlat ? topDownRackScale(count)
        : grip ? grip.scale : (isHuman ? HUMAN_PLAYER_HAND_TILE_SCALE : PLAYER_HAND_TILE_SCALE);
      m.scale.multiplyScalar(scale);
      m.position.copy(slotPosition);
      const yawTowardCenter = Math.atan2(-x0, -z0);
      if (openFlat) {
        const yaw = isHuman ? Math.PI / 2 : yawTowardCenter;
        orientDominoFlat(m, yaw);
      } else {
        m.rotation.set(0, pi === human ? 0 : yawTowardCenter, 0);
        m.rotation.z += Math.random() * 0.006 - 0.003;
      }
      h.mesh = m;
      bindDrawDestination(h, m);
      activeHandMeshes.add(m);
      m.userData = { tile: h, owner: pi };
      piecesG.add(m);
      if (selectedTile === h) {
        applySelectedHighlight(m);
      }
    });
  });
  layoutLocalDominoRack();
  updateLeaderboardCard();
  refreshAllDominoCharacterRacks();
}

/* ---------- Chain Rendering ---------- */
const DOMINO_UP = new THREE.Vector3(0, 1, 0);
const DOMINO_FORWARD = new THREE.Vector3();
const DOMINO_RIGHT = new THREE.Vector3();
const DOMINO_BASIS = new THREE.Matrix4();

function orientDominoFlat(domino, yawAngle = 0) {
  const angle = Number.isFinite(yawAngle) ? yawAngle : 0;
  DOMINO_FORWARD.set(Math.cos(angle), 0, Math.sin(angle));
  if (DOMINO_FORWARD.lengthSq() === 0) {
    DOMINO_FORWARD.set(1, 0, 0);
  } else {
    DOMINO_FORWARD.normalize();
  }

  DOMINO_RIGHT.crossVectors(DOMINO_FORWARD, DOMINO_UP);
  if (DOMINO_RIGHT.lengthSq() === 0) {
    DOMINO_RIGHT.set(0, 0, 1);
  } else {
    DOMINO_RIGHT.normalize();
  }

  DOMINO_BASIS.makeBasis(DOMINO_RIGHT, DOMINO_FORWARD, DOMINO_UP);
  domino.setRotationFromMatrix(DOMINO_BASIS);
}

function renderChain() {
  chain.forEach((c) => {
    if (c.mesh) {
      disposeDominoMesh(c.mesh);
      c.mesh = null;
    }
  });
  chain.forEach((c) => {
    if (c.animating) {
      return;
    }
    const domino = makeDomino(c.tile.a, c.tile.b, {
      flat: true,
      faceUp: true,
      preserveOrder: true
    });
    const yPos = CHAIN_TILE_Y;
    domino.position.set(c.x, yPos, c.z);
    domino.renderOrder = 5;
    domino.traverse((child) => {
      if (child.isMesh) {
        child.renderOrder = 5;
      }
    });
    // Ensure every domino on the field is completely flat (no tilt)
    orientDominoFlat(domino, c.rot ?? 0);
    c.mesh = domino;
    piecesG.add(domino);
  });
}

function renderBoneyardStack() {
  const available = Array.isArray(boneyard) ? boneyard.length : 0;
  const visible = Math.min(available, MAX_BONEYARD_DISPLAY);
  boneyardStackVisible = visible;
  boneyardStackTopLocal = visible > 0 ? (visible - 1) * BONEYARD_STACK_STEP : 0;
  while (boneyardStackG.children.length > visible) disposeDominoMesh(boneyardStackG.children.at(-1));
  for (let i = boneyardStackG.children.length; i < visible; i++) {
    const domino = makeDomino(0, 0, { flat: true, faceUp: false });
    orientDominoFlat(domino, Math.PI / 2);
    domino.rotation.z = Math.PI;
    domino.position.set(
      (i % 2 === 0 ? 1 : -1) * 0.0045,
      i * BONEYARD_STACK_STEP,
      ((i % 3) - 1) * 0.0035
    );
    domino.userData = { stock: true };
    boneyardStackG.add(domino);
  }
}

function getBoneyardTopWorld() {
  if (!boneyardStackVisible) {
    return null;
  }
  const localTop = new THREE.Vector3(0, boneyardStackTopLocal, 0);
  return boneyardStackG.localToWorld(localTop);
}

// Bind by tile identity, not the deal index. The rack is shuffled after the
// opening draw and can be rebuilt when a chair arrives or the camera changes.
const drawMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
function spawnDrawAnimation(startWorld, seatIndex = human, opening = false) {
  const tile = players[seatIndex]?.hand.at(-1);
  if (!startWorld || !tile || drawMotion?.matches) return;
  const flat = new THREE.Object3D();
  orientDominoFlat(flat, Math.PI / 2);
  flat.rotateY(Math.PI);
  const pending = drawAnimations.filter(a => a.tile && !a.opening).length;
  drawAnimations.push({
    tile, seatIndex, opening,
    start: piecesG.worldToLocal(startWorld.clone()),
    startQuat: flat.quaternion,
    startTime: performance.now(),
    duration: opening ? OPENING_DEAL_ANIM_DURATION : DRAW_ANIM_DURATION,
    delay: opening ? 0 : pending * 82,
    arc: opening ? .08 : .125
  });
}

function bindDrawDestination(tile, mesh) {
  const anim = drawAnimations.find(a => a.tile === tile);
  if (!anim) return;
  anim.end = mesh.position.clone();
  anim.endScale = mesh.scale.clone();
  anim.endQuat = mesh.quaternion.clone();
  mesh.visible = false;
}

function hasPendingDominoAction() {
  return Boolean(pendingTurnAdvanceTimeout || placementAnimations.length || drawAnimations.length);
}

// Use the same legal actions for the rail, keyboard and canvas. A matching
// tile must be played before drawing. Only an exhausted stock permits passing.
function dominoTurnAction() {
  if (gameFinished || contextLost || current !== human || !ends ||
      !players[human]?.hand.length || hasPendingDominoAction()) return 'wait';
  if (canPlayAny(players[human].hand)) return 'play';
  return boneyard.length ? 'draw' : 'pass';
}

function dominoPortraitFitsPoints(points, project) {
  // Leave a gutter for the entire tile, both end markers, and camera easing.
  return points.every(point => {
    const projected = project(point);
    return Math.abs(projected.x) <= .88 && Math.abs(projected.y) <= .90 && Math.abs(projected.z) < 1;
  });
}

function applyQueuedPortraitWidening() {
  if (!widenPortraitAfterGesture || cameraViewMode !== VIEW_MODES.threeD ||
      selectedTile || hasDominoPointerContact()) return;
  widenPortraitAfterGesture = false;
  if (portraitBoardWide) return;
  portraitBoardWide = true; // Stay wide until the next hand; no per-turn camera flicker.
  positionCameraForViewport({ force: true });
  layoutLocalDominoRack();
}

function checkPortraitBoardFraming(action) {
  if (camera.fov !== CAMERA_PORTRAIT_FOV || action === 'wait' || !ends || portraitBoardWide) return;
  const view = new THREE.PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far);
  view.position.copy(getSeatedCameraLockedPosition());
  view.lookAt(getTurnSeatTarget(human, new THREE.Vector3()));
  view.updateMatrixWorld();
  const positions = chain.map(({x,z})=>({x,z}));
  for (const key of ['L','R']) {
    const marker = nextCandidate(ends[key]);
    if (marker) positions.push({x:marker.nx,z:marker.nz});
  }
  const half = DOMINO_LENGTH * .65;
  const boundCorners = positions.flatMap(({x,z}) => [
    [x-half,z-half], [x-half,z+half], [x+half,z-half], [x+half,z+half]
  ]);
  const project = ([x,z]) => piecesG.localToWorld(new THREE.Vector3(x,CHAIN_TILE_Y,z)).project(view);
  if (!dominoPortraitFitsPoints(boundCorners, project)) {
    widenPortraitAfterGesture = true;
    applyQueuedPortraitWidening();
  }
}

function refreshTurnControls() {
  const action = dominoTurnAction();
  checkPortraitBoardFraming(action);
  enableDominoControl(btnDraw, action === 'draw');
  enableDominoControl(btnPass, action === 'pass');
  updateDominoRack(action);
}

function updateDominoRack(action) {
  const hand = players[human]?.hand || [];
  const ready = action === 'play';
  const choosing = Boolean(ready && selectedTile && hand.includes(selectedTile));
  if (btnDraw) {
    btnDraw.hidden = choosing;
    btnDraw.textContent = 'Draw · ' + boneyard.length;
  }
  if (btnPass) btnPass.hidden = choosing;
  if (rackChoice) {
    enableDominoControl(rackChoice, ready);
    const options = [new Option(choosing ? 'Clear tile' : 'Your tiles', '')];
    // Only expose the local rack, after the deal. Values identify tiles
    // across a re-sort or a delayed change event from a native picker.
    if (ready) {
      for (const tile of hand) {
        const option = new Option(tile.a + ' – ' + tile.b, tileKey(tile));
        const sides = validSidesFor(tile);
        option.disabled = !sides.L && !sides.R;
        option.selected = tile === selectedTile;
        options.push(option);
      }
    }
    rackChoice.replaceChildren(...options);
  }
  for (const button of endButtons) {
    if (!button) continue;
    button.hidden = !choosing;
    enableDominoControl(button, choosing);
  }
  if (choosing) {
    labelDominoEnds();
    setStatus('Choose an end for ' + selectedTile.a + ' – ' + selectedTile.b);
  } else if (ready) {
    setStatus('Your turn · Match ' + (ends.L.v === ends.R.v ? ends.L.v : ends.L.v + ' or ' + ends.R.v));
  } else if (action === 'draw') {
    setStatus('No match · Draw a tile');
  } else if (action === 'pass') {
    setStatus('No match · Pass this turn');
  }
}

// The logical L end initially grows towards screen right. After a bend,
// use the two projected markers to name and position the actual choices.
function labelDominoEnds() {
  const [a, b] = endButtons;
  if (!a || !b || !selectedTile || !ends) return;
  const label = (button, side, name) => {
    button.dataset.side = String(side);
    button.textContent = name + (side ? ' · ' + (side < 0 ? ends.L.v : ends.R.v) : '');
  };
  if (!markers.L || !markers.R) {
    label(a, 0, 'Cancel');
    label(b, markers.L ? -1 : 1, 'Play');
    return;
  }
  camera.updateWorldMatrix(true, false);
  const project = marker => marker.children[0].getWorldPosition(new THREE.Vector3()).project(camera);
  const delta = project(markers.L).sub(project(markers.R));
  const horizontal = Math.abs(delta.x) * camera.aspect >= Math.abs(delta.y);
  const first = (horizontal ? delta.x < 0 : delta.y > 0) ? -1 : 1;
  label(a, first, horizontal ? 'Left' : 'Top');
  label(b, -first, horizontal ? 'Right' : 'Bottom');
}

function spawnOpeningShuffleAnimation() {
  if (drawMotion?.matches) return;
  const center = piecesG.worldToLocal(getBoneyardTopWorld() || boneyardStackG.getWorldPosition(new THREE.Vector3()));
  const swirlCount = Math.min(14, Math.max(8, Math.floor((Array.isArray(boneyard) ? boneyard.length : 0) / 2)));
  for (let i = 0; i < swirlCount; i++) {
    const angle = (i / swirlCount) * Math.PI * 2;
    const radius = 0.09 + Math.random() * 0.08;
    const start = center.clone().add(
      new THREE.Vector3(
        Math.cos(angle) * radius,
        0.01 + Math.random() * 0.02,
        Math.sin(angle) * radius
      )
    );
    const end = center.clone().add(
      new THREE.Vector3(
        (Math.random() - 0.5) * 0.02,
        Math.random() * 0.01,
        (Math.random() - 0.5) * 0.02
      )
    );
    const domino = makeDomino(0, 0, { flat: true, faceUp: false });
    orientDominoFlat(domino, Math.PI / 2 + (Math.random() - 0.5) * 0.7);
    domino.rotation.z = Math.PI;
    domino.userData = { stockAnim: true, openingShuffle: true };
    domino.position.copy(start);
    piecesG.add(domino);
    drawAnimations.push({
      mesh: domino,
      start,
      end,
      startTime: performance.now() + i * 14,
      duration: OPENING_SHUFFLE_ANIM_DURATION,
      arc: 0.035
    });
  }
}

function dealOpeningHands() {
  for (let r = 0; r < 7; r++) {
    players.forEach((p, pi) => {
      const drawStart = getBoneyardTopWorld();
      const dealt = drawTileFromStock();
      if (!dealt) {
        return;
      }
      p.hand.push(dealt);
      if (drawStart) {
        spawnDrawAnimation(drawStart, pi, true);
      }
    });
  }
}

function clearWinnerHighlight() {
  if (!winnerHighlight) {
    return;
  }
  if (winnerHighlight.parent) {
    winnerHighlight.parent.remove(winnerHighlight);
  }
  try {
    winnerHighlight.geometry?.dispose?.();
  } catch {}
  const mat = winnerHighlight.material;
  try {
    mat?.dispose?.();
  } catch {}
  winnerHighlight = null;
  winnerHighlightStart = 0;
}

function showWinnerHighlight(index) {
  clearWinnerHighlight();
  if (!Number.isInteger(index) || index < 0 || index >= chairs.length) {
    return;
  }
  const seat = chairs[visualSeat(index)];
  if (!seat) {
    return;
  }
  const radius = SEAT_WIDTH * 0.72;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.028, 32, 96),
    new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.6
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(seat.position.x, 0.04, seat.position.z);
  ring.renderOrder = 2;
  tableG.add(ring);
  winnerHighlight = ring;
  winnerHighlightStart = performance.now();
}

function attachMeshPreserveWorld(mesh) {
  if (!mesh) {
    return;
  }
  if (mesh.parent !== piecesG) piecesG.attach(mesh);
}

function takeTileMeshForAnimation(tile) {
  if (!tile || !tile.mesh) {
    return null;
  }
  const mesh = tile.mesh;
  tile.mesh = null;
  activeHandMeshes.delete(mesh);
  const data = mesh.userData || (mesh.userData = {});
  delete data.owner;
  delete data.tile;
  data.animating = true;
  attachMeshPreserveWorld(mesh);
  return mesh;
}

function spawnPlacementAnimation(
  tile,
  segment,
  { duration = PLACE_ANIM_DURATION, mesh: providedMesh, sourceSeat = current } = {}
) {
  if (!segment) {
    return;
  }
  let mesh = providedMesh;
  if (!mesh) {
    mesh = takeTileMeshForAnimation(tile);
  }
  if (!mesh && isValidTile(tile)) {
    const sourceHand = players[sourceSeat]?.hand;
    const sourceCount = Math.max(1, Array.isArray(sourceHand) ? sourceHand.length : 1);
    const sourceSlot = Math.max(0, sourceCount - 1);
    mesh = makeDomino(tile.a, tile.b, {
      flat: cameraViewMode === VIEW_MODES.twoD,
      faceUp: true
    });
    const sourcePos = computeHandSlotPosition(sourceSeat, sourceSlot, sourceCount, {
      isTopDown: cameraViewMode === VIEW_MODES.twoD
    });
    const grip = cameraViewMode === VIEW_MODES.threeD &&
      seatedPlayers?.slot(sourceSeat, sourceSlot, sourceCount, sourcePos);
    mesh.scale.multiplyScalar(grip ? grip.scale : PLAYER_HAND_TILE_SCALE);
    mesh.position.copy(sourcePos);
    const [seatX, seatZ] = layoutSeat(sourceSeat);
    const yawTowardCenter = Math.atan2(-seatX, -seatZ);
    if (cameraViewMode === VIEW_MODES.twoD) {
      orientDominoFlat(mesh, sourceSeat === human ? Math.PI / 2 : yawTowardCenter);
    } else {
      mesh.rotation.set(0, sourceSeat === human ? 0 : yawTowardCenter, 0);
    }
    const data = mesh.userData || (mesh.userData = {});
    data.animating = true;
    piecesG.add(mesh);
  } else {
    if (mesh === providedMesh) {
      if (tile && tile.mesh === mesh) {
        tile.mesh = null;
      }
      const data = mesh.userData || (mesh.userData = {});
      delete data.owner;
      delete data.tile;
      data.animating = true;
      attachMeshPreserveWorld(mesh);
    }
  }
  if (!mesh) {
    segment.animating = false;
    renderChain();
    return;
  }

  // Only a played tile is revealed. Hidden racks contain no pip geometry.
  // Preserve the oriented segment value so the handoff matches the chain.
  if (selectedHighlightHost === mesh) clearSelectedHighlight();
  const played = makeDomino(segment.tile.a, segment.tile.b, {
    flat: true, faceUp: true, preserveOrder: true
  });
  const landingScale = played.scale.clone();
  played.position.copy(mesh.position);
  played.quaternion.copy(mesh.quaternion);
  played.scale.copy(mesh.scale);
  played.userData.animating = true;
  activeHandMeshes.delete(mesh);
  disposeDominoMesh(mesh);
  mesh = played;
  piecesG.add(mesh);
  mesh.renderOrder = 6;
  mesh.traverse((child) => {
    if (child.isMesh) {
      child.renderOrder = 6;
    }
  });

  const start = mesh.position.clone();
  const startQuat = mesh.quaternion.clone();
  const startScale = mesh.scale.clone();
  const end = new THREE.Vector3(segment.x, CHAIN_TILE_Y, segment.z);
  const orientTarget = new THREE.Object3D();
  orientDominoFlat(orientTarget, segment.rot ?? 0);
  const endQuat = orientTarget.quaternion.clone();

  const startTime = performance.now();
  const move = cameraViewMode === VIEW_MODES.threeD &&
    seatedPlayers?.begin(sourceSeat, start, end, startTime, duration || PLACE_ANIM_DURATION);
  placementAnimations.push({
    move, mesh,
    start,
    end,
    startQuat,
    endQuat,
    startScale,
    endScale: landingScale,
    startTime,
    duration: duration || PLACE_ANIM_DURATION,
    arc: PLACE_ANIM_ARC,
    segment,
    sourceSeat
  });
}

/* ---------- Start / Turn Order ---------- */
function drawTileFromStock() {
  while (boneyard.length) {
    const tile = boneyard.pop();
    if (!isValidTile(tile)) {
      continue;
    }
    renderBoneyardStack();
    return tile;
  }
  renderBoneyardStack();
  return null;
}

function highestDoubleIndex(hand) {
  let best = -1,
    idx = -1;
  hand.forEach((t, i) => {
    if (t.a === t.b && t.a > best) {
      best = t.a;
      idx = i;
    }
  });
  return idx;
}
function pipSum(hand) {
  return hand.reduce((s, t) => s + t.a + t.b, 0);
}

const VALUE_MAX_OCCURRENCES = 8; // each pip value appears 8 times in a double-six set (including doubles)

function valueOccurrencesInTiles(tiles, value, skipIndex = -1) {
  let total = 0;
  tiles.forEach((t, i) => {
    if (skipIndex === i) return;
    if (!isValidTile(t)) return;
    if (t.a === value) total++;
    if (t.b === value) total++;
  });
  return total;
}

function valueOccurrencesInChain(value) {
  let total = 0;
  chain.forEach((c) => {
    const { a, b } = c.tile;
    if (a === value) total++;
    if (b === value) total++;
  });
  return total;
}

function enumerateMoves(hand) {
  const moves = [];
  if (!hand || !hand.length) return moves;
  if (!ends) {
    hand.forEach((tile, index) => {
      if (!isValidTile(tile)) return;
      moves.push({ tile, index, side: 1, match: tile.a, other: tile.b });
    });
    return moves;
  }
  hand.forEach((tile, index) => {
    if (!isValidTile(tile)) return;
    const { L, R } = validSidesFor(tile);
    if (L) {
      const match = ends.L.v;
      const other = tile.a === match ? tile.b : tile.a;
      moves.push({ tile, index, side: -1, match, other });
    }
    if (R) {
      const match = ends.R.v;
      const other = tile.a === match ? tile.b : tile.a;
      moves.push({ tile, index, side: 1, match, other });
    }
  });
  return moves;
}

function scoreMove(player, move) {
  const { tile, index, other, side } = move;
  const futureHand = [];
  player.hand.forEach((t, i) => {
    if (i !== index && isValidTile(t)) futureHand.push(t);
  });

  let score = 0;
  const sum = tile.a + tile.b;
  score += sum * 1.1; // prefer dumping high pips to avoid being stuck later
  if (tile.a === tile.b) {
    score += 8; // doubles can open/close branches effectively
  }

  const sameValueRemaining = valueOccurrencesInTiles(player.hand, other, index);
  score += sameValueRemaining * 2.75; // keeping follow-up options for ourselves

  const occurrencesFromTile =
    tile.a === tile.b ? 2 : tile.a === other || tile.b === other ? 1 : 0;
  const knownElsewhere =
    valueOccurrencesInChain(other) + sameValueRemaining + occurrencesFromTile;
  const remainingElsewhere = Math.max(
    0,
    VALUE_MAX_OCCURRENCES - knownElsewhere
  );
  if (remainingElsewhere === 0) {
    score += 7.5; // completely choke the value — strong blocking move
  } else if (remainingElsewhere <= 2) {
    score += 3.75;
  } else if (remainingElsewhere >= 5 && sameValueRemaining === 0) {
    score -= 1.5; // avoid handing tempo back when opponents likely own the value
  }
  score += (VALUE_MAX_OCCURRENCES - remainingElsewhere) * 1.1;

  if (ends) {
    const leftEnd = ends.L;
    const rightEnd = ends.R;
    const currentEndValue = side < 0 ? leftEnd?.v : rightEnd?.v;
    if (currentEndValue === other && tile.a !== tile.b) {
      // keeping the same value on the end makes it predictable — slight penalty unless it's a double
      score -= 1.5;
    }
    if (sameValueRemaining === 0 && remainingElsewhere > 0) {
      // avoid stranding ourselves with no follow-up on that end unless it is a blocking move
      score -= 2.4;
    }
    const probeEnd = side < 0 ? leftEnd : rightEnd;
    if (probeEnd) {
      const projection = nextCandidate(probeEnd);
      if (
        Math.abs(projection.nx) > XMAX * 0.92 ||
        Math.abs(projection.nz) > ZMAX * 0.92
      ) {
        score += 1.1; // reward steering the snake before it hits the rails
      }
    }

    const futureLeftValue = side < 0 ? other : leftEnd?.v;
    const futureRightValue = side > 0 ? other : rightEnd?.v;
    const countMatches = (value) => {
      if (!Number.isFinite(value)) return 0;
      return futureHand.reduce(
        (count, t) => count + (t.a === value || t.b === value ? 1 : 0),
        0
      );
    };
    const leftMatches = countMatches(futureLeftValue);
    const rightMatches = countMatches(futureRightValue);
    if (Number.isFinite(futureLeftValue)) {
      score += leftMatches * 1.4;
      if (leftMatches === 0) {
        score -= remainingElsewhere > 0 ? 3.5 : 0.75;
      }
    }
    if (Number.isFinite(futureRightValue)) {
      score += rightMatches * 1.4;
      if (rightMatches === 0) {
        score -= remainingElsewhere > 0 ? 3.5 : 0.75;
      }
    }
  } else {
    // opening move heuristics: reward heavy doubles slightly more to secure tempo
    if (tile.a === tile.b) {
      score += 5 + tile.a * 0.6;
    } else {
      score += sum * 0.35;
    }
  }

  if (sameValueRemaining >= 2) {
    score += 1.2; // encourage offloading duplicate values early
  }

  const futurePipSum = futureHand.reduce((s, t) => s + t.a + t.b, 0);
  score += (42 - futurePipSum) * 0.12; // bias toward lighter remaining hand

  const futureValues = new Set();
  futureHand.forEach((t) => {
    futureValues.add(t.a);
    futureValues.add(t.b);
  });
  if (!futureValues.has(other) && remainingElsewhere === 0) {
    score += 6; // we lock that value completely
  }

  const futureDoubleCount = futureHand.filter((t) => t.a === t.b).length;
  if (tile.a === tile.b) {
    score += 2.5 + futureDoubleCount * 0.85; // chain strong doubles back-to-back
  } else if (futureDoubleCount === 0 && remainingElsewhere <= 2) {
    score += 1.8; // keep variety when low on doubles
  }

  score += Math.random() * 0.1; // tiny randomness to avoid deterministic loops
  return score;
}

function cpuDrawUntilPlayable(player) {
  let drew = false;
  while (boneyard.length) {
    const start = getBoneyardTopWorld();
    const tile = drawTileFromStock();
    if (!tile) break;
    player.hand.push(tile);
    spawnDrawAnimation(start, current);
    drew = true;
    if (!ends) break;
    const { L, R } = validSidesFor(tile);
    if (L || R) break;
  }
  return drew;
}

function startGame({ resetRace = true } = {}) {
  clearMarkers();
  clearExistingDominoMeshes();
  selectedTile = null;
  clearSelectedHighlight();
  chain = [];
  ends = null;
  portraitBoardWide = false;
  widenPortraitAfterGesture = false;
  positionCameraForViewport({ force: true });
  usedTileKeys.clear();
  gameFinished = false;
  winnerIndex = null;
  lastHandWinnerIndex = null;
  revealAllHands = false;
  clearWinnerHighlight();
  hideWinnerOverlay();
  if (cpuMoveTimeout) {
    clearTimeout(cpuMoveTimeout);
    cpuMoveTimeout = null;
  }
  if (pendingTurnAdvanceTimeout) {
    clearTimeout(pendingTurnAdvanceTimeout);
    pendingTurnAdvanceTimeout = null;
  }
  flipDir = !flipDir;
  const numericN = Number.isFinite(N) ? Math.round(N) : 4;
  N = Math.max(2, Math.min(4, numericN));
  if (isPointsRace) {
    if (resetRace || racePenaltyTotals.length !== N) {
      racePenaltyTotals = Array.from({ length: N }, () => 0);
      raceDisqualifiedPlayers = Array.from({ length: N }, () => false);
      raceRoundNumber = 1;
    }
  } else {
    racePenaltyTotals = [];
    raceDisqualifiedPlayers = [];
    raceRoundNumber = 1;
  }
  shuffleDominoCharacterThemeOrder();
  refreshSeatAvatars();
  players = Array.from({ length: N }, (_, i) => ({ id: i, hand: [] }));
  rebuildDominoCharactersForChairs();
  boneyard = shuffle(genSet());
  renderBoneyardStack();
  spawnOpeningShuffleAnimation();
  dealOpeningHands();
  players.forEach((p) => shuffle(p.hand)); // random order every game
  let starter = 0,
    idx = -1,
    bestD = -1;
  players.forEach((p, pi) => {
    const i = highestDoubleIndex(p.hand);
    if (i >= 0 && p.hand[i].a > bestD) {
      bestD = p.hand[i].a;
      starter = pi;
      idx = i;
    }
  });
  if (idx < 0) {
    idx = 0;
  }
  const t = players[starter]?.hand?.splice(idx, 1)?.[0];
  // The opening tile is already on the board. Exclude it from the deal so
  // it never appears in the starter's hand or on a second trajectory.
  const openingDraw = drawAnimations.findIndex(anim => anim.tile === t);
  if (openingDraw >= 0) drawAnimations.splice(openingDraw, 1);
  let dealt = 0;
  for (const anim of drawAnimations) {
    if (anim.opening) anim.delay = OPENING_SHUFFLE_ANIM_DURATION * .45 + dealt++ * OPENING_DEAL_STEP_DELAY;
  }
  const firstTile = canonTile(t) || t;
  if (!firstTile || typeof firstTile.a !== 'number' || typeof firstTile.b !== 'number') {
    console.warn('Domino start hand invalid, rebuilding round.');
    setStatus('Rebalancing seats and reloading hand...');
    boneyard = shuffle(genSet());
    players = Array.from({ length: N }, (_, i) => ({ id: i, hand: [] }));
    drawAnimations.length = 0;
    dealOpeningHands();
    players.forEach((p) => shuffle(p.hand));
    return startGame({ resetRace: false });
  }
  const firstRot = firstTile.a === firstTile.b ? Math.PI / 2 : 0;
  chain.push({
    tile: firstTile,
    x: 0,
    z: 0,
    rot: firstRot,
    double: firstTile.a === firstTile.b
  });
  usedTileKeys.add(tileKey(firstTile));
  const isDoubleStart = firstTile.a === firstTile.b;
  if (!flipDir) {
    if (isDoubleStart) {
      ends = {
        L: {
          v: firstTile.a,
          x: DOUBLE_END_SHIFT,
          z: 0,
          dir: [-1, 0],
          orient: Math.PI,
          span: getTileSpanAlongChain(isDoubleStart),
          fromStartDouble: true,
          hasInitialNeighbor: false
        },
        R: {
          v: firstTile.b,
          x: -DOUBLE_END_SHIFT,
          z: 0,
          dir: [1, 0],
          orient: 0,
          span: getTileSpanAlongChain(isDoubleStart),
          fromStartDouble: true,
          hasInitialNeighbor: false
        }
      };
    } else {
      ends = {
        L: {
          v: firstTile.a,
          x: 0,
          z: 0,
          dir: [-1, 0],
          orient: Math.PI,
          span: getTileSpanAlongChain(false)
        },
        R: {
          v: firstTile.b,
          x: 0,
          z: 0,
          dir: [1, 0],
          orient: 0,
          span: getTileSpanAlongChain(false)
        }
      };
    }
  } else {
    if (isDoubleStart) {
      ends = {
        L: {
          v: firstTile.a,
          x: -DOUBLE_END_SHIFT,
          z: 0,
          dir: [1, 0],
          orient: 0,
          span: getTileSpanAlongChain(isDoubleStart),
          fromStartDouble: true,
          hasInitialNeighbor: false
        },
        R: {
          v: firstTile.b,
          x: DOUBLE_END_SHIFT,
          z: 0,
          dir: [-1, 0],
          orient: Math.PI,
          span: getTileSpanAlongChain(isDoubleStart),
          fromStartDouble: true,
          hasInitialNeighbor: false
        }
      };
    } else {
      ends = {
        L: {
          v: firstTile.a,
          x: 0,
          z: 0,
          dir: [1, 0],
          orient: 0,
          span: getTileSpanAlongChain(false)
        },
        R: {
          v: firstTile.b,
          x: 0,
          z: 0,
          dir: [-1, 0],
          orient: Math.PI,
          span: getTileSpanAlongChain(false)
        }
      };
    }
  }
  renderChain();
  current = (starter - 1 + N) % N;
  updateInteractivity();
  if (DOMINO_ONLINE_MODE) {
    emitDominoOnlineState('initial');
  } else if (current !== human) {
    scheduleCpuPlay();
  }
}

/* ---------- Placement & Snake ---------- */
function canPlayAny(hand) {
  if (!ends) return true;
  return hand.some(
    (t) =>
      t.a === ends.L.v ||
      t.b === ends.L.v ||
      t.a === ends.R.v ||
      t.b === ends.R.v
  );
}
function validSidesFor(tile) {
  if (!ends) return { L: false, R: false };
  return {
    L: tile.a === ends.L.v || tile.b === ends.L.v,
    R: tile.a === ends.R.v || tile.b === ends.R.v
  };
}

function placeOnBoard(tile, side, options = {}) {
  if (!chain.length || !isValidTile(tile)) {
    return { success: false };
  }
  const end = side < 0 ? ends?.L : ends?.R;
  if (!end) {
    return { success: false };
  }
  const want = end.v;
  let a = tile.a,
    b = tile.b;
  if (a !== want && b === want) {
    [a, b] = [b, a];
  }
  if (a !== want) {
    return { success: false };
  }
  let [dx, dz] = end.dir;
  const nextSpan = getTileSpanAlongChain(a === b);
  const prevSpan = Number.isFinite(end.span)
    ? end.span
    : getTileSpanAlongChain(false);
  let stepDistance = getChainSpacing(prevSpan, nextSpan);
  if (
    chain.length === 1 &&
    chain[0]?.double &&
    end?.fromStartDouble &&
    !end?.hasInitialNeighbor
  ) {
    stepDistance += DOMINO_OPENING_DOUBLE_SIDE_GAP;
  }
  let nx = end.x + dx * stepDistance;
  let nz = end.z + dz * stepDistance;
  const railMargin = stepDistance * 0.65;
  const nearRail =
    Math.abs(nx) > XMAX - railMargin || Math.abs(nz) > ZMAX - railMargin;
  if (Math.abs(nx) > XMAX || Math.abs(nz) > ZMAX || nearRail) {
    const centerVecX = -end.x;
    const centerVecZ = -end.z;
    const candidates = [
      { dx: -dz, dz: dx },
      { dx: dz, dz: -dx }
    ];
    let best = null;
    let bestScore = -Infinity;
    for (const candidate of candidates) {
      const candX = end.x + candidate.dx * stepDistance;
      const candZ = end.z + candidate.dz * stepDistance;
      const exceeds = Math.abs(candX) > XMAX || Math.abs(candZ) > ZMAX;
      const towardCenter =
        candidate.dx * centerVecX + candidate.dz * centerVecZ;
      const distance = Math.hypot(candX, candZ);
      let score = towardCenter - distance * 0.02;
      if (exceeds) {
        score -= stepDistance * 25;
      }
      if (score > bestScore) {
        bestScore = score;
        best = {
          dx: candidate.dx,
          dz: candidate.dz,
          x: candX,
          z: candZ,
          exceeds
        };
      }
    }
    if (best) {
      dx = best.dx;
      dz = best.dz;
      nx = best.x;
      nz = best.z;
      if (best.exceeds) {
        // fallback: clamp within limits if still slightly over the rail
        nx = Math.max(
          -XMAX + CHAIN_CLAMP_MARGIN,
          Math.min(XMAX - CHAIN_CLAMP_MARGIN, nx)
        );
        nz = Math.max(
          -ZMAX + CHAIN_CLAMP_MARGIN,
          Math.min(ZMAX - CHAIN_CLAMP_MARGIN, nz)
        );
      }
    }
  }
  const isDouble = a === b;
  const isHorizontal = Math.abs(dx) >= Math.abs(dz);
  let rot;
  if (isDouble) {
    rot = isHorizontal ? Math.PI / 2 : 0;
  } else if (isHorizontal) {
    rot = dx >= 0 ? 0 : Math.PI;
  } else {
    rot = dz >= 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  const orientedTile = { a, b };
  const key = tileKey(orientedTile);
  if (usedTileKeys.has(key)) {
    return { success: false };
  }

  const segment = {
    tile: orientedTile,
    x: nx,
    z: nz,
    rot,
    double: isDouble,
    mesh: null
  };
  const animate = !!options.animate;
  if (animate) {
    segment.animating = true;
  }
  chain.push(segment);
  usedTileKeys.add(key);

  const newVal = b;
  let nextOrient;
  if (isHorizontal) {
    nextOrient = dx >= 0 ? 0 : Math.PI;
  } else {
    nextOrient = dz >= 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  const updatedEnd = {
    v: newVal,
    x: nx,
    z: nz,
    dir: [dx, dz],
    orient: nextOrient,
    span: nextSpan,
    fromStartDouble: false,
    hasInitialNeighbor: true
  };
  if (side < 0) {
    ends.L = updatedEnd;
  } else {
    ends.R = updatedEnd;
  }

  if (animate) {
    spawnPlacementAnimation(tile, segment, {
      duration: options.duration,
      mesh: options.animateMesh
    });
  } else {
    renderChain();
  }
  SFX.place();
  return { success: true, segment, end: updatedEnd };
}
function nextCandidate(end) {
  let {
    x,
    z,
    dir: [dx, dz]
  } = end;
  const prevSpan = Number.isFinite(end?.span)
    ? end.span
    : getTileSpanAlongChain(false);
  const nextSpan = getTileSpanAlongChain(false);
  const stepDistance = getChainSpacing(prevSpan, nextSpan);
  let nx = x + dx * stepDistance,
    nz = z + dz * stepDistance;
  const railMargin = stepDistance * 0.65;
  if (
    Math.abs(nx) > XMAX ||
    Math.abs(nz) > ZMAX ||
    Math.abs(nx) > XMAX - railMargin ||
    Math.abs(nz) > ZMAX - railMargin
  ) {
    const centerVecX = -x;
    const centerVecZ = -z;
    const candidates = [
      { dx: -dz, dz: dx },
      { dx: dz, dz: -dx }
    ];
    let best = {
      dx,
      dz,
      x: nx,
      z: nz,
      exceeds: Math.abs(nx) > XMAX || Math.abs(nz) > ZMAX
    };
    let bestScore = -Infinity;
    for (const candidate of candidates) {
      const candX = x + candidate.dx * stepDistance;
      const candZ = z + candidate.dz * stepDistance;
      const exceeds = Math.abs(candX) > XMAX || Math.abs(candZ) > ZMAX;
      const towardCenter =
        candidate.dx * centerVecX + candidate.dz * centerVecZ;
      const distance = Math.hypot(candX, candZ);
      let score = towardCenter - distance * 0.02;
      if (exceeds) {
        score -= stepDistance * 25;
      }
      if (score > bestScore) {
        bestScore = score;
        best = {
          dx: candidate.dx,
          dz: candidate.dz,
          x: candX,
          z: candZ,
          exceeds
        };
      }
    }
    dx = best.dx;
    dz = best.dz;
    nx = best.exceeds
      ? Math.max(
          -XMAX + CHAIN_CLAMP_MARGIN,
          Math.min(XMAX - CHAIN_CLAMP_MARGIN, best.x)
        )
      : best.x;
    nz = best.exceeds
      ? Math.max(
          -ZMAX + CHAIN_CLAMP_MARGIN,
          Math.min(ZMAX - CHAIN_CLAMP_MARGIN, best.z)
        )
      : best.z;
  }
  const ang = Math.atan2(dz, dx);
  return { nx, nz, rot: ang, dx, dz };
}

/* ---------- Markers for manual placement ---------- */
function clearSelectedHighlight() {
  selectedHighlightMaterials.forEach((child) => {
    if (child?.userData?.__origMaterial) {
      if (
        child.material &&
        child.material !== child.userData.__origMaterial &&
        child.material.dispose
      ) {
        try {
          child.material.dispose();
        } catch {}
      }
      child.material = child.userData.__origMaterial;
      delete child.userData.__origMaterial;
    }
  });
  selectedHighlightMaterials.length = 0;
  const disposables = [selectedHighlight, ...selectedHighlightExtras];
  disposables.forEach((hl) => {
    if (!hl) return;
    if (hl.parent) {
      hl.parent.remove(hl);
    }
    try {
      hl.geometry?.dispose?.();
    } catch {}
    try {
      hl.material?.dispose?.();
    } catch {}
  });
  selectedHighlightExtras.length = 0;
  selectedHighlight = null;
  selectedHighlightHost = null;
}

function applySelectedHighlight(mesh) {
  if (!mesh) {
    return;
  }
  clearSelectedHighlight();

  mesh.traverse((child) => {
    if (!child.isMesh || child.userData?.marker) return;
    const isPip =
      child.material === pipMat || SHARED_DOMINO_MATERIALS.has(child.material);
    if (!child.userData.__origMaterial && !isPip) {
      child.userData.__origMaterial = child.material;
    }
    if (isPip) {
      selectedHighlightMaterials.push(child);
      return;
    }
    const clonedMat = child.material?.clone
      ? child.material.clone()
      : child.material;
    if (clonedMat && clonedMat.color) {
      clonedMat.color = clonedMat.color.clone
        ? clonedMat.color.clone()
        : new THREE.Color(clonedMat.color);
      clonedMat.color.lerp(new THREE.Color('#facc15'), 0.9);
    }
    if (clonedMat && clonedMat.emissive) {
      clonedMat.emissive = clonedMat.emissive.clone
        ? clonedMat.emissive.clone()
        : new THREE.Color(clonedMat.emissive);
      clonedMat.emissive.lerp(new THREE.Color('#fde047'), 0.92);
      clonedMat.emissiveIntensity = Math.max(
        1.05,
        clonedMat.emissiveIntensity ?? 0.6
      );
    }
    child.material = clonedMat;
    selectedHighlightMaterials.push(child);
  });

  const plateGeometry = new THREE.PlaneGeometry(
    DOMINO_LENGTH * 1.08,
    DOMINO_WIDTH * 1.18
  );
  const plate = new THREE.Mesh(
    plateGeometry,
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide
    })
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(0, 0.011, 0);
  plate.renderOrder = 9;
  mesh.add(plate);

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(plateGeometry),
    new THREE.LineBasicMaterial({
      color: '#eab308',
      transparent: true,
      opacity: 0.9,
      linewidth: 2
    })
  );
  outline.rotation.copy(plate.rotation);
  outline.position.copy(plate.position).add(new THREE.Vector3(0, 0.0005, 0));
  outline.renderOrder = 10;
  mesh.add(outline);

  selectedHighlight = plate;
  selectedHighlightExtras.push(outline);
  selectedHighlightHost = mesh;
}

function clearMarkers() {
  if (markers.L) {
    disposeDominoMesh(markers.L);
    markers.L = null;
  }
  if (markers.R) {
    disposeDominoMesh(markers.R);
    markers.R = null;
  }
}
function makeMarker() {
  const marker = new THREE.Group();
  marker.userData.marker = true;

  const bodyGeo = new RoundedBoxGeometry(
    DOMINO_LENGTH,
    DOMINO_WIDTH,
    DOMINO_WIDTH * 0.3,
    6,
    DOMINO_WIDTH * 0.18
  );
  const plateMat = markerMat.clone();
  plateMat.color = markerMat.color.clone();
  plateMat.opacity = 0.68;
  const plate = new THREE.Mesh(bodyGeo, plateMat);
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = CLOTH_TOP + DOMINO_WIDTH * 0.16;
  plate.renderOrder = 10;
  plate.userData.marker = true;
  marker.add(plate);

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(bodyGeo),
    new THREE.LineBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.95,
      linewidth: 2
    })
  );
  outline.rotation.copy(plate.rotation);
  outline.position
    .copy(plate.position)
    .add(new THREE.Vector3(0, DOMINO_WIDTH * 0.02, 0));
  outline.renderOrder = 11;
  marker.add(outline);

  return marker;
}
function showMarkersFor(tile) {
  clearMarkers();
  if (!ends) return;
  const canL = tile.a === ends.L.v || tile.b === ends.L.v,
    canR = tile.a === ends.R.v || tile.b === ends.R.v;
  if (canL) {
    const c = nextCandidate(ends.L);
    const mk = makeMarker();
    mk.position.x = c.nx;
    mk.position.z = c.nz;
    mk.rotation.y = c.rot ?? 0;
    mk.userData = { marker: true, side: -1 };
    piecesG.add(mk);
    markers.L = mk;
  }
  if (canR) {
    const c = nextCandidate(ends.R);
    const mk = makeMarker();
    mk.position.x = c.nx;
    mk.position.z = c.nz;
    mk.rotation.y = c.rot ?? 0;
    mk.userData = { marker: true, side: 1 };
    piecesG.add(mk);
    markers.R = mk;
  }
}

/* ---------- Interactivity ---------- */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function findPickRoot(o) {
  let n = o;
  while (n) {
    if (n.userData && (n.userData.owner !== undefined || n.userData.side === -1 || n.userData.side === 1))
      return n;
    n = n.parent;
  }
  return o;
}
// Raycast only the playable surfaces. Three.js gives decorative lines a
// world-space tolerance of 1, which can reach across the entire phone screen.
// Rack padding is a fallback and must never mask an actual tile or end plate.
function pickDominoTarget(ray, camera, pointer, handMeshes, markers, seat) {
  const faces = [];
  const padding = [];
  function collect(root) {
    if (!root?.visible) return;
    const face = root.isMesh ? root : root.children.find(child =>
      child.isMesh && (child.name === 'dominoBody' || child.userData.marker)
    );
    if (!face?.visible) return;
    face.updateWorldMatrix(true, false);
    faces.push(face);
    const collider = root.children.find(child => child.name === 'touchCollider');
    if (collider?.visible) padding.push(collider);
  }
  for (const mesh of handMeshes) {
    if (mesh.userData.owner === seat) collect(mesh);
  }
  collect(markers.L);
  collect(markers.R);
  camera.updateWorldMatrix(true, false);
  ray.setFromCamera(pointer, camera);
  let hit = ray.intersectObjects(faces, false)[0];
  if (!hit && padding.length) {
    for (const mesh of padding) mesh.updateWorldMatrix(false, false);
    hit = ray.intersectObjects(padding, false)[0];
  }
  return hit ? findPickRoot(hit.object) : null;
}

function clearDominoSelection() {
  selectedTile = null;
  clearSelectedHighlight();
  clearMarkers();
  refreshTurnControls();
}

function humanPickTile(obj) {
  const tile = obj.userData.tile;
  const { L, R } = validSidesFor(tile);
  if (selectedTile === tile || (!L && !R)) {
    clearDominoSelection();
    if (!L && !R) setStatus('Match either end of the chain');
    return;
  }
  selectedTile = tile;
  applySelectedHighlight(obj);
  showMarkersFor(tile);
  refreshTurnControls();
}

function playDominoEnd(side) {
  if (dominoTurnAction() !== 'play' || !selectedTile || (side !== -1 && side !== 1)) return;
  const hand = players[human].hand;
  const index = hand.indexOf(selectedTile);
  if (index < 0 || !validSidesFor(selectedTile)[side < 0 ? 'L' : 'R']) return;
  const [picked] = hand.splice(index, 1);
  const placement = placeOnBoard(picked, side, { animate: true });
  if (!placement.success) {
    hand.splice(index, 0, picked);
    renderHands();
    showMarkersFor(picked);
    refreshTurnControls();
    return;
  }
  selectedTile = null;
  clearMarkers();
  runDominoCharacterAction(human, 'PLAY');
  emitDominoOnlineState('play');
  renderHands();
  scheduleTurnAdvanceAfterPlacement(placement.segment);
  refreshTurnControls();
  setStatus('Playing ' + picked.a + ' – ' + picked.b);
}

rackChoice?.addEventListener('change', () => {
  if (dominoTurnAction() !== 'play') return;
  if (!rackChoice.value) return clearDominoSelection();
  const tile = players[human].hand.find(t => tileKey(t) === rackChoice.value);
  if (tile?.mesh && selectedTile !== tile) humanPickTile(tile.mesh);
}, { signal: listenerSignal });

for (const button of endButtons) {
  button?.addEventListener('click', () => {
    if (button.disabled || button.hidden || !selectedTile) return;
    const side = Number(button.dataset.side);
    if (side === 0) clearDominoSelection();
    else playDominoEnd(side);
  }, { signal: listenerSignal });
}

function getDominoPointerTarget(event) {
  if (dominoTurnAction() !== 'play') return null;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
  if (Math.abs(x) > 1 || Math.abs(y) > 1) return null;
  pointer.set(x, y);
  return pickDominoTarget(raycaster, camera, pointer, activeHandMeshes, markers, human);
}

// Never commit a move on pointerdown. A contact may turn into a camera
// drag, a pinch or a cancelled gesture. Check the object again on release.
function bindDominoGestures(canvas, pick, commit, look, zoom, signal) {
  const win = canvas.ownerDocument?.defaultView;
  const contacts = new Map();
  let tap = null;
  let pinching = false;
  function down(e) {
    if (e.button !== 0 || contacts.has(e.pointerId)) return;
    if (!contacts.size && e.isPrimary === false) return;
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Detached WebViews cannot acquire capture. Ignore the orphaned touch.
      return;
    }
    const point = { x: e.clientX, y: e.clientY };
    contacts.set(e.pointerId, point);
    pinching = contacts.size > 1;
    tap = pinching ? null : { ...point, id: e.pointerId, target: pick(e) };
  }
  function near(e) {
    return tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= 9;
  }
  function move(e) {
    const point = contacts.get(e.pointerId);
    if (!point || near(e)) return;
    tap = null;
    const dx = e.clientX - point.x, dy = e.clientY - point.y;
    point.x = e.clientX;
    point.y = e.clientY;
    if (!pinching && contacts.size === 1) look(dx, dy);
    if (contacts.size === 2) {
      const [a, b] = contacts.values();
      const other = point === a ? b : a;
      const x = point.x - other.x, y = point.y - other.y;
      zoom(Math.hypot(x, y) - Math.hypot(x - dx, y - dy));
    }
  }
  function release(id) {
    contacts.delete(id);
    if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
  }
  function reset() {
    tap = null;
    pinching = false;
    for (const id of contacts.keys()) release(id);
  }
  function end(e) {
    if (!contacts.has(e.pointerId)) return;
    if (e.type !== 'pointerup') return reset();
    const target = near(e) && tap.target;
    tap = null;
    release(e.pointerId);
    if (target && pick(e) === target) commit(target);
  }
  for (const [type, handler] of Object.entries({
    pointerdown: down, pointermove: move, pointerup: end, pointercancel: end,
    lostpointercapture: end, webglcontextlost: reset
  })) canvas.addEventListener(type, handler, { signal });
  // A release outside the canvas can still reach the window without capture.
  const outside = e => {
    if (e.target !== canvas && contacts.has(e.pointerId)) reset();
  };
  win?.addEventListener('pointerup', outside, { capture: true, signal });
  win?.addEventListener('pointercancel', outside, { capture: true, signal });
  win?.addEventListener('blur', reset, { signal });
  signal.addEventListener('abort', reset, { once: true });
  reset.hasContacts = () => contacts.size > 0;
  return reset;
}

const resetDominoGesture = bindDominoGestures(
  renderer.domElement, getDominoPointerTarget,
  obj => {
    if (obj.userData.owner === human) humanPickTile(obj);
    else if (obj.userData.marker) playDominoEnd(obj.userData.side);
  },
  handleCameraLookDrag,
  delta => {
    if (cameraViewMode === VIEW_MODES.threeD) applyThreeDZoomFromPinch(delta);
    else applyTopDownZoomFromPinch(delta);
  },
  listenerSignal
);
hasDominoPointerContact = resetDominoGesture.hasContacts;

function drawDominoHand() {
  if (dominoTurnAction() !== 'draw') return;
  const hand = players[human].hand;
  const initialCount = hand.length;
  while (boneyard.length) {
    const startWorld = getBoneyardTopWorld();
    const tile = drawTileFromStock();
    if (!tile) break;
    hand.push(tile);
    spawnDrawAnimation(startWorld, human);
    const { L, R } = validSidesFor(tile);
    if (L || R) break;
  }
  if (hand.length === initialCount) return;
  clearMarkers();
  selectedTile = null;
  renderHands();
  SFX.drawTile();
  setStatus('Drawing · ' + (hand.length - initialCount));
  refreshTurnControls();
  emitDominoOnlineState('draw');
}

function passDominoHand() {
  if (dominoTurnAction() !== 'pass') return;
  clearMarkers();
  selectedTile = null;
  SFX.pass();
  schedulePassTurnAdvance(human);
  setStatus('Passing this turn');
}
btnDraw?.addEventListener('click', drawDominoHand, { signal: listenerSignal });
btnPass?.addEventListener('click', passDominoHand, { signal: listenerSignal });

function stripRuntimeTile(tile) {
  const clean = canonTile(tile) || tile;
  if (!clean || typeof clean.a !== 'number' || typeof clean.b !== 'number') return null;
  return { a: clean.a, b: clean.b };
}

function serializeDominoSegment(segment) {
  if (!segment?.tile) return null;
  const tile = stripRuntimeTile(segment.tile);
  if (!tile) return null;
  return {
    tile,
    x: Number(segment.x) || 0,
    z: Number(segment.z) || 0,
    rot: Number(segment.rot) || 0,
    double: Boolean(segment.double)
  };
}

function buildDominoOnlineState() {
  return {
    seq: ++dominoOnlineStateSeq,
    players: players.map((player, idx) => ({
      id: player?.id ?? idx,
      hand: Array.isArray(player?.hand) ? player.hand.map(stripRuntimeTile).filter(Boolean) : []
    })),
    boneyard: Array.isArray(boneyard) ? boneyard.map(stripRuntimeTile).filter(Boolean) : [],
    chain: Array.isArray(chain) ? chain.map(serializeDominoSegment).filter(Boolean) : [],
    ends,
    current,
    humanCount: N,
    gameFinished,
    winnerIndex,
    revealAllHands,
    racePenaltyTotals,
    raceDisqualifiedPlayers,
    raceRoundNumber,
    lastHandWinnerIndex
  };
}

function emitDominoOnlineState(action = 'sync') {
  if (!DOMINO_ONLINE_MODE || dominoApplyingRemoteState || !DOMINO_ONLINE_SOCKET || !DOMINO_ONLINE_TABLE_ID) {
    return;
  }
  DOMINO_ONLINE_SOCKET.emit('dominoRoyalState', {
    tableId: DOMINO_ONLINE_TABLE_ID,
    action: { type: action, accountId: DOMINO_ONLINE_ACCOUNT_ID, seat: human },
    state: buildDominoOnlineState()
  });
}

function hydrateRuntimeTile(tile) {
  const clean = stripRuntimeTile(tile);
  return clean ? { ...clean } : null;
}

// A single authoritative append can reuse the exact outgoing hand tile.
// Never replay a local echo, a repeated snapshot or a multi-move resync.
function takeIncomingDominoPlay(incoming) {
  if (!dominoOnlineHasState || !Array.isArray(incoming) || incoming.length !== chain.length + 1) return;
  if (chain.some((part, i) => tileKey(part.tile) !== tileKey(incoming[i]?.tile))) return;
  const key = tileKey(incoming[incoming.length - 1]?.tile);
  if (!key) return;
  const seat = players.findIndex(player => player.hand.some(tile => tileKey(tile) === key));
  if (seat < 0 || seat === human) return;
  const tile = players[seat].hand.find(tile => tileKey(tile) === key);
  if (tile?.mesh) return { sourceSeat: seat, mesh: takeTileMeshForAnimation(tile) };
}

function applyDominoOnlineState(remoteState = {}) {
  if (!remoteState || typeof remoteState !== 'object') return;
  const incomingSeq = Number(remoteState.seq) || 0;
  if (incomingSeq && incomingSeq < dominoOnlineStateSeq) return;
  const incoming = remoteState.chain;
  const outgoing = takeIncomingDominoPlay(incoming);
  dominoApplyingRemoteState = true;
  dominoOnlineStateSeq = Math.max(dominoOnlineStateSeq, incomingSeq);
  clearMarkers();
  clearSelectedHighlight();
  clearExistingDominoMeshes();
  selectedTile = null;
  N = Math.max(2, Math.min(4, Number(remoteState.humanCount) || N || 4));
  players = Array.from({ length: N }, (_, idx) => {
    const source = Array.isArray(remoteState.players) ? remoteState.players[idx] : null;
    return {
      id: source?.id ?? idx,
      hand: Array.isArray(source?.hand) ? source.hand.map(hydrateRuntimeTile).filter(Boolean) : []
    };
  });
  boneyard = Array.isArray(remoteState.boneyard) ? remoteState.boneyard.map(hydrateRuntimeTile).filter(Boolean) : [];
  chain = Array.isArray(remoteState.chain)
    ? remoteState.chain.map((segment) => ({
        tile: hydrateRuntimeTile(segment.tile),
        x: Number(segment.x) || 0,
        z: Number(segment.z) || 0,
        rot: Number(segment.rot) || 0,
        double: Boolean(segment.double)
      })).filter((segment) => segment.tile)
    : [];
  usedTileKeys.clear();
  chain.forEach((segment) => usedTileKeys.add(tileKey(segment.tile)));
  ends = remoteState.ends || null;
  current = Number.isInteger(remoteState.current) ? remoteState.current : current;
  gameFinished = Boolean(remoteState.gameFinished);
  winnerIndex = Number.isInteger(remoteState.winnerIndex) ? remoteState.winnerIndex : null;
  revealAllHands = Boolean(remoteState.revealAllHands);
  racePenaltyTotals = Array.isArray(remoteState.racePenaltyTotals) ? remoteState.racePenaltyTotals : racePenaltyTotals;
  raceDisqualifiedPlayers = Array.isArray(remoteState.raceDisqualifiedPlayers) ? remoteState.raceDisqualifiedPlayers : raceDisqualifiedPlayers;
  raceRoundNumber = Number(remoteState.raceRoundNumber) || raceRoundNumber;
  lastHandWinnerIndex = Number.isInteger(remoteState.lastHandWinnerIndex) ? remoteState.lastHandWinnerIndex : null;
  dominoOnlineHasState = true;
  refreshSeatAvatars();
  rebuildDominoCharactersForChairs();
  renderBoneyardStack();
  renderHands();
  if (outgoing) {
    const segment = chain[chain.length - 1];
    if (segment && chain.length === incoming.length) {
      segment.animating = true;
      spawnPlacementAnimation(segment.tile, segment, outgoing);
    } else disposeDominoMesh(outgoing.mesh);
  }
  renderChain();
  updateInteractivity();
  if (gameFinished) {
    showWinnerOverlay({ winner: winnerIndex, reason: winnerIndex === human ? 'You won!' : 'Online match finished' });
  }
  dominoApplyingRemoteState = false;
}

function connectDominoOnlineTable() {
  if (!DOMINO_ONLINE_MODE || !DOMINO_ONLINE_SOCKET || !DOMINO_ONLINE_TABLE_ID) return;
  DOMINO_ONLINE_SOCKET.emit('joinDominoRoyalTable', {
    tableId: DOMINO_ONLINE_TABLE_ID,
    accountId: DOMINO_ONLINE_ACCOUNT_ID
  });
  if (dominoOnlineStateHandler) {
    DOMINO_ONLINE_SOCKET.off?.('dominoRoyalState', dominoOnlineStateHandler);
  }
  dominoOnlineStateHandler = ({ tableId, state } = {}) => {
    if (tableId !== DOMINO_ONLINE_TABLE_ID || !state) return;
    applyDominoOnlineState(state);
  };
  DOMINO_ONLINE_SOCKET.on('dominoRoyalState', dominoOnlineStateHandler);
  DOMINO_ONLINE_SOCKET.emit('dominoRoyalSyncRequest', { tableId: DOMINO_ONLINE_TABLE_ID });
}

async function bootstrapDominoRoyal() {
  try {
    await loadHumanProfileFromApi();
    if (DOMINO_ONLINE_MODE) {
      connectDominoOnlineTable();
      if (human === 0) {
        startGame();
        refreshTurnControls();
      } else {
        players = Array.from({ length: N }, (_, i) => ({ id: i, hand: [] }));
        refreshSeatAvatars();
        rebuildDominoCharactersForChairs();
        renderHands();
        renderChain();
        setStatus('Waiting for host sync…');
        refreshTurnControls();
      }
    } else {
      startGame();
      refreshTurnControls();
    }
  } catch (error) {
    console.error('Domino Royal failed to start', error);
    revealStatus('Unable to start match. Please reload.');
    setControlEnabled(false);
  }
}

bootstrapDominoRoyal().catch((error) => {
  console.error('Domino Royal bootstrap failed', error);
  revealStatus('Unable to start match. Please reload.');
  setControlEnabled(false);
});

function blockedAndWinner() {
  if (!ends) return null;
  const nobodyCan = players.every((p) => !canPlayAny(p.hand));
  if (nobodyCan && boneyard.length === 0) {
    let best = Infinity,
      win = -1;
    players.forEach((p, pi) => {
      const s = pipSum(p.hand);
      if (s < best) {
        best = s;
        win = pi;
      }
    });
    return {
      blocked: true,
      winner: win,
      reason: `Blocked. Lowest hand = Player ${win + 1} (${best})`
    };
  }
  return null;
}

function scheduleCpuPlay(delay = CPU_PLAY_DELAY) {
  if (DOMINO_ONLINE_MODE) return;
  if (cpuMoveTimeout) {
    clearTimeout(cpuMoveTimeout);
    cpuMoveTimeout = null;
  }
  if (gameFinished) {
    return;
  }
  const safeDelay = Math.max(
    0,
    Number.isFinite(delay) ? delay : CPU_PLAY_DELAY
  );
  cpuMoveTimeout = setTimeout(() => {
    cpuMoveTimeout = null;
    if (!gameFinished) {
      cpuPlay();
    }
  }, safeDelay);
}

function scheduleTurnAdvanceAfterPlacement(segment, delayMs = TURN_ADVANCE_AFTER_PLACEMENT_MS) {
  setControlEnabled(false);
  queueDominoCameraFocus(segment);
  if (pendingTurnAdvanceTimeout) {
    clearTimeout(pendingTurnAdvanceTimeout);
    pendingTurnAdvanceTimeout = null;
  }
  const safeDelay = Math.max(0, Number.isFinite(delayMs) ? delayMs : TURN_ADVANCE_AFTER_PLACEMENT_MS);
  pendingTurnAdvanceTimeout = setTimeout(() => {
    pendingTurnAdvanceTimeout = null;
    if (!gameFinished) {
      nextTurn();
      emitDominoOnlineState('turn-advance');
    }
  }, safeDelay);
}

function finishGame({ winner = null, reason = '', revealAll = false } = {}) {
  if (gameFinished) {
    return;
  }
  gameFinished = true;
  venue.cheer();
  winnerIndex = Number.isInteger(winner) ? winner : null;
  revealAllHands = !!revealAll;
  if (cpuMoveTimeout) {
    clearTimeout(cpuMoveTimeout);
    cpuMoveTimeout = null;
  }
  if (pendingTurnAdvanceTimeout) {
    clearTimeout(pendingTurnAdvanceTimeout);
    pendingTurnAdvanceTimeout = null;
  }
  if (
    revealAllHands === false &&
    Number.isInteger(winnerIndex) &&
    winnerIndex >= 0
  ) {
    showWinnerHighlight(winnerIndex);
  } else if (revealAllHands) {
    if (Number.isInteger(winnerIndex) && winnerIndex >= 0) {
      showWinnerHighlight(winnerIndex);
    } else {
      clearWinnerHighlight();
    }
  } else {
    clearWinnerHighlight();
  }
  clearMarkers();
  selectedTile = null;
  clearSelectedHighlight();
  renderHands();
  renderChain();
  if (reason) {
    setStatus(reason);
  } else if (winnerIndex !== null) {
    setStatus(
      winnerIndex === human ? 'You won!' : `Player ${winnerIndex + 1} won!`
    );
  } else {
    setStatus('Game over');
  }

  if (winnerIndex !== null) {
    SFX.win();
  } else {
    SFX.drawGame();
  }
  showWinnerOverlay({ winner: winnerIndex, reason });
  emitDominoOnlineState('finish');
}


function finishPointsRaceHand({ winner = null, reason = '' } = {}) {
  const handScores = players.map((p) => pipSum(p.hand));
  racePenaltyTotals = handScores.map(
    (score, idx) =>
      (Number.isFinite(racePenaltyTotals[idx]) ? racePenaltyTotals[idx] : 0) + score
  );
  lastHandWinnerIndex = Number.isInteger(winner) ? winner : null;
  raceDisqualifiedPlayers = racePenaltyTotals.map(
    (total) => total >= raceTargetPoints
  );
  const eliminated = raceDisqualifiedPlayers
    .map((isOut, idx) => (isOut ? idx : -1))
    .filter((idx) => idx >= 0);

  if (!eliminated.length) {
    const nextRound = raceRoundNumber + 1;
    const roundSummary = handScores
      .map((score, idx) => `P${idx + 1}: +${score} (${racePenaltyTotals[idx]})`)
      .join(' • ');
    setStatus(
      `Round ${raceRoundNumber} over. ${roundSummary}. Round ${nextRound} starts…`
    );
    gameFinished = true;
    revealAllHands = true;
    renderHands();
    renderChain();
    updateLeaderboardCard();
    setTimeout(() => {
      raceRoundNumber = nextRound;
      startGame({ resetRace: false });
    }, 1800);
    return;
  }

  const dqLabel = eliminated.map((idx) => `Player ${idx + 1}`).join(', ');
  finishGame({
    winner,
    revealAll: true,
    reason:
      reason ||
      `${dqLabel} reached ${raceTargetPoints} points and is disqualified. Lowest points wins.`
  });
}

function concludeHand({ winner = null, reason = '', revealAll = false } = {}) {
  if (isPointsRace) {
    finishPointsRaceHand({ winner, reason });
    return;
  }
  finishGame({ winner, reason, revealAll });
}

function checkForBlockedGame() {
  if (gameFinished) {
    return true;
  }
  const blk = blockedAndWinner();
  if (blk) {
    concludeHand({ winner: blk.winner, reason: blk.reason, revealAll: true });
    return true;
  }
  return false;
}

function updateInteractivity() {
  refreshTurnControls();
  if (gameFinished) {
    renderHands();
    renderChain();
    return;
  }
  if (current !== human) setStatus(`Turn · Player ${current + 1}`);
  else if (drawAnimations.length) setStatus('Dealing…');
  clearAllPassBubbles();
  renderHands();
  renderChain();
}
function nextTurn() {
  if (gameFinished) {
    return;
  }
  const player = players[current];
  if (player && player.hand.length === 0) {
    concludeHand({
      winner: current,
      reason: current === human ? 'You won!' : `Player ${current + 1} won!`
    });
    return;
  }
  if (checkForBlockedGame()) {
    return;
  }
  current = (current - 1 + N) % N;
  if (checkForBlockedGame()) {
    return;
  }
  updateInteractivity();
  if (gameFinished) {
    return;
  }
  emitDominoOnlineState('turn');
  if (!DOMINO_ONLINE_MODE && current !== human) {
    scheduleCpuPlay();
  }
}
function cpuPlay() {
  if (drawAnimations.length || placementAnimations.length) {
    scheduleCpuPlay(90);
    return;
  }
  if (gameFinished) {
    return;
  }
  const player = players[current];
  if (!player) {
    nextTurn();
    return;
  }

  const moves = enumerateMoves(player.hand).map((move) => ({
    ...move,
    score: scoreMove(player, move)
  }));
  moves.sort((a, b) => b.score - a.score);

  if (!moves.length) {
    const drew = cpuDrawUntilPlayable(player);
    if (drew) {
      renderHands();
      SFX.drawTile();
      if (canPlayAny(player.hand)) {
        scheduleCpuPlay();
      } else {
        SFX.pass();
        schedulePassTurnAdvance(current);
      }
    } else {
      SFX.pass();
      schedulePassTurnAdvance(current);
    }
    return;
  }

  for (const move of moves) {
    const tile = player.hand[move.index];
    if (!tile) continue;
    const picked = player.hand.splice(move.index, 1)[0];
    const placement = placeOnBoard(picked, move.side, { animate: true });
    if (placement.success) {
      runDominoCharacterAction(current, 'PLAY');
      renderHands();
      if (player.hand.length === 0) {
        concludeHand({
          winner: current,
          reason: current === human ? 'You won!' : `Player ${current + 1} won!`
        });
        return;
      }
      scheduleTurnAdvanceAfterPlacement(placement.segment);
      return;
    }
    player.hand.splice(move.index, 0, picked);
  }

  // Fallback: if all scored moves failed (shouldn't happen) just draw or pass
  const drew = cpuDrawUntilPlayable(player);
  if (drew) {
    renderHands();
    SFX.drawTile();
    if (canPlayAny(player.hand)) {
      scheduleCpuPlay();
    } else {
      SFX.pass();
      schedulePassTurnAdvance(current);
    }
  } else {
    SFX.pass();
    schedulePassTurnAdvance(current);
  }
}

/* ---------- Quick actions: gift ---------- */
const NFT_GIFTS = [
  { id: 'fireworks', name: 'Fireworks', icon: '🎆', price: 200, tier: 1 },
  { id: 'laugh_bomb', name: 'Laugh Bomb', icon: '😂', price: 300, tier: 1 },
  { id: 'pizza_slice', name: 'Pizza Slice', icon: '🍕', price: 500, tier: 1 },
  { id: 'coffee_boost', name: 'Coffee Boost', icon: '☕', price: 750, tier: 1 },
  { id: 'baby_chick', name: 'Baby Chick', icon: '🐣', price: 1000, tier: 1 },
  { id: 'poop', name: 'Poop', icon: '💩', price: 1200, tier: 2 },
  {
    id: 'speed_racer',
    name: 'Speed Racer',
    icon: '/assets/icons/futuristic_racing_car.webp',
    price: 1800,
    tier: 2
  },
  { id: 'bullseye', name: 'Bullseye', icon: '🎯', price: 3000, tier: 2 },
  { id: 'magic_trick', name: 'Magic Trick', icon: '🎩', price: 5000, tier: 2 },
  {
    id: 'surprise_box',
    name: 'Surprise Box',
    icon: '🎁',
    price: 8000,
    tier: 2
  },
  {
    id: 'dragon_burst',
    name: 'Dragon Burst',
    icon: '🐉',
    price: 20000,
    tier: 3
  },
  {
    id: 'rocket_blast',
    name: 'Rocket Blast',
    icon: '🚀',
    price: 35000,
    tier: 3
  },
  { id: 'royal_crown', name: 'Royal Crown', icon: '👑', price: 90000, tier: 3 },
  { id: 'alien_visit', name: 'Alien Visit', icon: '🛸', price: 150000, tier: 3 }
];
const GIFT_SOUNDS = {
  fireworks: '/assets/sounds/fireworks-29629.mp3',
  laugh_bomb: '/assets/sounds/080998_bullet-hit-39870.mp3',
  pizza_slice: '/assets/sounds/life_is_beautiful_italiano-108264.mp3',
  coffee_boost: '/assets/sounds/drinking-coffee-214463.mp3',
  baby_chick: '/assets/sounds/bebek-220068.mp3',
  speed_racer: '/assets/sounds/race-care-151963.mp3',
  bullseye: '/assets/sounds/080998_bullet-hit-39870.mp3',
  magic_trick:
    '/assets/sounds/ah-good-morning-sir-would-you-like-a-cup-of-tea-26151.mp3',
  surprise_box: '/assets/sounds/082229_pinkie-pie-39surprise39wav-86428.mp3',
  poop: '/assets/sounds/fart-5-228245.mp3',
  dragon_burst: '/assets/sounds/snake-hissing-high-quality-240154.mp3',
  rocket_blast: '/assets/sounds/launch-85216.mp3',
  royal_crown: '/assets/sounds/king-conversation-48272.mp3',
  alien_visit: '/assets/sounds/ufo-sound-effect-240256.mp3'
};
let selectedGift = NFT_GIFTS[0];
let selectedGiftTarget = 0;

function toggleModal(modal, open = true) {
  if (!modal) return;
  modal.classList.toggle('active', open);
  modal.setAttribute('aria-hidden', String(!open));
}

function updateQuickActionMute() {
  if (!muteIcon) return;
  const muted = !isSoundEnabled();
  muteIcon.textContent = muted ? '🔇' : '🔊';
  if (muteLabel) {
    muteLabel.textContent = muted ? 'Unmute' : 'Mute';
  }
  if (muteButton) {
    const label = muted ? 'Unmute' : 'Mute';
    muteButton.setAttribute('aria-label', label);
    muteButton.setAttribute('title', label);
  }
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2800);
}

function playEffectSound(url, { delay = 0, maxDuration } = {}) {
  if (!isSoundEnabled() || !url) return;
  const gain = getSoundGainMultiplier();
  if (gain <= 0) return;
  const audio = new Audio(url);
  audio.volume = Math.min(1, 0.7 * gain);
  const play = () => audio.play().catch(() => {});
  if (delay) {
    setTimeout(play, delay);
  } else {
    play();
  }
  if (maxDuration) {
    setTimeout(() => audio.pause(), maxDuration);
  }
}

function createAvatarNode(source) {
  if (
    typeof source === 'string' &&
    (source.startsWith('/') ||
      source.startsWith('http') ||
      source.startsWith('data:'))
  ) {
    const img = document.createElement('img');
    img.src = source;
    img.alt = '';
    img.className = 'avatar';
    return img;
  }
  const span = document.createElement('span');
  span.className = 'avatar';
  span.textContent = source || DEFAULT_AVATAR_EMOJI;
  return span;
}


const passBubbleTimers = new Map();

function clearPassBubble(seatIndex) {
  const timer = passBubbleTimers.get(seatIndex);
  if (timer) {
    clearTimeout(timer);
    passBubbleTimers.delete(seatIndex);
  }
  const bubble = document.querySelector(`[data-pass-bubble="${seatIndex}"]`);
  bubble?.remove?.();
}

function clearAllPassBubbles() {
  passBubbleTimers.forEach((timer) => clearTimeout(timer));
  passBubbleTimers.clear();
  document
    .querySelectorAll('[data-pass-bubble]')
    .forEach((node) => node?.remove?.());
}

function showPassBubble(seatIndex = current) {
  clearPassBubble(seatIndex);
  const bubble = document.createElement('div');
  bubble.dataset.passBubble = String(seatIndex);
  bubble.textContent = 'PASS';
  bubble.style.position = 'fixed';
  bubble.style.zIndex = '9999';
  bubble.style.pointerEvents = 'none';
  bubble.style.padding = '0.2rem 0.5rem';
  bubble.style.borderRadius = '999px';
  bubble.style.background =
    'linear-gradient(145deg, rgba(220, 38, 38, 0.98), rgba(153, 27, 27, 0.96))';
  bubble.style.color = '#fff1f2';
  bubble.style.border = '1px solid rgba(254, 205, 211, 0.95)';
  bubble.style.boxShadow =
    '0 12px 28px rgba(127, 29, 29, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25)';
  bubble.style.textShadow = '0 2px 6px rgba(69, 10, 10, 0.86)';
  bubble.style.fontFamily = 'Inter, system-ui, sans-serif';
  bubble.style.fontSize = '0.92rem';
  bubble.style.fontWeight = '900';
  bubble.style.letterSpacing = '0.16em';
  bubble.style.backdropFilter = 'blur(3px)';
  bubble.style.transform = 'translate(-50%, -100%)';
  bubble.style.opacity = '0';
  bubble.style.transition =
    'transform 620ms cubic-bezier(0.16, 1, 0.3, 1), opacity 620ms ease-out';
  document.body.appendChild(bubble);
  const badge = seatBadges[seatIndex];
  if (badge) {
    const rect = badge.getBoundingClientRect();
    bubble.style.left = `${rect.left + rect.width * 0.5}px`;
    bubble.style.top = `${rect.top - 8}px`;
  } else {
    bubble.style.left = '50vw';
    bubble.style.top = '16vh';
  }
  requestAnimationFrame(() => {
    bubble.style.opacity = '1';
    bubble.style.transform = 'translate(-50%, -130%) scale(1.08)';
  });
  setTimeout(() => {
    bubble.style.opacity = '0';
    bubble.style.transform = 'translate(-50%, -178%) scale(0.94)';
  }, 880);
  const timeout = setTimeout(() => {
    clearPassBubble(seatIndex);
  }, 1600);
  passBubbleTimers.set(seatIndex, timeout);
}

function schedulePassTurnAdvance(
  playerIndex = current,
  delayMs = PASS_TURN_ADVANCE_DELAY_MS
) {
  setControlEnabled(false);
  runDominoCharacterAction(playerIndex, 'PASS');
  showPassBubble(playerIndex);
  if (pendingTurnAdvanceTimeout) {
    clearTimeout(pendingTurnAdvanceTimeout);
    pendingTurnAdvanceTimeout = null;
  }
  const safeDelay = Math.max(
    0,
    Number.isFinite(delayMs) ? delayMs : PASS_TURN_ADVANCE_DELAY_MS
  );
  pendingTurnAdvanceTimeout = setTimeout(() => {
    pendingTurnAdvanceTimeout = null;
    if (!gameFinished) {
      nextTurn();
      emitDominoOnlineState('pass');
    }
  }, safeDelay);
}

function animateGift(fromIndex, toIndex, gift) {
  const icon =
    typeof gift.icon === 'string' &&
    gift.icon.match(/\.(png|jpg|jpeg|webp|svg)$/)
      ? Object.assign(document.createElement('img'), { src: gift.icon })
      : Object.assign(document.createElement('div'), {
          textContent: gift.icon
        });
  icon.style.position = 'fixed';
  icon.style.left = '0';
  icon.style.top = '0';
  icon.style.pointerEvents = 'none';
  icon.style.width = '24px';
  icon.style.height = '24px';
  icon.style.fontSize = '24px';
  icon.style.zIndex = '9999';
  document.body.appendChild(icon);
  const start = seatBadges[fromIndex]?.getBoundingClientRect();
  const end = seatBadges[toIndex]?.getBoundingClientRect();
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const startX = start ? start.left + start.width / 2 : 24;
  const startY = start ? start.top + start.height / 2 : window.innerHeight - 80;
  const endX = end ? end.left + end.width / 2 : window.innerWidth - 24;
  const endY = end ? end.top + end.height / 2 : window.innerHeight / 2;
  const animation = icon.animate(
    [
      { transform: `translate(${startX}px, ${startY}px) scale(1)` },
      { transform: `translate(${cx}px, ${cy}px) scale(3)`, offset: 0.5 },
      { transform: `translate(${endX}px, ${endY}px) scale(1)` }
    ],
    { duration: 3500, easing: 'linear' }
  );
  animation.onfinish = () => icon.remove();
}

function populateGiftPlayers() {
  if (!giftPlayersEl) return;
  giftPlayersEl.replaceChildren();
  const avatars = buildSeatAvatarSources(N);
  const names = getSeatUsernames(N);
  avatars.forEach((avatar, idx) => {
    const button = document.createElement('button');
    button.type = 'button';
    if (idx === selectedGiftTarget) {
      button.classList.add('active');
    }
    button.appendChild(createAvatarNode(avatar));
    const label = document.createElement('span');
    label.textContent = names[idx] || `Player ${idx + 1}`;
    button.appendChild(label);
    button.addEventListener('click', () => {
      selectedGiftTarget = idx;
      populateGiftPlayers();
    });
    giftPlayersEl.appendChild(button);
  });
}

function populateGiftTiers() {
  if (!giftTiersEl) return;
  giftTiersEl.replaceChildren();
  [1, 2, 3].forEach((tier) => {
    const tierWrap = document.createElement('div');
    tierWrap.className = 'gift-tier';
    const heading = document.createElement('h4');
    heading.textContent = `Tier ${tier}`;
    tierWrap.appendChild(heading);
    const grid = document.createElement('div');
    grid.className = 'gift-grid';
    NFT_GIFTS.filter((gift) => gift.tier === tier).forEach((gift) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'gift-button';
      if (gift.id === selectedGift.id) {
        button.classList.add('active');
      }
      const icon = createAvatarNode(gift.icon);
      icon.classList.add('gift-icon');
      icon.style.width = '1rem';
      icon.style.height = '1rem';
      button.appendChild(icon);
      const label = document.createElement('span');
      label.textContent = gift.price;
      button.appendChild(label);
      button.addEventListener('click', () => {
        selectedGift = gift;
        updateGiftCost();
        populateGiftTiers();
      });
      grid.appendChild(button);
    });
    tierWrap.appendChild(grid);
    giftTiersEl.appendChild(tierWrap);
  });
}

function updateGiftCost() {
  const costEl = document.getElementById('giftCost');
  if (costEl) {
    costEl.textContent = selectedGift?.price ?? 0;
  }
}

function openGiftModal() {
  populateGiftPlayers();
  populateGiftTiers();
  updateGiftCost();
  toggleModal(giftModal, true);
}

updateQuickActionMute();

/* ---------- Rules panel handlers ---------- */
if (btnRules && panelRules) {
  btnRules.addEventListener('click', () => {
    panelRules.style.display = 'flex';
  });
}
if (closeRules && panelRules) {
  closeRules.addEventListener('click', () => {
    panelRules.style.display = 'none';
  });
}
if (panelRules) {
  panelRules.addEventListener('click', (e) => {
    if (e.target === panelRules) panelRules.style.display = 'none';
  });
}
if (quickActions) {
  quickActions.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'gift') {
      openGiftModal();
    }
  });
}
if (muteButton) {
  muteButton.addEventListener('click', () => {
    setFeedbackSettings({ sound: !feedbackSettings.sound });
  });
}
if (giftModal) {
  giftModal.addEventListener('click', (event) => {
    if (event.target === giftModal) toggleModal(giftModal, false);
  });
}
if (giftClose) {
  giftClose.addEventListener('click', () => toggleModal(giftModal, false));
}
if (giftSend) {
  giftSend.addEventListener('click', () => {
    const recipient = selectedGiftTarget;
    toggleModal(giftModal, false);
    animateGift(human, recipient, selectedGift);
    playEffectSound(GIFT_SOUNDS[selectedGift.id], {
      delay: selectedGift.id === 'bullseye' ? 2500 : 0
    });
    showToast(
      `Sent ${selectedGift.name} to ${getSeatUsernames(N)[recipient] || `Player ${recipient + 1}`}`
    );
  });
}
if (viewToggle) {
  viewToggle.addEventListener('click', toggleCameraViewMode);
}
updateViewToggleLabel();

/* ---------- Mini tests (console) ---------- */
console.assert(
  document.getElementById('draw') && document.getElementById('pass'),
  'UI buttons exist'
);
(() => {
  const s = genSet();
  const key = (t) => `${t.a},${t.b}`;
  const uniq = new Set(s.map(key));
  console.assert(s.length === 28 && uniq.size === 28, 'double-six: 28 unique');
  console.assert(
    s.some((t) => t.a === 0 && t.b === 0) &&
      s.some((t) => t.a === 6 && t.b === 6),
    'set contains 00 and 66'
  );
  console.assert(
    s.every((t) => t.a >= 0 && t.b >= 0 && t.a <= 6 && t.b <= 6 && t.a <= t.b),
    'values in range and sorted'
  );
})();
(() => {
  const ct1 = canonTile({ a: 6, b: 2 });
  const ct2 = canonTile({ a: 2, b: 6 });
  console.assert(
    ct1.a === 2 && ct1.b === 6 && ct2.a === 2 && ct2.b === 6,
    'canonTile symmetric and idempotent'
  );
})();
(() => {
  const bad1 = canonTile({ a: -1, b: 3 });
  const bad2 = canonTile({ a: 9, b: 1 });
  console.assert(
    bad1 === null && bad2 === null,
    'canonTile rejects out-of-range values'
  );
})();
(() => {
  const m = makeDomino(6, 6, { flat: true, faceUp: true });
  let rings = 0;
  m.traverse(child => { if (child.geometry?.type === 'RingGeometry') rings++; });
  console.assert(rings === 12, 'double six has twelve pip rings');
  disposeDominoMesh(m);
})();
(() => {
  const m = makeDomino(3, 4, { flat: false, faceUp: true });
  let pipCount = 0;
  m.traverse(child => { if (child.geometry?.type === 'SphereGeometry') pipCount++; });
  console.assert(pipCount === 7, 'three-four has seven pips');
  disposeDominoMesh(m);
})();

function updateDrawAnimations(now) {
  if (!drawAnimations.length) return;
  const timestamp = Number.isFinite(now) ? now : performance.now();
  // Same-seat batch entries are appended in draw order. If a frame
  // crosses several catch thresholds, offer the oldest eligible tile first.
  for (let i = 0; i < drawAnimations.length;) {
    const anim = drawAnimations[i++];
    const elapsed = timestamp - anim.startTime - (anim.delay || 0);
    if (elapsed < 0) continue;
    const t = Math.min(1, elapsed / anim.duration);
    const mesh = anim.tile ? anim.tile.mesh : anim.mesh;
    if (!mesh || !anim.end) {
      drawAnimations.splice(--i, 1);
      continue;
    }
    mesh.visible = true;
    const ease = THREE.MathUtils.smoothstep(t, 0, 1);
    mesh.position.lerpVectors(anim.start, anim.end, ease);
    mesh.position.y += Math.sin(ease * Math.PI) * anim.arc;
    if (anim.tile) {
      // One physical tile travels all the way into its final hand slot.
      // Opponent racks are still built without pips, even during the turn.
      const turn = THREE.MathUtils.smoothstep(t, .28, .93);
      mesh.quaternion.slerpQuaternions(anim.startQuat, anim.endQuat, turn);
      mesh.scale.set(DOMINO_WIDTH, DOMINO_LENGTH / 2, DOMINO_WIDTH).lerp(anim.endScale, ease);
      if (!anim.opening && anim.seatIndex !== human && cameraViewMode === VIEW_MODES.threeD && !drawMotion?.matches) {
        // Preserve one live position through renderHands() replacing the mesh.
        anim.catchTravel ??= new THREE.Vector3();
        anim.catchTravel.copy(mesh.position);
        if (!anim.received && t >= .36 && t < .72 && seatedPlayers) {
          anim.received = seatedPlayers.receive(
            anim.seatIndex, anim.end, anim.startTime + (anim.delay || 0), anim.duration, anim.catchTravel
          );
        }
      }
    }
    if (t >= 1) {
      if (!anim.tile) disposeDominoMesh(anim.mesh);
      drawAnimations.splice(--i, 1);
    }
  }
  if (!drawAnimations.length) refreshTurnControls();
}

function smoothPlacementStep(edge0, edge1, value) {
  if (edge1 <= edge0) return value >= edge1 ? 1 : 0;
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function resolvePrecisionPlacementPosition(anim, t) {
  const pickupLift = (anim.arc || PLACE_ANIM_ARC) * 0.85;
  const carryLift = (anim.arc || PLACE_ANIM_ARC) * 1.18;
  const pickup = anim.start.clone();
  pickup.y += pickupLift;
  const carryStart = pickup.clone();
  const carryEnd = anim.end.clone();
  carryEnd.y += carryLift;
  const lowerReady = anim.end.clone();
  lowerReady.y += 0.012;

  if (t < PLACE_ANIM_PICK_HOLD) {
    const press = smoothPlacementStep(0, PLACE_ANIM_PICK_HOLD, t);
    const pos = anim.start.clone();
    pos.y -= Math.sin(press * Math.PI) * 0.004;
    return pos;
  }
  if (t < PLACE_ANIM_LIFT_END) {
    return anim.start.clone().lerp(
      pickup,
      smoothPlacementStep(PLACE_ANIM_PICK_HOLD, PLACE_ANIM_LIFT_END, t)
    );
  }
  if (t < PLACE_ANIM_CARRY_END) {
    const carryT = smoothPlacementStep(PLACE_ANIM_LIFT_END, PLACE_ANIM_CARRY_END, t);
    const pos = carryStart.lerp(carryEnd, carryT);
    pos.y += Math.sin(Math.PI * carryT) * carryLift * 0.28;
    return pos;
  }
  if (t < PLACE_ANIM_LOWER_END) {
    return carryEnd.lerp(
      lowerReady,
      smoothPlacementStep(PLACE_ANIM_CARRY_END, PLACE_ANIM_LOWER_END, t)
    );
  }
  return lowerReady.lerp(
    anim.end,
    smoothPlacementStep(PLACE_ANIM_LOWER_END, 1, t)
  );
}

function dominoPlacementRotation(t, seatedMove) {
  // Keep the selected tile steady as the fingers close. Finish flattening
  // during flight so the piece slides, rather than tips, across the cloth.
  return seatedMove
    ? smoothPlacementStep(0.48, 0.89, t)
    : smoothPlacementStep(PLACE_ANIM_LIFT_END, PLACE_ANIM_LOWER_END, t);
}

function updatePlacementAnimations(now) {
  const timestamp = Number.isFinite(now) ? now : performance.now();
  for (let i = placementAnimations.length - 1; i >= 0; i--) {
    const anim = placementAnimations[i];
    const elapsed = timestamp - anim.startTime;
    const duration = anim.duration || PLACE_ANIM_DURATION;
    const t = duration > 0 ? Math.max(0, Math.min(1, elapsed / duration)) : 1;
    const seatedMove = Boolean(anim.move && seatedPlayers);
    const rotateT = dominoPlacementRotation(t, seatedMove);

    if (seatedMove) seatedPlayers.place(anim.move, t, anim.mesh.position);
    else anim.mesh.position.copy(resolvePrecisionPlacementPosition(anim, t));
    if (anim.endQuat && anim.startQuat) {
      const quat = anim.startQuat.clone().slerp(anim.endQuat, rotateT);
      anim.mesh.quaternion.copy(quat);
    }

    if (anim.endScale && anim.startScale) {
      const scale = anim.startScale.clone().lerp(anim.endScale, rotateT);
      anim.mesh.scale.copy(scale);
    }

    if (t >= 1) {
      if (anim.segment) {
        anim.segment.animating = false;
      }
      disposeDominoMesh(anim.mesh);
      placementAnimations.splice(i, 1);
      renderChain();
      refreshTurnControls();
    }
  }
}

function updateWinnerHighlight(now) {
  if (!winnerHighlight) {
    return;
  }
  const mat = winnerHighlight.material;
  if (!mat) {
    return;
  }
  const timestamp = Number.isFinite(now) ? now : performance.now();
  const elapsed = Math.max(0, (timestamp - winnerHighlightStart) / 1000);
  const pulse = 0.55 + Math.sin(elapsed * 3.2) * 0.35;
  mat.opacity = Math.min(0.95, Math.max(0.25, pulse));
  const scale = 1 + Math.sin(elapsed * 1.6) * 0.06;
  winnerHighlight.scale.setScalar(scale);
}

function monitorFrameHealth(elapsedMs, timing) {
  if (!ALLOW_AUTO_QUALITY_DOWNGRADE) {
    return;
  }
  if (
    !timing ||
    (typeof document !== 'undefined' && document.visibilityState === 'hidden')
  ) {
    slowFrameAccumulatorMs = 0;
    return;
  }
  const targetMs = Number.isFinite(timing.targetMs)
    ? timing.targetMs
    : 1000 / 60;
  const slowThreshold = targetMs * FRAME_DROP_THRESHOLD;
  const skipThreshold = targetMs * 6;
  if (elapsedMs > skipThreshold) {
    slowFrameAccumulatorMs = 0;
    return;
  }
  if (elapsedMs > slowThreshold) {
    slowFrameAccumulatorMs += elapsedMs;
  } else {
    slowFrameAccumulatorMs = Math.max(
      0,
      slowFrameAccumulatorMs - targetMs * 0.5
    );
  }
  const now = performance.now();
  if (now - lastManualFrameRateSelectionAt <= FRAME_MANUAL_OVERRIDE_GRACE_MS) {
    return;
  }
  if (
    slowFrameAccumulatorMs >= FRAME_DROP_WINDOW_MS &&
    now - lastFailsafeTimestamp > FRAME_FAILSAFE_COOLDOWN_MS
  ) {
    const fallbackId = findFallbackFrameRateId(frameRateId);
    if (fallbackId && fallbackId !== frameRateId) {
      applyFrameRateSelection(fallbackId);
      setStatus('Lowered quality for smoother play');
      slowFrameAccumulatorMs = 0;
      lastFailsafeTimestamp = now;
    }
  }
}

/* ---------- Loop & Resize ---------- */
let lastFrameTime = performance.now();
let animationFrameId = null;
let isGameShuttingDown = false;
let runtimeListenersDetached = false;

const runtimeMessageHandler = (event) => {
  const message = event?.data;
  if (typeof message === 'string' && /domino-royal:(close|exit|disconnect)/i.test(message)) {
    shutdownDominoRoyal('message-close');
  }
  if (message?.type && /domino-royal:(close|exit|disconnect)/i.test(String(message.type))) {
    shutdownDominoRoyal('message-close-type');
  }
};

function detachRuntimeListeners() {
  if (runtimeListenersDetached) return;
  runtimeListenersDetached = true;
  window.removeEventListener('resize', onResize);
  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', onResize);
  }
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('pagehide', onLifecycleShutdown);
  window.removeEventListener('beforeunload', onLifecycleShutdown);
  window.removeEventListener('unload', onLifecycleShutdown);
  window.removeEventListener('message', runtimeMessageHandler);
}

function shutdownDominoRoyal(reason = 'unknown') {
  if (isGameShuttingDown) return;
  isGameShuttingDown = true;
  instanceListeners.abort();
  venue.dispose();
  const plaque = proceduralTableG.children.find(child => child.userData?.arenaSignaturePlaque);
  if (plaque) {
    disposeObjectResources(plaque);
    plaque.removeFromParent();
  }
  ++chairBuildToken;
  seatedPlayers?.dispose();
  seatedPlayers = null;
  clearExistingDominoMeshes();
  sharedDominoGeometry.forEach(geometry => geometry.dispose());
  sharedDominoGeometry.clear();
  dominoPipRingGeometryCache.clear();
  clearContextLossTimer();
  clearTimeout(cpuMoveTimeout);
  clearTimeout(pendingTurnAdvanceTimeout);
  stopGameplayCues();
  audioCtx?.close?.()?.catch(() => {});
  try {
    if (typeof animationFrameId === 'number') {
      cancelAnimationFrame(animationFrameId);
    }
    detachRuntimeListeners();
    selfVideoObserver?.disconnect?.();
    selfVideoObserver = null;
    anchoredSelfVideoElement = null;
    controls.enabled = false;
    scene.visible = false;
    if (seatOverlay?.parentNode) {
      seatOverlay.parentNode.removeChild(seatOverlay);
    }
    if (leaderboardCard?.parentNode) {
      leaderboardCard.parentNode.removeChild(leaderboardCard);
    }
    clearDominoCharacters();
    if (reason === 'react-unmount') {
      controls?.dispose?.();
      renderer?.dispose?.();
    }
  } catch (error) {
    console.warn('Domino Royal shutdown failed', reason, error);
  }
  if (DOMINO_ONLINE_SOCKET && dominoOnlineStateHandler) {
    DOMINO_ONLINE_SOCKET.off?.('dominoRoyalState', dominoOnlineStateHandler);
    dominoOnlineStateHandler = null;
  }
}


function tick(now) {
  if (isGameShuttingDown) return;
  const current = Number.isFinite(now) ? now : performance.now();
  animationFrameId = requestAnimationFrame(tick);
  if (contextLost || renderer.getContext?.()?.isContextLost?.()) {
    lastFrameTime = current;
    return;
  }
  const timing = frameTiming ?? buildFrameTiming(frameQuality);
  const targetMs = Number.isFinite(timing?.targetMs)
    ? timing.targetMs
    : 1000 / 60;
  const maxMs = Number.isFinite(timing?.maxMs)
    ? timing.maxMs
    : targetMs * FRAME_TIME_CATCH_UP_MULTIPLIER;
  const elapsed = Math.max(current - lastFrameTime, 0);
  const step = Math.min(elapsed, maxMs);
  lastFrameTime = current;
  const deltaSeconds = Math.min(0.2, Math.max(0, step / 1000));
  monitorFrameHealth(elapsed, timing);

  try {
    updateEntrySequence(current);
    updateDrawAnimations(current);
    updatePlacementAnimations(current);
    stepDominoCharacterActions(current);
    updateWinnerHighlight(current);
    updateSeatBadgePositions();
    updateCameraLookRecentering();
    updateTurnCameraFocus();
    if (cameraViewMode === VIEW_MODES.twoD) {
      controls.update(deltaSeconds);
    }
    enforceSeatedCameraLock();
    updateTablePlayers(current);
    renderer.render(scene, camera);
  } catch (error) {
    console.error('Domino Royal render loop failed', error);
    contextLost = true;
    setControlEnabled(false);
    scheduleContextLossRecovery('render loop error');
  }
}

function onResize() {
  if (isGameShuttingDown) return;
  resetDominoGesture();
  applyRendererQuality(frameQuality);
  if (entrySequenceActive) {
    fitCamera();
    const target = getActiveCameraTarget();
    const finalDesired = clampCameraPosition(
      getDesiredCameraPosition(target),
      target
    );
    configureEntryCurves(finalDesired, target);
    const now = performance.now();
    const elapsed = Math.max(0, now - entryStartTime);
    const progress = Math.min(elapsed / ENTRY_TOTAL_DURATION, 1);
    if (entryCameraCurve) {
      const cameraPhase = easeInOutCubic(
        Math.min(Math.max((progress - 0.05) / 0.85, 0), 1)
      );
      const point = entryCameraCurve.getPoint(cameraPhase);
      camera.position.copy(point);
    }
    if (entryTargetCurve) {
      const targetPhase = easeInOutCubic(
        Math.min(Math.max((progress - 0.08) / 0.75, 0), 1)
      );
      const targetPoint = entryTargetCurve.getPoint(targetPhase);
      controls.target.copy(targetPoint);
    }
  } else {
    positionCameraForViewport({force: cameraViewMode === VIEW_MODES.threeD});
  }
  layoutLocalDominoRack();
  updateSeatBadgePositions();
  labelDominoEnds();
  updateLeaderboardVisibility();
}

function onVisibilityChange() {
  resetDominoGesture();
  slowFrameAccumulatorMs = 0;
}

function onLifecycleShutdown() {
  shutdownDominoRoyal('page-lifecycle');
}

window.addEventListener('resize', onResize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', onResize);
}
document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', onLifecycleShutdown);
window.addEventListener('beforeunload', onLifecycleShutdown);
window.addEventListener('unload', onLifecycleShutdown);
window.addEventListener('message', runtimeMessageHandler);
animationFrameId = requestAnimationFrame(tick);

if (shouldRunHallwayEntry) {
  startHallwayEntry();
} else {
  positionCameraForViewport({ force: true });
}

return shutdownDominoRoyal;
}
