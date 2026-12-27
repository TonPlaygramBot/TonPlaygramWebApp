import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import useLiveVideoChat from '../hooks/useLiveVideoChat.js';
import { buildGameLiveChatRoomId } from '../utils/liveVideoRoom.js';
import { PoolLiveAvatarContext } from './PoolLiveAvatar.jsx';
import { fitLiveAvatarDock, fitLiveAvatarFrame } from '../utils/liveAvatarFrame.js';

const activeVideoTrack = (stream) => Boolean(stream?.getVideoTracks?.().some(track => track.readyState !== 'ended' && track.enabled !== false));

export function RemoteVideo({ peer, audioOnly = false, muted = false, avatarOnly = false }) {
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

export default function GameLiveAvatarOverlay({ gameSlug, children, onlineOnly = false, tableId, matchAccountId }) {
  const { search } = useLocation();
  // Backgammon receives its active seat from the server after matchmaking.
  // A pasted invite URL alone must never create a camera session.
  const params = useMemo(() => gameSlug === 'backgammon'
    ? new URLSearchParams({ mode: 'online', tableId: tableId || '', accountId: matchAccountId || '' })
    : new URLSearchParams(search), [search, gameSlug, tableId, matchAccountId]);
  if (gameSlug === 'backgammon' && (!tableId || !matchAccountId)) return children;
  const isOnline = params.get('mode') === 'online';
  const previewOnly = gameSlug === 'poolroyale' && !isOnline;
  // A private elimination code is not a verified avatar room. Never attach
  // unrelated hosts to the shared default video room.
  if (gameSlug === 'airhockey' && params.get('type') === 'elimination' && !isOnline) return children;
  // An incomplete online link must never share a default call.
  if ((onlineOnly || gameSlug === 'snookerroyale') && !previewOnly && (!isOnline || !params.get('tableId')?.trim())) {
    return children;
  }
  const roomId = buildGameLiveChatRoomId(gameSlug, params);
  // Leaving or changing matches releases media and requires a fresh opt-in.
  return (
    <LiveAvatarSession
      key={previewOnly ? `pool-preview:${search}` : gameSlug === 'backgammon' ? `${roomId}:${matchAccountId}` : roomId}
      gameSlug={gameSlug}
      roomId={roomId}
      matchAccountId={params.get('accountId') || ''}
      previewOnly={previewOnly}
    >
      {children}
    </LiveAvatarSession>
  );
}

function LiveAvatarSession({ gameSlug, roomId, previewOnly, children, matchAccountId }) {
  const { search } = useLocation();
  const isCheckers = gameSlug === 'checkersbattleroyal';
  const isBackgammon = gameSlug === 'backgammon';
  const isPool = gameSlug === 'poolroyale';
  const compactCall = isCheckers || isPool || isBackgammon;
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
  const [dockRect, setDockRect] = useState(null);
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
    localOnly: previewOnly,
    matchAccountId
  });

  // Do not infer a multiplayer seat from a socket's arrival order or display name.
  // Preserve the existing single-opponent frame only when both sides are unambiguous.
  const localHasVideo = liveMode && !audioOnly && liveChat.mediaState.camera !== false && activeVideoTrack(liveChat.localStream);
  const singleRemote = usesOpponentAvatar && opponentRect && liveChat.remotePeers.length === 1 ? liveChat.remotePeers[0] : null;
  const remoteHasVideo = Boolean(liveMode && liveChat.isConnected && !audioOnly && singleRemote?.mediaState?.camera !== false && activeVideoTrack(singleRemote?.stream));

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
          isBackgammon ? ['[data-self-player="true"] .seat-badge-core'] :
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

    // Read only visible controls and labels. Never hide or enlarge a photo over
    // another player's controls, a turn label, or the game board's touch targets.
    const blockingRects = (contexts, photo) => {
      const blocks = [];
      const selectors = 'button,[role="button"],input,select,textarea,.rank-name,.rank-number,.ah-player-info,.four-player-tag,[data-player-detail],[data-game-live-blocker],[data-snooker-player] span,[data-snooker-player] [aria-label],[data-pool-avatar-hud] span,[data-pool-avatar-hud] [aria-label],[data-player-index] > span';
      for (const context of contexts) for (const candidate of context.doc.querySelectorAll(selectors)) {
        if (candidate.closest('[data-live-avatar-ui]') || candidate === photo ||
          candidate.contains(photo) || photo?.contains(candidate)) continue;
        const rect = candidate.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const style = context.doc.defaultView?.getComputedStyle(candidate);
        if (style?.display === 'none' || style?.visibility === 'hidden') continue;
        blocks.push({ left: rect.left + context.offsetX, top: rect.top + context.offsetY, width: rect.width, height: rect.height });
      }
      return blocks;
    };
    const applyRect = () => {
      const pixel = value => isPool || isSnooker ? value : Math.round(value);
      const tolerance = 0.01;
      const { rect, node } = findAvatarAnchor();
      const anchors = node ? [node] : [];
      if (!rect) {
        observeAnchors(anchors);
        setAnchorElement(null); setOpponentAnchorElement(null); setOpponentRect(null); setDockRect(null);
        return;
      }
      const avatarDiameter = Math.min(rect.width, rect.height);
      const activationSize = Math.max(pixel(avatarDiameter), 20);
      const activationLeft = Math.max(pixel(rect.left + rect.width / 2 - activationSize / 2), 0);
      const activationTop = Math.max(pixel(rect.top + rect.height / 2 - activationSize / 2), 0);
      setAnchorElement(node);
      const contexts = getIframeContexts();
      const opponentNodes = [];
      const opponentBoundsList = [];
      if (!previewOnly && usesOpponentAvatar) for (const context of contexts) {
        const selector = isBackgammon ? '[data-self-player="false"] .seat-badge-core' :
          isPool ? '[data-pool-avatar="opponent"]' : isSnooker ? '[data-snooker-avatar="opponent"]' : isCheckers
          ? '[data-self-player="false"] img'
          : '[data-player-index]:not([data-self-player="true"]) .seat-badge-core';
        context.doc.querySelectorAll(selector).forEach(candidate => {
          if (candidate === node || candidate.contains(node) || node.contains(candidate) || opponentNodes.includes(candidate)) return;
          const localRect = candidate.getBoundingClientRect();
          if (localRect.width <= 8 || localRect.height <= 8) return;
          const diameter = Math.min(localRect.width, localRect.height);
          opponentNodes.push(candidate); anchors.push(candidate);
          opponentBoundsList.push({
            top: localRect.top + context.offsetY + (localRect.height - diameter) / 2,
            left: localRect.left + context.offsetX + (localRect.width - diameter) / 2,
            width: diameter, height: diameter
          });
        });
      }
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const localFrame = fitLiveAvatarFrame(rect, viewport, liveMode ? [...blockingRects(contexts, node), ...opponentBoundsList] : []);
      const { top, left, width, height } = liveMode ? localFrame : { top: Math.max(rect.top + (rect.height-avatarDiameter)/2,0), left: Math.max(rect.left + (rect.width-avatarDiameter)/2,0), width: avatarDiameter, height: avatarDiameter };
      if (opponentNodes.length === 1) {
        const other = opponentBoundsList[0];
        const otherFrame = liveMode ? fitLiveAvatarFrame(other, viewport, [...blockingRects(contexts, opponentNodes[0]), { top, left, width, height }]) : other;
        setOpponentAnchorElement(opponentNodes[0]);
        setOpponentRect(prev => prev && Object.keys(otherFrame).every(key => Math.abs(prev[key]-otherFrame[key])<=tolerance) ? prev : otherFrame);
      } else { setOpponentAnchorElement(null); setOpponentRect(null); }
      if (isPool && liveMode) {
        const huds = contexts.flatMap(context => Array.from(context.doc.querySelectorAll('[data-pool-avatar-hud]')).map(hud => {
          const r=hud.getBoundingClientRect();
          return {left:r.left+context.offsetX,top:r.top+context.offsetY,width:r.width,height:r.height};
        }));
        const candidate=fitLiveAvatarDock(viewport,{left,top,width,height},[...blockingRects(contexts,null),...huds,{left,top,width,height},...opponentBoundsList]);
        setDockRect(prev=> prev && candidate && Math.abs(prev.left-candidate.left)<tolerance && Math.abs(prev.top-candidate.top)<tolerance ? prev : candidate);
      } else setDockRect(null);
      observeAnchors(anchors);
      setOverlayRect((prev) => {
        if (Math.abs(prev.top-top)<=tolerance && Math.abs(prev.left-left)<=tolerance && Math.abs(prev.width-width)<=tolerance && Math.abs(prev.height-height)<=tolerance) return prev;
        return { top, left, width, height };
      });
      setActivationRect((prev) => {
        if (Math.abs(prev.top-activationTop)<=tolerance && Math.abs(prev.left-activationLeft)<=tolerance && Math.abs(prev.width-activationSize)<=tolerance && Math.abs(prev.height-activationSize)<=tolerance) return prev;
        return { top: activationTop, left: activationLeft, width: activationSize, height: activationSize };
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
  }, [gameSlug, isBackgammon, isCheckers, isPool, isSnooker, previewOnly, usesOpponentAvatar, search, liveMode]);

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
    if (localHasVideo) anchorElement.style.visibility = 'hidden';
    else anchorElement.style.visibility = previousVisibility || '';
    return () => {
      anchorElement.style.visibility = previousVisibility || '';
    };
  }, [anchorElement, localHasVideo]);

  useEffect(() => {
    if (previewOnly || !opponentAnchorElement) return undefined;
    const previousVisibility = opponentAnchorElement.style.visibility;
    if (remoteHasVideo) opponentAnchorElement.style.visibility = 'hidden';
    else opponentAnchorElement.style.visibility = previousVisibility || '';
    return () => {
      opponentAnchorElement.style.visibility = previousVisibility || '';
    };
  }, [opponentAnchorElement, remoteHasVideo, previewOnly]);

  useEffect(() => {
    if (previewOnly || isBackgammon || typeof window === 'undefined') return undefined;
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
  }, [gameSlug, hasBlockingOverlay, isBackgammon, isSnooker, previewOnly]);

  const poolAvatarCall = isPool ? {
    previewOnly,
    canStart: !liveMode && !hasBlockingOverlay,
    startVideo: () => {
      if (!hasBlockingOverlay) setCallMode((current) => current || 'video');
    }
  } : null;
  const callType = audioOnly ? 'Voice' : 'Video';
  const callStatus = liveChat.error || (liveChat.verifyingAccount ? 'Verifying account…' : !liveChat.localStream
    ? `Starting ${callType.toLowerCase()} call…`
    : previewOnly ? 'Camera preview'
    : !liveChat.isConnected ? 'Joining call…'
    : !liveChat.remotePeers.some(peer => peer.stream) ? 'Waiting for opponent to join…'
    : audioOnly ? 'Voice call'
    : remoteHasVideo ? 'Video call'
    : singleRemote?.mediaState?.camera === false ? 'Opponent camera off'
    : 'Remote video not assigned to a verified avatar; audio remains available.');
  const inlineStatus = liveChat.error ? 'Call off' : liveChat.verifyingAccount ? 'Verifying…' : !liveChat.localStream ? 'Starting…' : previewOnly ? '' : !liveChat.isConnected ? 'Joining…' : !liveChat.remotePeers.some(p => p.stream) ? 'Waiting…' : remoteHasVideo ? '' : singleRemote?.mediaState?.camera === false ? 'Camera off' : 'Unassigned';

  return (
    <>
      <PoolLiveAvatarContext.Provider value={poolAvatarCall}>
        {children}
      </PoolLiveAvatarContext.Provider>
      {isPool && !previewOnly && !liveMode && anchorElement ? (
        <div
          role="group"
          aria-label="Pool Royal calls"
          data-live-avatar-ui="true"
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
      {/* Preserve one audio source per participant even when a video cannot be safely assigned. */}
      {liveMode && liveChat.isConnected && !previewOnly && liveChat.remotePeers.map(peer => <RemoteVideo key={peer.socketId} peer={peer} audioOnly />)}
      {!isPool && !liveMode && anchorElement ? (
        <button
          type="button"
          data-live-avatar-ui="true"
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
          {(compactCall || isSnooker) ? (
            <span aria-hidden="true" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-[10px] text-white shadow">📹</span>
          ) : null}
        </button>
      ) : null}
      {liveMode && !audioOnly && anchorElement ? (
        <>
          <div data-live-avatar-ui="true" data-live-avatar-frame="self"
            className={`fixed ${avatarLayer} overflow-hidden pointer-events-none`}
            style={{
              top:`${(localHasVideo ? overlayRect : activationRect).top}px`,
              left:`${(localHasVideo ? overlayRect : activationRect).left}px`,
              width:`${(localHasVideo ? overlayRect : activationRect).width}px`,
              height:`${(localHasVideo ? overlayRect : activationRect).height}px`,
              visibility:hasBlockingOverlay?'hidden':'visible',
              ...(isPool ? POOL_AVATAR_FRAME_STYLES : AVATAR_FRAME_STYLES),
              ...(!localHasVideo ? {background:'transparent',boxShadow:'none'} : {})
            }}>
            <video ref={node=>{localVideoRef.current=node;if(node)node.srcObject=liveChat.localStream||null;}}
              autoPlay muted playsInline className="block h-full w-full object-cover scale-x-[-1]"
              style={{visibility:localHasVideo?'visible':'hidden'}} />
            {inlineStatus&&<span role={liveChat.error?undefined:'status'} aria-hidden={liveChat.error?true:undefined} aria-label={liveChat.error?undefined:callStatus}
              className="absolute inset-x-0 bottom-0 bg-slate-950/90 px-0.5 py-0.5 text-center text-[8px] font-semibold leading-tight text-white">{inlineStatus}</span>}
          </div>
          {/* The larger presentation is non-interactive. Keep the original
              avatar-sized stop hit target so an enlarged video never eats play. */}
          <button type="button" data-live-avatar-ui="true" title={callStatus}
            aria-label={previewOnly?'End camera preview':'Turn off live avatar video'} onClick={()=>setCallMode(null)}
            className={`fixed ${avatarLayer} rounded-full bg-transparent touch-manipulation`}
            style={{ top:`${activationRect.top}px`,left:`${activationRect.left}px`,width:`${activationRect.width}px`,height:`${activationRect.height}px`,
              visibility:hasBlockingOverlay?'hidden':'visible',pointerEvents:hasBlockingOverlay?'none':'auto',...POOL_AVATAR_FRAME_STYLES,background:'transparent' }} />
        </>
      ) : null}
      {remoteHasVideo && opponentRect ? (
        <div data-live-avatar-ui="true" data-live-avatar-frame="opponent"
          className={`fixed ${avatarLayer} overflow-hidden pointer-events-none`}
          style={{ top:`${opponentRect.top}px`, left:`${opponentRect.left}px`, width:`${opponentRect.width}px`, height:`${opponentRect.height}px`,
            opacity:hasBlockingOverlay ? 0 : 1, ...(isPool ? POOL_AVATAR_FRAME_STYLES : AVATAR_FRAME_STYLES) }}>
          <RemoteVideo peer={singleRemote} muted avatarOnly />
        </div>
      ) : null}
      {liveMode && (!isPool || !previewOnly || liveChat.error) ? (
        <div
          data-live-avatar-ui="true"
          className={`fixed right-3 ${isPool ? "z-[55]" : "z-[18]"} flex flex-col gap-2 pointer-events-auto w-auto`}
          style={{
            top: 'max(4.75rem, env(safe-area-inset-top))',

            ...(isPool ? {
              top: dockRect ? `${dockRect.top}px` : 'auto',
              bottom: dockRect ? 'auto' : 'max(12px, env(safe-area-inset-bottom))',
              left: dockRect ? `${dockRect.left}px` : '50%', right: 'auto', transform: dockRect ? 'none' : 'translateX(-50%)'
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
          {liveChat.error ? (
            <p role="alert" className="max-w-[min(16rem,calc(100vw-24px))] rounded-xl bg-slate-950/95 p-3 text-xs text-white">
              {liveChat.error} {previewOnly ? 'Close the camera preview and tap your avatar to retry.' : isPool
                ? 'End the call, then choose Voice or Video to retry.'
                : 'Turn off live video and tap your avatar to retry.'}
            </p>
          ) : null}
          {isPool && !liveChat.error && (audioOnly || !anchorElement) ? (
            <p role="status" className="max-w-[min(16rem,calc(100vw-24px))] rounded-full bg-slate-950/90 px-3 py-1 text-center text-[10px] text-white">
              {callStatus}
            </p>
          ) : null}
          {!(isPool && previewOnly) && <div className={`flex justify-center gap-2 ${isCheckers ? 'flex-col items-start' : ''}`}>
            {!previewOnly && <button
              type="button"
              onClick={liveChat.toggleMicrophone}
              disabled={!liveChat.localStream || ((isPool || isSnooker) && !liveChat.isConnected)}
              className={`flex ${compactCall ? 'h-11 w-11' : 'h-9 w-9'} items-center justify-center rounded-full text-sm text-white shadow-lg disabled:opacity-40 ${liveChat.mediaState.microphone ? 'bg-emerald-600' : 'bg-rose-600'}`}
              aria-label={liveChat.mediaState.microphone ? 'Turn microphone off' : 'Turn microphone on'}
            >
              {liveChat.mediaState.microphone ? '🎙️' : '🔇'}
            </button>}
            {!audioOnly ? <button
              type="button"
              onClick={liveChat.toggleCamera}
              disabled={!liveChat.localStream || ((isPool || isSnooker) && !liveChat.isConnected)}
              className={`flex ${compactCall ? 'h-11 w-11' : 'h-9 w-9'} items-center justify-center rounded-full text-sm text-white shadow-lg disabled:opacity-40 ${liveChat.mediaState.camera ? 'bg-emerald-600' : 'bg-rose-600'}`}
              aria-label={liveChat.mediaState.camera ? 'Turn camera off' : 'Turn camera on'}
            >
              {liveChat.mediaState.camera ? '📹' : '🚫'}
            </button> : null}
            {liveMode ? (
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
