import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import useLiveVideoChat from '../hooks/useLiveVideoChat.js';
import { buildGameLiveChatRoomId } from '../utils/liveVideoRoom.js';
import { PoolLiveAvatarContext } from './PoolLiveAvatar.jsx';

function RemoteVideo({ peer, audioOnly = false, muted = false, avatarOnly = false }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    video.srcObject = peer.stream || null;

    const play = () => {
      if (!video.srcObject) return;
      video.play().catch(() => {
        // Mobile WebViews can defer audible playback until the next touch.
        // The one-time listeners below retry without muting the opponent.
      });
    };
    play();
    video.addEventListener('loadedmetadata', play);
    document.addEventListener('pointerdown', play, { once: true });
    document.addEventListener('touchend', play, { once: true });
    return () => {
      video.removeEventListener('loadedmetadata', play);
      document.removeEventListener('pointerdown', play);
      document.removeEventListener('touchend', play);
      video.srcObject = null;
    };
  }, [audioOnly, peer.stream]);

  if (audioOnly) {
    return (
      <audio
        ref={videoRef}
        autoPlay
        aria-label={`${peer.displayName || 'Opponent'} live audio`}
      />
    );
  }

  return (
    <div className={`relative h-full w-full overflow-hidden bg-slate-950 ${avatarOnly ? 'rounded-full' : 'rounded-2xl shadow-2xl ring-2 ring-emerald-300/80'}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        aria-label={`${peer.displayName || 'Opponent'} live video`}
        className="block h-full w-full object-cover"
      />
      {!peer.stream || peer.mediaState?.camera === false ? (
        <div
          className={`absolute inset-0 flex items-center justify-center bg-slate-950/95 text-center text-[10px] font-semibold text-white/75 ${avatarOnly ? '' : 'px-2'}`}
          aria-label={peer.stream ? 'Opponent camera off' : 'Connecting to opponent…'}
          title={peer.stream ? 'Opponent camera off' : 'Connecting to opponent…'}
        >
          {avatarOnly ? <span aria-hidden="true">{peer.stream ? '📷' : '…'}</span> : peer.stream ? 'Opponent camera off' : 'Connecting to opponent…'}
        </div>
      ) : null}
      {avatarOnly && <span className="sr-only">
        {peer.mediaState?.microphone === false ? 'Opponent microphone off' : 'Opponent microphone on'}
      </span>}
      {!avatarOnly && <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/90 to-transparent px-2 pb-1 pt-5 text-[9px] font-semibold text-white">
        <span className="max-w-[75%] truncate">{peer.displayName || 'Opponent'}</span>
        <span aria-label={peer.mediaState?.microphone === false ? 'Opponent microphone off' : 'Opponent microphone on'}>
          {peer.mediaState?.microphone === false ? '🔇' : '🔊'}
        </span>
      </div>}
    </div>
  );
}

const AVATAR_ANCHOR_SELECTORS = [
  'img[data-self-player="true"]',
  '[data-self-player="true"] .seat-badge-core',
  '[data-self-player="true"] .score-avatar',
  '[data-self-player="true"] .avatar-timer-avatar',
  '[data-self-player="true"] img',
  '[data-self-player="true"] .avatar',
  '[data-self-player="true"]',
  '[data-is-user="true"] img',
  '[data-is-user="true"]',
  '[data-you="true"] img',
  '[data-you="true"]',
  '[data-player-index="0"] img',
  '[data-player-index="0"] .avatar',
  '[data-player-index="0"]',
  '#p1AvatarTop',
  '.player-avatar.you img',
  '.player-avatar.you',
  '.hud-player-you img',
  '.hud-player-you',
  'img[alt="You"]',
  '[aria-label="You"]'
];

// Pool's camera must cover the same pixels as its photo. Global button padding
// otherwise shrinks a 40px avatar video to 22x30px, even with the correct bounds.
const POOL_AVATAR_FRAME_STYLES = Object.freeze({
  boxSizing: 'border-box',
  borderRadius: '999px',
  border: 0,
  padding: 0,
  boxShadow: 'none',
  background: 'rgb(0 0 0 / 0.3)'
});
const BLOCKING_OVERLAY_SELECTORS = [
  '#configPanel.active',
  '#chatModal.active',
  '#giftModal.active',
  '.modal-overlay.active',
  '[role="dialog"][aria-hidden="false"]',
  '#rules[style*="display: flex"]',
  '#rules[style*="display:flex"]'
];
// Use an outside rim instead of a border or button padding that eats
// into the photograph's measured pixels, especially in compact portrait HUDs.
const AVATAR_FRAME_STYLES = Object.freeze({
  ...POOL_AVATAR_FRAME_STYLES,
  boxShadow: '0 0 0 1px rgb(110 231 183 / 0.85)'
});

export default function GameLiveAvatarOverlay({ gameSlug, children, onlineOnly = false }) {
  const { search } = useLocation();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const isOnline = params.get('mode') === 'online';
  const previewOnly = gameSlug === 'poolroyale' && !isOnline;
  // An incomplete online link must never share a default call.
  if ((onlineOnly || gameSlug === 'snookerroyale') && !previewOnly && (!isOnline || !params.get('tableId')?.trim())) {
    return children;
  }
  const roomId = buildGameLiveChatRoomId(gameSlug, params);
  // Leaving or changing matches releases media and requires a fresh opt-in.
  return (
    <LiveAvatarSession
      key={previewOnly ? `pool-preview:${search}` : roomId}
      gameSlug={gameSlug}
      roomId={roomId}
      previewOnly={previewOnly}
    >
      {children}
    </LiveAvatarSession>
  );
}

function LiveAvatarSession({ gameSlug, roomId, previewOnly, children }) {
  const { search } = useLocation();
  const compactChessFrame = gameSlug === 'chessbattleroyale';
  const isCheckers = gameSlug === 'checkersbattleroyal';
  const isPool = gameSlug === 'poolroyale';
  const compactCall = isCheckers || isPool;
  const isSnooker = gameSlug === 'snookerroyale';
  const avatarLayer = isPool || isSnooker ? 'z-[55]' : 'z-[18]';
  const usesOpponentAvatar = gameSlug === 'domino-royal' || compactCall || isSnooker;
  const [callMode, setCallMode] = useState(null);
  const liveMode = callMode !== null;
  const audioOnly = isPool && callMode === 'audio';
  const [anchorElement, setAnchorElement] = useState(null);
  const [opponentAnchorElement, setOpponentAnchorElement] = useState(null);
  const localVideoRef = useRef(null);
  const [overlayRect, setOverlayRect] = useState({
    top: 96,
    left: 12,
    width: 44,
    height: 44
  });
  const [activationRect, setActivationRect] = useState({
    top: 96,
    left: 12,
    width: 44,
    height: 44
  });
  const [opponentRect, setOpponentRect] = useState(null);
  const [groupOpponentRects, setGroupOpponentRects] = useState([]);
  const [groupOpponentAnchorElements, setGroupOpponentAnchorElements] = useState([]);
  const [hasBlockingOverlay, setHasBlockingOverlay] = useState(false);

  const displayName = useMemo(() => {
    if (typeof window === 'undefined') return 'Player';
    const username = window.localStorage.getItem('telegramUsername');
    const firstName = window.localStorage.getItem('telegramFirstName');
    const lastName = window.localStorage.getItem('telegramLastName');
    return (
      username || `${firstName || ''} ${lastName || ''}`.trim() || 'Player'
    );
  }, []);

  const liveChat = useLiveVideoChat({
    roomId,
    displayName,
    enabled: liveMode,
    video: !audioOnly,
    localOnly: previewOnly
  });

  useEffect(() => {
    if (liveMode) {
      liveChat.startLiveChat();
      return;
    }
    liveChat.stopLiveChat();
  }, [liveMode, liveChat.startLiveChat, liveChat.stopLiveChat]);

  useEffect(() => {
    if (!localVideoRef.current) return;
    localVideoRef.current.srcObject = liveChat.localStream || null;
  }, [liveChat.localStream]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let frameId = 0;
    const resizeObservers = [];
    const mutationObservers = [];
    let observedAnchors = [];
    let anchorObserver;

    const getIframeContexts = (rootDocument = document, offset = { x: 0, y: 0 }) => {
      const contexts = [{ doc: rootDocument, offsetX: offset.x, offsetY: offset.y }];
      const iframes = rootDocument.querySelectorAll('iframe');
      iframes.forEach((iframe) => {
        try {
          const childDoc = iframe.contentDocument;
          if (!childDoc?.body) return;
          const rect = iframe.getBoundingClientRect();
          contexts.push(
            ...getIframeContexts(childDoc, {
              x: offset.x + rect.left,
              y: offset.y + rect.top
            })
          );
        } catch {
          // Cross-origin iframe; ignore.
        }
      });
      return contexts;
    };

    const scoreAnchor = (element, rect) => {
      let score = 0;
      const marker =
        `${element.getAttributeNames().join(' ')} ${element.getAttribute('data-self-player') || ''} ${element.getAttribute('data-is-user') || ''} ${element.getAttribute('data-player-index') || ''} ${element.className || ''} ${element.getAttribute('aria-label') || ''} ${element.getAttribute('alt') || ''}`.toLowerCase();
      if (marker.includes('self')) score += 100;
      if (marker.includes('you')) score += 80;
      if (rect.top > window.innerHeight * 0.45) score += 25;
      if (rect.left < window.innerWidth * 0.65) score += 15;
      score += Math.min(rect.width, rect.height);
      return score;
    };

    const findAvatarAnchor = () => {
      let bestNode = null;
      let bestRect = null;
      let bestScore = -Infinity;
      const seen = new Set();
      const contexts = getIframeContexts();
      for (const context of contexts) {
        // Target only the photo: keep the Checkers name and turn ring visible.
        const selectors = isPool ? ['[data-pool-avatar="self"]'] :
          isSnooker ? ['[data-snooker-avatar="self"]'] :
          isCheckers ? ['[data-self-player="true"] img'] : AVATAR_ANCHOR_SELECTORS;
        for (const selector of selectors) {
          const nodes = context.doc.querySelectorAll(selector);
          for (const candidate of nodes) {
            if (seen.has(candidate)) continue;
            seen.add(candidate);
            if (isPool && candidate.closest('[data-pool-avatar-hud][aria-hidden="true"]')) continue;
            const localRect = candidate.getBoundingClientRect();
            if (localRect.width <= 8 || localRect.height <= 8) continue;
            const rect = {
              top: localRect.top + context.offsetY,
              left: localRect.left + context.offsetX,
              width: localRect.width,
              height: localRect.height
            };
            // Prefer a measured photo over seat wrappers that also contain
            // timers/labels. Keep the legacy wrapper as a last resort.
            const photoBonus = candidate.matches('img, .seat-badge-core, .score-avatar, .avatar-timer-avatar, [data-pool-avatar], [data-snooker-avatar]') ? 300 : 0;
            const score = scoreAnchor(candidate, rect) + photoBonus;
            if (score > bestScore) {
              bestScore = score;
              bestRect = rect;
              bestNode = candidate;
            }
          }
        }
      }
      return { rect: bestRect, node: bestNode };
    };

    const applyRect = () => {
      const pixel = value => isPool || isSnooker ? value : Math.round(value);
      const tolerance = 0.01;
      const { rect, node } = findAvatarAnchor();
      const anchors = node ? [node] : [];
      if (!rect) {
        observeAnchors(anchors);
        if (isPool || isSnooker) { setAnchorElement(null); setOpponentAnchorElement(null); setOpponentRect(null); }
        return;
      }
      const avatarDiameter = Math.min(rect.width, rect.height);
      const frameDiameter = avatarDiameter;
      const width = frameDiameter;
      const height = frameDiameter;
      const left = Math.max(
        rect.left - (width - rect.width) / 2,
        0
      );
      const top = Math.max(
        rect.top - (height - rect.height) / 2,
        0
      );
      const activationSize = Math.max(pixel(avatarDiameter), 20);
      const activationLeft = Math.max(
        pixel(rect.left + rect.width / 2 - activationSize / 2),
        0
      );
      const activationTop = Math.max(
        pixel(rect.top + rect.height / 2 - activationSize / 2),
        0
      );
      setAnchorElement(node);
      if (!previewOnly && (usesOpponentAvatar || gameSlug === 'murlanroyale')) {
        const opponentNodes = [];
        const opponentBoundsList = [];
        for (const context of getIframeContexts()) {
          const selector = isPool ? '[data-pool-avatar="opponent"]' : isSnooker ? '[data-snooker-avatar="opponent"]' : isCheckers
            ? '[data-self-player="false"] img'
            : gameSlug === 'domino-royal'
            ? '[data-player-index]:not([data-self-player="true"]) .seat-badge-core'
            : '[data-self-player="false"] [data-player-index] img';
          context.doc.querySelectorAll(selector).forEach((candidate) => {
            if (opponentNodes.length >= 3) return;
            const localRect = candidate.getBoundingClientRect();
            if (localRect.width <= 8 || localRect.height <= 8) return;
            const diameter = Math.min(localRect.width, localRect.height);
            opponentNodes.push(candidate);
            anchors.push(candidate);
            opponentBoundsList.push({
              top: localRect.top + context.offsetY + (localRect.height - diameter) / 2,
              left: localRect.left + context.offsetX + (localRect.width - diameter) / 2,
              width: diameter,
              height: diameter
            });
          });
        }
        setGroupOpponentAnchorElements((previous) => (
          previous.length === opponentNodes.length &&
          previous.every((element, index) => element === opponentNodes[index])
            ? previous
            : opponentNodes
        ));
        setGroupOpponentRects((previous) => (
          previous.length === opponentBoundsList.length &&
          previous.every((bounds, index) => {
            const nextBounds = opponentBoundsList[index];
            return bounds.top === nextBounds.top &&
              bounds.left === nextBounds.left &&
              bounds.width === nextBounds.width &&
              bounds.height === nextBounds.height;
          })
            ? previous
            : opponentBoundsList
        ));
        setOpponentAnchorElement(usesOpponentAvatar ? opponentNodes[0] || null : null);
        setOpponentRect(usesOpponentAvatar ? opponentBoundsList[0] || null : null);
      }
      observeAnchors(anchors);
      setOverlayRect((prev) => {
        if (
          Math.abs(prev.top - top) <= tolerance &&
          Math.abs(prev.left - left) <= tolerance &&
          Math.abs(prev.width - width) <= tolerance &&
          Math.abs(prev.height - height) <= tolerance
        ) {
          return prev;
        }
        return { top, left, width, height };
      });
      setActivationRect((prev) => {
        if (
          Math.abs(prev.top - activationTop) <= tolerance &&
          Math.abs(prev.left - activationLeft) <= tolerance &&
          Math.abs(prev.width - activationSize) <= tolerance &&
          Math.abs(prev.height - activationSize) <= tolerance
        ) {
          return prev;
        }
        return {
          top: activationTop,
          left: activationLeft,
          width: activationSize,
          height: activationSize
        };
      });
    };

    const scheduleApply = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(applyRect);
    };

    const observeAnchors = (anchors) => {
      if (anchors.length === observedAnchors.length &&
          anchors.every((element, i) => element === observedAnchors[i])) return;
      anchorObserver?.disconnect();
      observedAnchors = anchors;
      anchorObserver = new ResizeObserver(scheduleApply);
      anchors.forEach((anchor) => anchorObserver.observe(anchor));
    };

    const observeContexts = () => {
      mutationObservers.forEach((observer) => observer.disconnect());
      resizeObservers.forEach((observer) => observer.disconnect());
      mutationObservers.length = 0;
      resizeObservers.length = 0;

      const contexts = getIframeContexts();
      contexts.forEach((context) => {
        if (!context.doc?.body) return;
        const mutationObserver = new MutationObserver(scheduleApply);
        mutationObserver.observe(context.doc.body, {
          childList: true,
          subtree: true,
          attributes: true
        });
        mutationObservers.push(mutationObserver);

        const resizeObserver = new ResizeObserver(scheduleApply);
        resizeObserver.observe(context.doc.body);
        resizeObservers.push(resizeObserver);
      });
    };

    observeContexts();
    window.addEventListener('resize', scheduleApply);
    window.addEventListener('orientationchange', scheduleApply);
    window.addEventListener('scroll', scheduleApply, true);
    const reobserveTimer = window.setTimeout(observeContexts, 450);

    scheduleApply();

    return () => {
      cancelAnimationFrame(frameId);
      anchorObserver?.disconnect();
      mutationObservers.forEach((observer) => observer.disconnect());
      resizeObservers.forEach((observer) => observer.disconnect());
      window.clearTimeout(reobserveTimer);
      window.removeEventListener('resize', scheduleApply);
      window.removeEventListener('orientationchange', scheduleApply);
      window.removeEventListener('scroll', scheduleApply, true);
    };
  }, [gameSlug, isCheckers, isPool, isSnooker, previewOnly, usesOpponentAvatar, search]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const hasOpenOverlay = () =>
      [
        ...BLOCKING_OVERLAY_SELECTORS,
        ...(compactCall || isSnooker ? ['[data-live-video-blocking="true"]'] : []),
        ...(isSnooker ? ['#snooker-config-panel', '.gift-overlay', '[role="dialog"][aria-label="Deciding black choice"]'] : [])
      ].some((selector) => {
        const node = document.querySelector(selector);
        if (!node) return false;
        if (node.id === 'rules') {
          const display = window.getComputedStyle(node).display;
          return display !== 'none';
        }
        return true;
      });
    const syncOverlayState = () => setHasBlockingOverlay(hasOpenOverlay());
    const observer = new MutationObserver(syncOverlayState);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'aria-hidden', 'data-live-video-blocking']
    });
    syncOverlayState();
    window.addEventListener('resize', syncOverlayState);
    window.addEventListener('orientationchange', syncOverlayState);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncOverlayState);
      window.removeEventListener('orientationchange', syncOverlayState);
    };
  }, [compactCall, isSnooker]);

  useEffect(() => {
    if (!anchorElement) return undefined;
    const previousVisibility = anchorElement.style.visibility;
    if (liveMode && !audioOnly) anchorElement.style.visibility = 'hidden';
    else anchorElement.style.visibility = previousVisibility || '';
    return () => {
      anchorElement.style.visibility = previousVisibility || '';
    };
  }, [anchorElement, audioOnly, liveMode]);

  useEffect(() => {
    if (previewOnly || !opponentAnchorElement) return undefined;
    const previousVisibility = opponentAnchorElement.style.visibility;
    if (liveMode && !audioOnly) opponentAnchorElement.style.visibility = 'hidden';
    else opponentAnchorElement.style.visibility = previousVisibility || '';
    return () => {
      opponentAnchorElement.style.visibility = previousVisibility || '';
    };
  }, [opponentAnchorElement, audioOnly, liveMode, previewOnly]);

  useEffect(() => {
    // Single-opponent layouts already restore this photo in the effect above.
    if (usesOpponentAvatar) return undefined;
    const previousVisibility = groupOpponentAnchorElements.map((element) => element.style.visibility);
    groupOpponentAnchorElements.forEach((element) => {
      if (liveMode) element.style.visibility = 'hidden';
    });
    return () => {
      groupOpponentAnchorElements.forEach((element, index) => {
        element.style.visibility = previousVisibility[index] || '';
      });
    };
  }, [groupOpponentAnchorElements, liveMode, usesOpponentAvatar]);

  useEffect(() => {
    if (previewOnly || typeof window === 'undefined') return undefined;
    const handleStartEvent = (event) => {
      if (isSnooker && hasBlockingOverlay) return;
      const eventSlug = event?.detail?.gameSlug;
      if (eventSlug && eventSlug !== gameSlug) return;
      // A second start request must not change capture mode during a call.
      setCallMode((current) => current || 'video');
    };
    window.addEventListener('tonplaygram:live-avatar:start', handleStartEvent);
    return () => {
      window.removeEventListener('tonplaygram:live-avatar:start', handleStartEvent);
    };
  }, [gameSlug, hasBlockingOverlay, isSnooker, previewOnly]);

  const poolAvatarCall = isPool ? {
    previewOnly,
    canStart: !liveMode && !hasBlockingOverlay,
    startVideo: () => {
      if (!hasBlockingOverlay) setCallMode((current) => current || 'video');
    }
  } : null;
  const callType = audioOnly ? 'Voice' : 'Video';
  const callStatus = !liveChat.localStream
    ? `Starting ${callType.toLowerCase()} call…`
    : liveChat.remotePeers.some((peer) => peer.stream)
      ? `${callType} call`
      : 'Waiting for opponent to join…';

  return (
    <>
      <PoolLiveAvatarContext.Provider value={poolAvatarCall}>
        {children}
      </PoolLiveAvatarContext.Provider>
      {isPool && !previewOnly && !liveMode && anchorElement ? (
        <div
          role="group"
          aria-label="Pool Royal calls"
          className="fixed z-[55] flex gap-2"
          style={{
            top: 'calc(env(safe-area-inset-top, 0px) + 4.75rem)',
            left: '50%',
            transform: 'translateX(-50%)',
            visibility: hasBlockingOverlay ? 'hidden' : 'visible',
            pointerEvents: hasBlockingOverlay ? 'none' : 'auto'
          }}
        >
          <button
            type="button"
            aria-label="Start voice call"
            title="Join your opponent with microphone only"
            onClick={() => setCallMode('audio')}
            className="flex h-11 min-w-20 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-slate-950/90 px-3 text-xs font-semibold text-white shadow-lg touch-manipulation"
          >
            <span aria-hidden="true">📞</span> Voice
          </button>
          <button
            type="button"
            aria-label="Start video call"
            title="Join your opponent with camera and microphone"
            onClick={() => setCallMode('video')}
            className="flex h-11 min-w-20 items-center justify-center gap-1.5 rounded-full border border-white/25 bg-slate-950/90 px-3 text-xs font-semibold text-white shadow-lg touch-manipulation"
          >
            <span aria-hidden="true">📹</span> Video
          </button>
        </div>
      ) : null}
      {/* Keep audio mounted through Pool/Snooker transitions that remove their
          avatar HUDs. The matching video is muted so sound plays only once. */}
      {(isPool || isSnooker) && liveMode && liveChat.remotePeers[0] ? (
        <RemoteVideo key={liveChat.remotePeers[0].socketId} peer={liveChat.remotePeers[0]} audioOnly />
      ) : null}
      {!isPool && !liveMode && anchorElement ? (
        <button
          type="button"
          aria-label="Turn on live avatar video"
          title="Start video call"
          onClick={() => setCallMode('video')}
          className={`fixed ${avatarLayer} rounded-full bg-transparent touch-manipulation`}
          style={{
            top: `${activationRect.top}px`,
            left: `${activationRect.left}px`,
            width: `${activationRect.width}px`,
            height: `${activationRect.height}px`,
            visibility: hasBlockingOverlay ? 'hidden' : 'visible',
            pointerEvents: hasBlockingOverlay ? 'none' : 'auto'
          }}
        >
          {compactCall ? (
            <span aria-hidden="true" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-[10px] text-white shadow">📹</span>
          ) : null}
        </button>
      ) : null}
      {liveMode && !audioOnly && anchorElement ? (
        <button
          type="button"
          aria-label={previewOnly ? 'End camera preview' : 'Turn off live avatar video'}
          onClick={() => setCallMode(null)}
          className={`fixed ${avatarLayer} overflow-hidden touch-manipulation`}
          style={{
            top: `${overlayRect.top}px`,
            left: `${overlayRect.left}px`,
            width: `${overlayRect.width}px`,
            height: `${overlayRect.height}px`,
            visibility: hasBlockingOverlay ? 'hidden' : 'visible',
            pointerEvents: hasBlockingOverlay ? 'none' : 'auto',
            ...(isPool ? POOL_AVATAR_FRAME_STYLES : AVATAR_FRAME_STYLES)
          }}
        >
          <video
            ref={(node) => {
              localVideoRef.current = node;
              if (node) node.srcObject = liveChat.localStream || null;
            }}
            autoPlay
            muted
            playsInline
            className="block h-full w-full object-cover scale-x-[-1]"
          />
        </button>
      ) : null}
      {liveMode && !previewOnly && !audioOnly && usesOpponentAvatar && opponentRect ? (
        <div
          className={`fixed ${avatarLayer} overflow-hidden pointer-events-none`}
          style={{
            top: `${opponentRect.top}px`,
            left: `${opponentRect.left}px`,
            width: `${opponentRect.width}px`,
            height: `${opponentRect.height}px`,
            opacity: hasBlockingOverlay ? 0 : 1,
            ...(isPool ? POOL_AVATAR_FRAME_STYLES : AVATAR_FRAME_STYLES)
          }}
        >
          {liveChat.remotePeers[0] ? (
            <RemoteVideo peer={liveChat.remotePeers[0]} muted={isPool || isSnooker} avatarOnly />
          ) : (
            <div className="flex h-full items-center justify-center bg-slate-950 text-center text-[8px] font-semibold text-white/70">
              {compactCall && liveChat.error ? 'Camera unavailable' : 'Waiting…'}
            </div>
          )}
        </div>
      ) : null}
      {liveMode && gameSlug === 'murlanroyale'
        ? groupOpponentRects.map((rect, index) => (
            <div
              key={`murlan-live-seat-${index}`}
              className="fixed z-[25] overflow-hidden rounded-full pointer-events-none"
              style={{
                top: `${rect.top}px`,
                left: `${rect.left}px`,
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                opacity: hasBlockingOverlay ? 0 : 1,
                ...AVATAR_FRAME_STYLES
              }}
            >
              {liveChat.remotePeers[index] ? (
                <RemoteVideo peer={liveChat.remotePeers[index]} avatarOnly />
              ) : (
                <div className="flex h-full items-center justify-center bg-slate-950 text-center text-[8px] font-semibold text-white/70">
                  Waiting…
                </div>
              )}
            </div>
          ))
        : null}
      {liveMode && (!isPool || !previewOnly || liveChat.error) ? (
        <div
          className={`fixed right-3 ${isPool ? "z-[55]" : "z-[18]"} flex flex-col gap-2 pointer-events-auto ${usesOpponentAvatar ? 'w-auto' : 'w-28'}`}
          style={{
            top: 'max(4.75rem, env(safe-area-inset-top))',
            ...(compactChessFrame ? { right: 'max(12px, env(safe-area-inset-right, 0px))' } : {}),
            ...(isPool ? {
              top: 'auto', bottom: 'max(12px, env(safe-area-inset-bottom))',
              left: '50%', right: 'auto', transform: 'translateX(-50%)'
            } : isCheckers ? {
              top: 'auto',
              right: 'auto',
              left: '12px',
              bottom: 'max(80px, calc(env(safe-area-inset-bottom) + 64px))'
            } : {}),
            opacity: hasBlockingOverlay ? 0 : 1,
            visibility: hasBlockingOverlay ? 'hidden' : 'visible',
            pointerEvents: hasBlockingOverlay ? 'none' : 'auto'
          }}
          aria-live="polite"
        >
          {!usesOpponentAvatar && gameSlug !== 'murlanroyale' ? (
            <div
              className={compactChessFrame ? 'ml-auto shrink-0 overflow-hidden rounded-full' : 'h-36 w-28'}
              style={compactChessFrame
                ? { width: overlayRect.width, height: overlayRect.height, ...AVATAR_FRAME_STYLES }
                : { minWidth: overlayRect.width, minHeight: overlayRect.height }}
            >
              {liveChat.remotePeers[0] ? (
                <RemoteVideo peer={liveChat.remotePeers[0]} avatarOnly={compactChessFrame} />
              ) : (
                <div className={compactChessFrame
                  ? 'flex h-full items-center justify-center bg-slate-950/90 text-[10px] text-white/70'
                  : 'flex h-full items-center justify-center rounded-2xl bg-slate-950/90 px-3 text-center text-[10px] font-semibold text-white/70 shadow-xl ring-1 ring-white/20'}>
                  {compactChessFrame ? (
                    <>
                      <span aria-hidden="true">…</span>
                      <span className="sr-only">{liveChat.error || 'Waiting for opponent to activate live video…'}</span>
                    </>
                  ) : liveChat.error || 'Waiting for opponent to activate live video…'}
                </div>
              )}
            </div>
          ) : null}
          {compactCall && liveChat.error ? (
            <p role="alert" className="max-w-[min(16rem,calc(100vw-24px))] rounded-xl bg-slate-950/95 p-3 text-xs text-white">
              {liveChat.error} {previewOnly ? 'Close the camera preview and tap your avatar to retry.' : isPool
                ? 'End the call, then choose Voice or Video to retry.'
                : 'Turn off live video and tap your avatar to retry.'}
            </p>
          ) : null}
          {isPool && !liveChat.error ? (
            <p role="status" className="max-w-[min(16rem,calc(100vw-24px))] rounded-full bg-slate-950/90 px-3 py-1 text-center text-[10px] text-white">
              {previewOnly ? (liveChat.localStream ? 'Camera preview' : 'Starting camera…') : callStatus}
            </p>
          ) : null}
          {!(isPool && previewOnly) && <div className={`flex justify-center gap-2 ${isCheckers ? 'flex-col items-start' : ''}`}>
            {!previewOnly && <button
              type="button"
              onClick={liveChat.toggleMicrophone}
              disabled={isPool && !liveChat.isConnected}
              className={`flex ${compactCall ? 'h-11 w-11' : 'h-9 w-9'} items-center justify-center rounded-full text-sm text-white shadow-lg ${liveChat.mediaState.microphone ? 'bg-emerald-600' : 'bg-rose-600'}`}
              aria-label={liveChat.mediaState.microphone ? 'Turn microphone off' : 'Turn microphone on'}
            >
              {liveChat.mediaState.microphone ? '🎙️' : '🔇'}
            </button>}
            {!audioOnly ? <button
              type="button"
              onClick={liveChat.toggleCamera}
              disabled={isPool && !liveChat.isConnected}
              className={`flex ${compactCall ? 'h-11 w-11' : 'h-9 w-9'} items-center justify-center rounded-full text-sm text-white shadow-lg ${liveChat.mediaState.camera ? 'bg-emerald-600' : 'bg-rose-600'}`}
              aria-label={liveChat.mediaState.camera ? 'Turn camera off' : 'Turn camera on'}
            >
              {liveChat.mediaState.camera ? '📹' : '🚫'}
            </button> : null}
            {compactCall ? (
              <button
                type="button"
                onClick={() => setCallMode(null)}
                aria-label={previewOnly ? 'Close camera preview' : audioOnly ? 'End voice call' : 'End video call'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-700 text-white shadow-lg"
              >
                ✕
              </button>
            ) : null}
          </div>}
        </div>
      ) : null}
    </>
  );
}
