import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import VideoCall from './VideoCall.jsx';

const { socket, listeners } = vi.hoisted(() => {
  const listeners = new Map();
  return {
    listeners,
    socket: {
      id: 'self',
      connected: true,
      on: (event, handler) => listeners.set(event, handler),
      off: (event) => listeners.delete(event),
      emit: vi.fn((event, data, ack) => {
        if (event === 'social:authenticate') ack({ success: true, accountId: 'one' });
      })
    }
  };
});
vi.mock('../../utils/socket.js', () => ({
  socket,
  getCurrentSocialCallProof: () => ({ initData: 'synthetic-test-proof' })
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const roomId = 'live-oligarchs-ABC234';
const button = (label) => document.querySelector('button[aria-label="' + label + '"]');
const click = async (element) => act(async () => element.click());
let root, getUserMedia, tracks;

beforeEach(async () => {
  tracks = ['video', 'audio'].map((kind) => ({ kind, enabled: true, stop: vi.fn() }));
  getUserMedia = vi.fn(async () => ({
    getTracks: () => tracks,
    getAudioTracks: () => tracks.slice(1),
    getVideoTracks: () => tracks.slice(0, 1)
  }));
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  document.body.innerHTML = '<main></main>';
  root = createRoot(document.querySelector('main'));
  localStorage.setItem('accountId', 'one');
  await act(async () =>
    root.render(
      <React.StrictMode>
        <VideoCall code="ABC234" />
      </React.StrictMode>
    )
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  localStorage.clear();
  delete navigator.mediaDevices;
  vi.restoreAllMocks();
  socket.emit.mockClear();
  listeners.clear();
});

it('waits for consent, authenticates the matching account, renders all three opponents and releases tracks', async () => {
  await click(button('Video në tavolinë'));
  expect(getUserMedia).not.toHaveBeenCalled();
  await click(document.querySelector('.olig-call-join'));
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  expect(socket.emit).toHaveBeenCalledWith(
    'social:authenticate',
    expect.anything(),
    expect.any(Function)
  );
  expect(socket.emit).toHaveBeenCalledWith('liveChat:join', expect.objectContaining({ roomId }));
  const participants = ['b', 'c', 'd'].map((socketId) => ({ socketId, displayName: socketId }));
  await act(async () =>
    listeners.get('liveChat:participants')({ roomId: 'live-oligarchs-WRONG', participants })
  );
  expect(document.querySelectorAll('video')).toHaveLength(0);
  await act(async () => listeners.get('liveChat:participants')({ roomId, participants }));
  const videos = document.querySelectorAll('video');
  expect(videos).toHaveLength(4);
  expect([...videos].map((v) => v.muted)).toEqual([true, false, false, false]);
  await click(button('Fik kamerën'));
  await click(button('Fik mikrofonin'));
  expect(tracks.every((t) => !t.enabled)).toBe(true);
  await click(button('Mbyll telefonatën'));
  expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
  expect(listeners.size).toBe(0);
});

it('guests and mismatched credentials never start camera capture', async () => {
  localStorage.clear();
  await click(button('Video në tavolinë'));
  expect(document.querySelector('.olig-call-join')).toBeNull();
  await click(button('Anulo'));
  localStorage.setItem('accountId', 'someone-else');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await click(button('Video në tavolinë'));
  await click(document.querySelector('.olig-call-join'));
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(document.querySelector('[role=alert]')).toBeTruthy();
});
