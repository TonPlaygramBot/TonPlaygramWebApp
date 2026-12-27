import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameLiveAvatarOverlay from './GameLiveAvatarOverlay.jsx';
import AvatarTimer from './AvatarTimer.jsx';
import PoolLiveAvatar from './PoolLiveAvatar.jsx';
import SnookerMatchHud from '../pages/Games/SnookerMatchHud.tsx';
import { buildGameLiveChatRoomId } from '../utils/liveVideoRoom.js';

const { socket, listeners, proofState } = vi.hoisted(() => {
  const listeners = new Map();
  return {
    listeners,
    proofState: {proof:{initData:'synthetic-signed-telegram'}},
    socket: {
      id: 'self-socket', connected: true, emit: vi.fn(), connect: vi.fn(),
      on: vi.fn((event, handler) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(handler);
      }),
      off: vi.fn((event, handler) => listeners.get(event)?.delete(handler))
    }
  };
});
vi.mock('../utils/socket.js', () => ({ socket, getCurrentSocialCallProof: () => proofState.proof }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe.each(['checkersbattleroyal', 'poolroyale'])('%s shared live video', (defaultGame) => {
  let root, container, navigate, getUserMedia, stream, connections, gameSlug, photoWidth;
  const roomId = `live-${defaultGame}-match-42`;
  const avatarSize = defaultGame === 'poolroyale' ? '46.4px' : '52px';
  const track = (kind) => ({ kind, enabled: true, stop: vi.fn() });
  const makeStream = (withVideo = true, withAudio = true) => {
    const tracks = [...(withAudio ? [track('audio')] : []), ...(withVideo ? [track('video')] : [])];
    return {
      getTracks: () => tracks,
      getAudioTracks: () => tracks.filter((track) => track.kind === 'audio'),
      getVideoTracks: () => tracks.filter((track) => track.kind === 'video')
    };
  };
  const button = (label) => container.querySelector(`button[aria-label="${label}"]`);
  async function frame() {
    await act(async () => { await vi.advanceTimersByTimeAsync(32); });
  }
  async function click(label) {
    expect(button(label), label).not.toBeNull();
    await act(async () => button(label).click());
    await frame();
    if (['Turn on live avatar video','Start video call','Start voice call','Start video call with opponent'].includes(label)) {
      await receive('liveChat:participants', {roomId: `live-${gameSlug}-match-42`, participants: []});
      await frame();
    }
  }
  async function receive(event, payload) {
    await act(async () => {
      for (const handler of listeners.get(event) || []) await handler(payload);
    });
  }
  function GameplayControls() {
    const [shots, setShots] = React.useState(0);
    return <>
      <button aria-label="Take shot" onClick={() => setShots((count) => count + 1)}>Shoot</button>
      <output aria-label="Shots taken">{shots}</output>
      <button aria-label="Replay last move">Replay</button>
    </>;
  }
  function Game({ blocked = false }) {
    navigate = useNavigate();
    return <GameLiveAvatarOverlay gameSlug={gameSlug} onlineOnly={['checkersbattleroyal', 'poolroyale'].includes(gameSlug)}>
      <div data-live-video-blocking={blocked ? 'true' : 'false'}>
        {gameSlug === 'snookerroyale' ? <SnookerMatchHud portrait avatarLayout={{}} player={{ name: 'You', score: 15 }}
          opponent={{ name: 'Rival', score: 20 }} playerTurn /> : <>
        <div data-self-player="false" data-player-index="0">{gameSlug === 'poolroyale' ? <PoolLiveAvatar seat="opponent" alt="Rival" style={{ width: avatarSize, height: avatarSize }} /> : <AvatarTimer index={0} name="Rival" />}<span>Rival</span></div>
        <div data-self-player="true" data-player-index="1">{gameSlug === 'poolroyale' ? <PoolLiveAvatar seat="self" alt="You" style={{ width: avatarSize, height: avatarSize }} /> : <AvatarTimer index={1} name="You" isTurn active />}<span>You</span></div>
        </>}
        <GameplayControls />
      </div>
    </GameLiveAvatarOverlay>;
  }
  async function render(blocked = false) {
    await act(async () => root.render(<React.StrictMode><BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Game blocked={blocked} /></BrowserRouter></React.StrictMode>));
    await frame();
  }
  async function mount(search = '?mode=online&tableId=match-42&accountId=one') {
    window.history.replaceState({}, '', `/games/${gameSlug}${search}`);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await render();
  }
  beforeEach(() => {
    vi.useFakeTimers();
    gameSlug = defaultGame;
    photoWidth = defaultGame === 'poolroyale' ? 46.4 : 52;
    listeners.clear();
    socket.connected=true;
    proofState.proof={initData:'synthetic-signed-telegram'};
    socket.emit.mockReset();
    socket.emit.mockImplementation((event,payload,ack)=> { if(event==='social:authenticate') ack?.({success:true,accountId:'one'}); });
    connections = [];
    stream = makeStream();
    getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('RTCSessionDescription', class { constructor(value) { Object.assign(this, value); } });
    vi.stubGlobal('RTCPeerConnection', class {
      constructor() { connections.push(this); this.addTrack = vi.fn(); this.close = vi.fn(); }
      async setRemoteDescription(sdp) { this.remoteDescription = sdp; }
      async createAnswer() { return { type: 'answer', sdp: 'mock-answer' }; }
      async createOffer() { return { type: 'offer', sdp: 'mock-offer' }; }
      async setLocalDescription(sdp) { this.localDescription = sdp; }
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
      const self = this.closest('[data-self-player="true"]');
      const opponent = this.closest('[data-self-player="false"]');
      const photo = this.tagName === 'IMG';
      const width = photo ? photoWidth : 110;
      const height=photo?width:80, top=self?560:opponent?115:0, left=this.tagName==='SPAN'?220:139;
      return { top,left,width,height,right:left+width,bottom:top+height };
    });
  });
  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    root = null;
    container?.remove();
    expect([...listeners.values()].every((handlers) => handlers.size === 0)).toBe(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('requests media once after tapping the actual local photo and joins the match', async () => {
    await mount();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(button('Turn on live avatar video').style.width).toBe(avatarSize);
    if (defaultGame === 'poolroyale') {
      const photo = container.querySelector('[data-pool-avatar="self"]');
      expect(photo.closest('button')).toBe(button('Turn on live avatar video'));
      await act(async () => photo.click());
      await frame();
    } else {
      expect(button('Turn on live avatar video').style.top).toBe('560px');
      await click('Turn on live avatar video');
    }
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId }));
    expect(container.querySelector('video').srcObject).toBe(stream);
    expect(container.querySelector('video').muted).toBe(true);
    expect(container.querySelector('[data-self-player="true"]').style.visibility).toBe('');
    expect(container.querySelector('[data-self-player="true"] img').style.visibility).toBe('hidden');
    if (defaultGame === 'checkersbattleroyal') {
      expect(container.querySelector('.avatar-timer-ring')).not.toBeNull();
      expect(button('End video call').parentElement.parentElement.style.left).toBe('12px');
      expect(button('End video call').parentElement.parentElement.style.top).toBe('auto');
    } else {
      expect(button('Turn off live avatar video').style.width).toBe(avatarSize);
      expect(button('Turn off live avatar video').style.height).toBe(avatarSize);
      expect(button('End video call').parentElement.parentElement.style.top).not.toBe('auto');
      expect(button('End video call').parentElement.parentElement.style.bottom).toBe('auto');
    }
  });

  if (defaultGame === 'poolroyale') {
    it('waits for explicit canonical signed authentication before acquiring media or joining', async () => {
      let ack;
      socket.emit.mockImplementation((event,payload,callback)=>{if(event==='social:authenticate')ack=callback;});
      await mount();
      await act(async()=>button('Start video call').click());
      await frame();
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledWith('social:authenticate',{initData:'synthetic-signed-telegram'},expect.any(Function));
      expect(container.textContent).toContain('Verifying');
      expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join',expect.anything());
      await act(async()=>ack({success:true,accountId:'one'})); await frame();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(socket.emit).toHaveBeenCalledWith('liveChat:join',expect.objectContaining({roomId}));
      await receive('liveChat:participants',{roomId,participants:[]}); await frame();
      expect(container.textContent).toContain('Waiting');
      await click('End video call');
    });
    it('stale match account rejects without capture or join; game remains interactive',async()=>{
      socket.emit.mockImplementation((event,payload,ack)=>{if(event==='social:authenticate')ack({success:true,accountId:'canonical-other'});});
      await mount(); await click('Start video call');
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(container.querySelector('[role="alert"]').textContent).toContain('different account');
      expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join',expect.anything());
      await click('Take shot');expect(container.querySelector('output').textContent).toBe('1');
      await click('End video call');
    });
    it('late Telegram proof and current Google proof are read only on deliberate retry',async()=>{
      proofState.proof={};
      await mount();await click('Start video call');
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(socket.emit).not.toHaveBeenCalledWith('social:authenticate',expect.anything(),expect.anything());
      await click('End video call');
      proofState.proof={initData:'synthetic-late-telegram-proof'};
      await click('Start video call');
      expect(socket.emit).toHaveBeenCalledWith('social:authenticate',{initData:'synthetic-late-telegram-proof'},expect.any(Function));
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      await click('End video call');
      stream=makeStream();getUserMedia.mockResolvedValue(stream);
      proofState.proof={googleIdToken:'synthetic-current-google-proof'};
      await click('Start video call');
      expect(socket.emit).toHaveBeenCalledWith('social:authenticate',{googleIdToken:'synthetic-current-google-proof'},expect.any(Function));
      expect(getUserMedia).toHaveBeenCalledTimes(2);
      await click('End video call');
    });
    it('cancelled pending auth ACK cannot trigger capture or room join',async()=>{
      let ack;socket.emit.mockImplementation((event,payload,callback)=>{if(event==='social:authenticate')ack=callback;});
      await mount();await act(async()=>button('Start video call').click());await frame();
      await click('End video call'); await act(async()=>ack({success:true,accountId:'one'}));await frame();
      expect(getUserMedia).not.toHaveBeenCalled();expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join',expect.anything());
    });
    it('auth timeout, disconnect, and changed proof cannot acquire media',async()=>{
      let ack;socket.emit.mockImplementation((event,payload,callback)=>{if(event==='social:authenticate')ack=callback;});
      await mount();await act(async()=>button('Start video call').click());await frame();
      await act(async()=>vi.advanceTimersByTimeAsync(6001));await frame();
      expect(container.querySelector('[role="alert"]').textContent).toContain('timed out');expect(getUserMedia).not.toHaveBeenCalled();await click('End video call');
      await act(async()=>button('Start video call').click());await frame();
      proofState.proof={};await act(async()=>ack({success:true,accountId:'one'}));await frame();
      expect(container.querySelector('[role="alert"]').textContent).toContain('sign-in changed');expect(getUserMedia).not.toHaveBeenCalled();await click('End video call');
      proofState.proof={initData:'synthetic-current'};await act(async()=>button('Start video call').click());await frame();
      socket.connected=false;await receive('disconnect');await frame();
      expect(getUserMedia).not.toHaveBeenCalled();await act(async()=>ack({success:true,accountId:'one'}));await frame();expect(getUserMedia).not.toHaveBeenCalled();
    });
  }

  if (defaultGame === 'poolroyale') {
    it.each(['ai', 'friends', 'friends&room=ABC234'])('keeps Air Hockey elimination outside live avatar rooms (%s)', async (mode) => {
      gameSlug = 'airhockey';
      await mount('?type=elimination&mode=' + mode);
      await act(async () => window.dispatchEvent(new CustomEvent('tonplaygram:live-avatar:start', { detail: { gameSlug } })));
      await frame();
      expect(button('Take shot')).not.toBeNull();
      expect(container.querySelector('[data-live-avatar-ui]')).toBeNull();
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join', expect.anything());
    });
  }

  it('uses one room for both sides while separating matches and other games', () => {
    const params = new URLSearchParams('mode=online&tableId=match-42&accountId=one&side=light');
    const rival = new URLSearchParams('mode=online&tableId=match-42&accountId=two&side=dark');
    expect(buildGameLiveChatRoomId(defaultGame, params)).toBe(roomId);
    expect(buildGameLiveChatRoomId(defaultGame, rival)).toBe(roomId);
    expect(buildGameLiveChatRoomId('chessbattleroyal', params)).not.toBe(roomId);
    expect(buildGameLiveChatRoomId(defaultGame, new URLSearchParams('tableId=another'))).not.toBe(roomId);
  });

  it.each(['?mode=ai', '', '?mode=online', '?mode=online&table=cosmetic', '?mode=online&tableId=%20'])('has no call in practice or an incomplete match: %s', async (search) => {
    await mount(search);
    await act(async () => window.dispatchEvent(new CustomEvent('tonplaygram:live-avatar:start', { detail: { gameSlug: defaultGame } })));
    expect(button('Turn on live avatar video')).toBeNull();
    expect(button('Start voice call')).toBeNull();
    expect(button('Start video call')).toBeNull();
    expect(button('Start camera preview') !== null).toBe(
      defaultGame === 'poolroyale' && new URLSearchParams(search).get('mode') !== 'online'
    );
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join', expect.anything());
  });

  it('negotiates the shared signaling protocol and renders inline opponent video with one audio source', async () => {
    await mount();
    await click('Turn on live avatar video');
    await receive('liveChat:signal', { roomId, fromSocketId: 'rival', participant: { displayName: 'Rival' }, data: { type: 'offer', sdp: { type: 'offer', sdp: 'mock' } } });
    expect(connections[0].addTrack).toHaveBeenCalledTimes(2);
    expect(socket.emit).toHaveBeenCalledWith('liveChat:signal', expect.objectContaining({ roomId, targetSocketId: 'rival', data: expect.objectContaining({ type: 'answer' }) }));
    const remoteStream = makeStream();
    await act(async () => connections[0].ontrack({ streams: [remoteStream] }));
    const video = container.querySelector('video[aria-label="Rival live video"]');
    expect(video.srcObject).toBe(remoteStream);
    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
    const measuredFrame=video.closest('[data-live-avatar-frame="opponent"]');
    expect(parseFloat(measuredFrame.style.width)).toBeGreaterThanOrEqual(parseFloat(avatarSize));
    expect(parseFloat(measuredFrame.style.width)).toBeLessThanOrEqual(parseFloat(avatarSize)*1.5+.01);
    expect(measuredFrame.style.height).toBe(measuredFrame.style.width);
    const audio = container.querySelector('audio[aria-label="Rival live audio"]');
    expect(audio.srcObject).toBe(remoteStream);
    expect(audio.muted).toBe(false);
    expect(audio.autoplay).toBe(true);
    expect([...container.querySelectorAll('video, audio')].filter((media) => !media.muted)).toHaveLength(1);
    await click('End video call');
    expect(connections[0].close).toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
    if (audio) expect(audio.srcObject).toBeNull();
  });

  it('toggles camera and microphone independently, then releases tracks and restores photos', async () => {
    await mount();
    await click('Turn on live avatar video');
    await click('Turn microphone off');
    expect(stream.getAudioTracks()[0].enabled).toBe(false);
    expect(stream.getVideoTracks()[0].enabled).toBe(true);
    await click('Turn camera off');
    expect(stream.getVideoTracks()[0].enabled).toBe(false);
    expect(socket.emit).toHaveBeenCalledWith('liveChat:media_state', { roomId, mediaState: { microphone: false, camera: false } });
    await click('End video call');
    expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
    expect(socket.emit).toHaveBeenCalledWith('liveChat:leave', { roomId });
    expect(container.querySelectorAll('video').length).toBe(0);
    expect(container.querySelector('[data-self-player="true"] img').style.visibility).toBe('');
    expect(container.querySelector('[data-self-player="false"] img').style.visibility).toBe('');
  });

  it('hides call controls while settings, gifts or results block the board', async () => {
    await mount();
    await click('Turn on live avatar video');
    await render(true);
    expect(button('End video call').parentElement.parentElement.style.visibility).toBe('hidden');
    expect(button('Turn off live avatar video').style.visibility).toBe('hidden');
    await render(false);
    expect(button('End video call').parentElement.parentElement.style.visibility).toBe('visible');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('rejoins the same match after a socket reconnect without reacquiring media', async () => {
    await mount();
    await click('Turn on live avatar video');
    socket.emit.mockClear();
    await receive('connect');
    expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('ends the old call on a match change and waits for another deliberate tap', async () => {
    await mount();
    await click('Turn on live avatar video');
    await act(async () => navigate(`/games/${defaultGame}?mode=online&tableId=next-match&accountId=one`));
    await frame();
    expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
    expect(socket.emit).toHaveBeenCalledWith('liveChat:leave', { roomId });
    expect(button('Turn on live avatar video')).not.toBeNull();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId: `live-${defaultGame}-next-match` }));
  });

  it('releases late permission results when the player leaves during the permission prompt', async () => {
    let resolveMedia;
    getUserMedia.mockReturnValue(new Promise((resolve) => { resolveMedia = resolve; }));
    await mount();
    await click('Turn on live avatar video');
    await act(async () => root.unmount());
    root = null;
    await act(async () => resolveMedia(stream));
    expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
    expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join', expect.anything());
  });

  it('shows permission errors and allows the player to retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getUserMedia.mockRejectedValueOnce(new Error('Camera permission denied'));
    await mount();
    await click('Turn on live avatar video');
    expect(container.querySelector('[role="alert"]').textContent).toContain('Camera permission denied');
    await click('End video call');
    await click('Turn on live avatar video');
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId }));
  });

  it('can restart while a cancelled permission request is still pending', async () => {
    let resolveOld;
    getUserMedia.mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }));
    await mount();
    await click('Turn on live avatar video');
    await click('End video call');
    await click('Turn on live avatar video');
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    const oldStream = makeStream();
    await act(async () => resolveOld(oldStream));
    expect(oldStream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
    expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 0)).toBe(true);
    expect(container.querySelector('video').srcObject).toBe(stream);
  });

  it('can retry after media APIs become available', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    navigator.mediaDevices.getUserMedia = undefined;
    await mount();
    await click('Turn on live avatar video');
    expect(container.querySelector('[role="alert"]').textContent).toContain('unavailable');
    await click('End video call');
    navigator.mediaDevices.getUserMedia = getUserMedia;
    await click('Turn on live avatar video');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(container.querySelector('video').srcObject).toBe(stream);
  });

  it('ignores an old permission error after a new call has started', async () => {
    let rejectOld;
    getUserMedia.mockReturnValueOnce(new Promise((_, reject) => { rejectOld = reject; }));
    await mount();
    await click('Turn on live avatar video');
    await click('End video call');
    await click('Turn on live avatar video');
    await act(async () => rejectOld(new Error('Old permission request cancelled')));
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('video').srcObject).toBe(stream);
  });

  it('keeps Pool video tied to mounted photos and reattaches the same stream', async () => {
    if (defaultGame !== 'poolroyale') return;
    await mount();
    await click('Turn on live avatar video');
    const photo = container.querySelector('[data-pool-avatar="self"]');
    const owner = photo.parentElement;
    await act(async () => photo.remove());
    await frame();
    expect(button('Turn off live avatar video')).toBeNull();
    await act(async () => owner.prepend(photo));
    await frame();
    expect(container.querySelector('video').srcObject).toBe(stream);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });


  if (defaultGame === 'poolroyale') {
    it('starts a match video call from the opponent photo', async () => {
      await mount();
      const photo = container.querySelector('[data-pool-avatar="opponent"]');
      expect(photo.closest('button')).toBe(button('Start video call with opponent'));
      await act(async () => photo.click());
      await frame();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId }));
    });

    it('uses only the camera in practice and releases it on exit without signaling', async () => {
      stream = makeStream(true, false);
      getUserMedia.mockResolvedValue(stream);
      await mount('?mode=ai');
      const photo = container.querySelector('[data-pool-avatar="self"]');
      expect(photo.closest('button')).toBe(button('Start camera preview'));
      expect(container.querySelector('[data-pool-avatar="opponent"]').closest('button')).toBeNull();
      await act(async () => photo.click());
      await frame();
      expect(getUserMedia).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ audio: false }));
      expect(container.querySelector('video').srcObject).toBe(stream);
      expect(button('Turn microphone off')).toBeNull();
      expect(button('Turn camera off')).toBeNull();
      expect(button('Close camera preview')).toBeNull();
      await click('End camera preview');
      await act(async () => navigate('/games/poolroyale?mode=online'));
      await frame();
      expect(stream.getVideoTracks()[0].stop).toHaveBeenCalledTimes(1);
      expect(socket.emit).not.toHaveBeenCalled();
    });

    it('keeps opponent sound and call controls alive when gameplay replaces the avatar HUD', async () => {
      await mount();
      await click('Start video call');
      await receive('liveChat:signal', {
        roomId, fromSocketId: 'rival', participant: { displayName: 'Rival' },
        data: { type: 'offer', sdp: { type: 'offer', sdp: 'mock' } }
      });
      const remoteStream = makeStream();
      await act(async () => connections[0].ontrack({ streams: [remoteStream] }));
      const audio = container.querySelector('audio[aria-label="Rival live audio"]');
      const video = container.querySelector('video[aria-label="Rival live video"]');
      expect(audio.srcObject).toBe(remoteStream);
      expect(video.muted).toBe(true);
      const photos = [...container.querySelectorAll('[data-pool-avatar]')].map((photo) => ({
        photo, owner: photo.parentElement
      }));

      await act(async () => photos.forEach(({ photo }) => photo.remove()));
      await frame();
      expect(container.querySelector('video[aria-label="Rival live video"]')).toBeNull();
      expect(video.srcObject).toBeNull();
      expect(container.querySelector('audio[aria-label="Rival live audio"]')).toBe(audio);
      expect(audio.srcObject).toBe(remoteStream);
      expect(audio.muted).toBe(false);
      expect(button('End video call').parentElement.parentElement.style.visibility).toBe('visible');
      expect(button('End video call').parentElement.parentElement.style.pointerEvents).toBe('auto');
      await click('Turn microphone off');
      expect(stream.getAudioTracks()[0].enabled).toBe(false);
      await click('Take shot');
      expect(container.querySelector('[aria-label="Shots taken"]').textContent).toBe('1');

      await act(async () => photos.forEach(({ photo, owner }) => owner.prepend(photo)));
      await frame();
      const restoredVideo = container.querySelector('video[aria-label="Rival live video"]');
      expect(restoredVideo.srcObject).toBe(remoteStream);
      expect(restoredVideo.muted).toBe(true);
      expect(container.querySelector('audio[aria-label="Rival live audio"]')).toBe(audio);
      expect(audio.srcObject).toBe(remoteStream);
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(connections[0].close).not.toHaveBeenCalled();
      await click('End video call');
      expect(audio.srcObject).toBeNull();
      expect(container.querySelector('audio')).toBeNull();
    });

    it.each(['video', 'voice'])('keeps the game interactive and preserves progress throughout a %s call', async (mode) => {
      if (mode === 'voice') {
        stream = makeStream(false);
        getUserMedia.mockResolvedValue(stream);
      }
      await mount();
      const shootButton = button('Take shot');
      const shots = () => container.querySelector('[aria-label="Shots taken"]').textContent;
      await click('Take shot');
      expect(shots()).toBe('1');
      await click(`Start ${mode} call`);
      expect(button('Take shot')).toBe(shootButton);
      expect(shots()).toBe('1');
      await click('Take shot');
      expect(shots()).toBe('2');
      await click('Turn microphone off');
      expect(shots()).toBe('2');
      if (mode === 'video') {
        await click('Turn camera off');
        expect(shots()).toBe('2');
      }
      await click('Take shot');
      expect(shots()).toBe('3');
      await click(`End ${mode} call`);
      expect(button('Take shot')).toBe(shootButton);
      expect(shots()).toBe('3');
      await click('Take shot');
      expect(shots()).toBe('4');
      expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    it('shows explicit voice and video launch buttons without capturing until tapped', async () => {
      await mount();
      expect(button('Start voice call')).not.toBeNull();
      expect(button('Start video call')).not.toBeNull();
      expect(getUserMedia).not.toHaveBeenCalled();
      await render(true);
      expect(button('Start voice call').parentElement.style.visibility).toBe('hidden');
      expect(button('Start video call').parentElement.style.pointerEvents).toBe('none');
      await render(false);
      await click('Start video call');
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({
        audio: expect.any(Object), video: expect.objectContaining({ facingMode: 'user' })
      }));
      expect(button('Start voice call')).toBeNull();
      expect(button('Turn off live avatar video').style.width).toBe(avatarSize);
      await click('End video call');
      expect(button('Start voice call')).not.toBeNull();
    });

    it('joins voice with microphone only, preserves photos and plays remote audio', async () => {
      stream = makeStream(false);
      getUserMedia.mockResolvedValue(stream);
      await mount();
      await click('Start voice call');
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({
        audio: expect.any(Object), video: false
      }));
      expect(socket.emit).toHaveBeenCalledWith('liveChat:join', {
        roomId, participant: expect.objectContaining({
          mediaState: { microphone: true, camera: false }
        })
      });
      expect(container.querySelectorAll('video').length).toBe(0);
      expect(container.querySelector('[data-pool-avatar="self"]').style.visibility).toBe('');
      expect(container.querySelector('[data-pool-avatar="opponent"]').style.visibility).toBe('');
      expect(button('Turn camera on')).toBeNull();
      expect(button('Turn camera off')).toBeNull();
      expect(button('Turn on live avatar video').disabled).toBe(true);
      expect(container.querySelector('[role="status"]').textContent).toContain('Waiting for opponent');
      await receive('liveChat:signal', {
        roomId, fromSocketId: 'rival',
        participant: { displayName: 'Rival', mediaState: { camera: false, microphone: true } },
        data: { type: 'offer', sdp: { type: 'offer', sdp: 'mock' } }
      });
      expect(connections[0].addTrack).toHaveBeenCalledTimes(1);
      const remoteStream = makeStream(false);
      await act(async () => connections[0].ontrack({ streams: [remoteStream] }));
      const audio = container.querySelector('audio[aria-label="Rival live audio"]');
      expect(audio.srcObject).toBe(remoteStream);
      expect(audio.muted).toBe(false);
      expect(audio.autoplay).toBe(true);
      expect(container.querySelector('[role="status"]').textContent).toBe('Voice call');
      const play = HTMLMediaElement.prototype.play;
      play.mockClear();
      await act(async () => document.dispatchEvent(new Event('pointerdown')));
      expect(play).toHaveBeenCalled();
      await render(true);
      expect(audio.srcObject).toBe(remoteStream);
      expect(button('End voice call').parentElement.parentElement.style.visibility).toBe('hidden');
      await render(false);
      await click('Turn microphone off');
      expect(stream.getAudioTracks()[0].enabled).toBe(false);
      expect(socket.emit).toHaveBeenCalledWith('liveChat:media_state', {
        roomId, mediaState: { microphone: false, camera: false }
      });
      await click('Turn microphone on');
      expect(stream.getAudioTracks()[0].enabled).toBe(true);
      await click('End voice call');
      expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
      expect(connections[0].close).toHaveBeenCalled();
      expect(audio.srcObject).toBeNull();
      expect(container.querySelector('audio')).toBeNull();
      expect(socket.emit).toHaveBeenCalledWith('liveChat:leave', { roomId });
    });

    it('can use voice after camera permission is denied', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      stream = makeStream(false);
      getUserMedia.mockRejectedValueOnce(new Error('Camera permission denied')).mockResolvedValue(stream);
      await mount();
      await click('Start video call');
      expect(container.querySelector('[role="alert"]').textContent).toContain('Camera permission denied');
      await click('End video call');
      await click('Start voice call');
      expect(getUserMedia).toHaveBeenLastCalledWith(expect.objectContaining({ video: false }));
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(button('End voice call')).not.toBeNull();
      expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({
        roomId, participant: expect.objectContaining({ mediaState: { microphone: true, camera: false } })
      }));
    });

    it('disposes a cancelled voice permission result without interrupting a new video call', async () => {
      let resolveVoice;
      getUserMedia.mockReturnValueOnce(new Promise((resolve) => { resolveVoice = resolve; }));
      await mount();
      await click('Start voice call');
      expect(button('Turn microphone off').disabled).toBe(true);
      await click('End voice call');
      await click('Start video call');
      const oldVoiceStream = makeStream(false);
      await act(async () => resolveVoice(oldVoiceStream));
      expect(getUserMedia).toHaveBeenCalledTimes(2);
      expect(oldVoiceStream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
      expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 0)).toBe(true);
      expect(container.querySelector('video').srcObject).toBe(stream);
      expect(socket.emit.mock.calls.filter(([event]) => event === 'liveChat:join')).toHaveLength(1);
    });

    it('keeps voice capture unchanged on duplicate starts and releases it on a match change', async () => {
      stream = makeStream(false);
      getUserMedia.mockResolvedValue(stream);
      await mount();
      await click('Start voice call');
      await act(async () => window.dispatchEvent(new CustomEvent('tonplaygram:live-avatar:start', {
        detail: { gameSlug: defaultGame }
      })));
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(button('End voice call')).not.toBeNull();
      expect(container.querySelector('video')).toBeNull();
      await act(async () => navigate('/games/poolroyale?mode=online&tableId=next-match&accountId=one'));
      await frame();
      expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
      expect(socket.emit).toHaveBeenCalledWith('liveChat:leave', { roomId });
      expect(button('Start voice call')).not.toBeNull();
      expect(button('Start video call')).not.toBeNull();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(container.querySelector('audio')).toBeNull();
    });

    it('stops voice capture when leaving an online match for practice', async () => {
      stream = makeStream(false);
      getUserMedia.mockResolvedValue(stream);
      await mount();
      await click('Start voice call');
      await act(async () => navigate('/games/poolroyale?mode=ai'));
      await frame();
      expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
      expect(button('Start voice call')).toBeNull();
      expect(button('End voice call')).toBeNull();
      expect(socket.emit).toHaveBeenCalledWith('liveChat:leave', { roomId });
    });
  }

  if (defaultGame === 'checkersbattleroyal') {
    it('uses only an active Backgammon seat and its verified account, then stops media on pause', async () => {
      gameSlug = 'backgammon';
      await mount('?mode=online&tableId=forged&accountId=other');
      const renderTable = async (tableId) => {
        await act(async () => root.render(<BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <GameLiveAvatarOverlay gameSlug={gameSlug} onlineOnly tableId={tableId} matchAccountId="one">
            <div data-self-player="true"><span className="seat-badge-core">A</span></div>
            <div data-self-player="false"><span className="seat-badge-core">B</span></div>
          </GameLiveAvatarOverlay>
        </BrowserRouter>));
        await frame();
      };
      await renderTable('');
      expect(button('Turn on live avatar video')).toBeNull();
      await renderTable('ABCD23');
      await act(async () => window.dispatchEvent(new CustomEvent('tonplaygram:live-avatar:start')));
      await frame();
      expect(getUserMedia).not.toHaveBeenCalled();
      let verify;
      socket.emit.mockImplementation((event, payload, ack) => {
        if (event === 'social:authenticate') verify = ack;
      });
      await act(async () => button('Turn on live avatar video').click());
      await frame();
      expect(getUserMedia).not.toHaveBeenCalled();
      await act(async () => verify({ success: true, accountId: 'one' }));
      await frame();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      const roomId = 'live-backgammon-ABCD23';
      expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId }));
      await receive('liveChat:participants', { roomId, participants: [] });
      await renderTable('');
      expect(stream.getTracks().every(track => track.stop.mock.calls.length === 1)).toBe(true);
      expect(button('Turn on live avatar video')).toBeNull();
      expect(socket.emit).toHaveBeenCalledWith('liveChat:leave', { roomId });
    });

    it('tracks visible Snooker photos exactly, without covering controls or leaving a stale frame', async () => {
      gameSlug = 'snookerroyale';
      const snookerRoom = 'live-snookerroyale-match-42';
      photoWidth = 38.6;
      await mount();
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(button('Turn on live avatar video').textContent).toContain('📹');
      expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join', expect.anything());
      await click('Turn on live avatar video');
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      const local = button('Turn off live avatar video');
      expect(local.style.width).toBe('38.6px');
      expect(local.style.padding).toBe('0px');
      expect(local.style.border).toBe('0px');
      await receive('liveChat:signal', { roomId: snookerRoom, fromSocketId: 'rival', participant: { displayName: 'Guest' }, data: { type: 'offer', sdp: { type: 'offer', sdp: 'mock' } } });
      const remoteStream = makeStream();
      await act(async () => connections[0].ontrack({ streams: [remoteStream] }));
      const video = container.querySelector('video[aria-label="Guest live video"]');
      expect(video.srcObject).toBe(remoteStream);
      expect(video.muted).toBe(true);
      expect(container.querySelector('audio[aria-label="Guest live audio"]').srcObject).toBe(remoteStream);
      const remote = video.parentElement.parentElement;
      expect(parseFloat(remote.style.width)).toBeGreaterThanOrEqual(38.6);
      expect(parseFloat(remote.style.width)).toBeLessThanOrEqual(57.91);
      expect(remote.style.height).toBe(remote.style.width);
      expect(remote.style.border).toBe('0px');
      expect(remote.classList.contains('pointer-events-none')).toBe(true);
      expect(remote.textContent).toContain('Opponent microphone on');
      const rival = container.querySelector('[data-snooker-avatar="opponent"]');
      expect(rival.style.visibility).toBe('hidden');
      expect(container.querySelector('[data-snooker-player="1"]').style.visibility).toBe('');
      photoWidth = 41.25;
      window.dispatchEvent(new Event('resize'));
      await frame();
      expect(parseFloat(remote.style.width)).toBeGreaterThanOrEqual(41.25);
      expect(parseFloat(remote.style.width)).toBeLessThanOrEqual(61.885);
      expect(local.style.width).toBe('41.25px');
      await click('Take shot');
      expect(container.querySelector('output').textContent).toBe('1');
      await render(true);
      expect(remote.style.opacity).toBe('0');
      expect(local.style.pointerEvents).toBe('none');
      await render();
      await click('Turn off live avatar video');
      expect(video.srcObject).toBeNull();
      expect(rival.style.visibility).toBe('');
    });

    it('does not make camera available in Snooker practice or incomplete match links', async () => {
      gameSlug = 'snookerroyale';
      await mount('?mode=ai');
      await act(async () => window.dispatchEvent(new CustomEvent('tonplaygram:live-avatar:start', { detail: { gameSlug } })));
      await frame();
      expect(button('Turn on live avatar video')).toBeNull();
      await act(async () => navigate('/games/snookerroyale?mode=online'));
      await frame();
      expect(button('Turn on live avatar video')).toBeNull();
      expect(getUserMedia).not.toHaveBeenCalled();
      expect(socket.emit).not.toHaveBeenCalledWith('liveChat:join', expect.any(Object));
    });

    it('keeps the original Ludo tap target and renders no unassigned floating video', async () => {
      gameSlug = 'ludobattleroyal';
      photoWidth = 28;
      await mount();
      await click('Turn on live avatar video');
      const local = button('Turn off live avatar video');
      expect(local.style.width).toBe('28px');
      expect(local.style.height).toBe('28px');
      expect(local.style.padding).toBe('0px');
      const visual=container.querySelector('[data-live-avatar-frame="self"]');
      expect(visual.querySelector('video').classList.contains('object-cover')).toBe(true);
      expect(visual.querySelector('video').classList.contains('scale-x-[-1]')).toBe(true);
      expect(parseFloat(visual.style.width)).toBeGreaterThanOrEqual(28);
      expect(parseFloat(visual.style.width)).toBeLessThanOrEqual(42);
      expect(container.querySelector('.h-36.w-28')).toBeNull();
      expect(container.querySelector('[data-live-avatar-frame="opponent"]')).toBeNull();
    });
  }

  it.each(['chessbattleroyal', 'domino-royal', 'murlanroyale'])('preserves shared call start and cleanup in %s', async (slug) => {
    gameSlug = slug;
    await mount();
    if (slug === 'domino-royal') {
      container.querySelector('[data-self-player="false"] img').classList.add('seat-badge-core');
      await frame();
    }
    await click('Turn on live avatar video');
    expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId: `live-${slug}-match-42` }));
    await click('Turn off live avatar video');
    expect(stream.getTracks().every((track) => track.stop.mock.calls.length === 1)).toBe(true);
    expect(container.querySelector('[data-self-player="false"] img').style.visibility).toBe('');
  });
});
