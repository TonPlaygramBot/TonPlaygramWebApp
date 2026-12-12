// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ handlers: new Map(), emitted: [], detail: null, ack: null, update: vi.fn() }));
vi.mock('../utils/socket.js', () => ({
  socket: {
    on: (event, listener) => state.handlers.set(event, listener),
    off: (event) => state.handlers.delete(event),
    timeout: () => ({
      emit(event, data, callback) {
        state.emitted.push(event);
        if (event === 'friendCall:details') state.detail = callback;
        if (event === 'friendCall:accept') state.ack = callback;
      }
    }),
    emit: (event) => state.emitted.push(event)
  }
}));
vi.mock('../utils/telegram.js', () => ({ getPlayerId: () => 'test-receiver' }));
vi.mock('../utils/socialHubState.js', () => ({ recordLocalCall: vi.fn(), updateLocalCall: state.update }));
vi.mock('./FriendCallOverlay.jsx', () => ({ default: ({ call }) => call ? 'Active call' : null }));
import SocialCallController from './SocialCallController.jsx';

describe('standalone call-card staging lifecycle', () => {
  let host;
  let root;
  let invite;
  let previousActSetting;
  const fire = (event, payload) => act(() => state.handlers.get(event)(payload));
  const card = () => host.querySelector('[role=dialog]');
  const show = () => fire('friendCall:incoming', invite);
  const push = () => act(() => window.dispatchEvent(new CustomEvent('friend-call:incoming-push', { detail: { roomId: invite.roomId } })));
  const tapAccept = () => act(() => [...host.querySelectorAll('button')].find((button) => button.textContent === 'Accept').click());
  beforeEach(() => {
    vi.stubEnv('VITE_MESSENGER_CALL_STAGING', 'true');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T22:32:00Z'));
    previousActSetting = globalThis.IS_REACT_ACT_ENVIRONMENT;
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const serverNow = Date.now();
    invite = { roomId: 'fixture-room', state: 'ringing', serverNow, expiresAt: serverNow + 25_000 };
    state.emitted.length = 0;
    state.update.mockClear();
    act(() => root.render(React.createElement(SocialCallController)));
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousActSetting;
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('keeps a late but valid invite for its remaining server window and never answers an expired invite', () => {
    show();
    expect(card()).not.toBeNull();
    act(() => vi.advanceTimersByTime(24_999));
    expect(card()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(card()).toBeNull();
    show();
    expect(card()).toBeNull();
    expect(state.emitted).not.toContain('friendCall:accept');
  });
  it('cannot reopen after cancellation even when an earlier details response arrives late', () => {
    show();
    push();
    fire('friendCall:ended', { roomId: invite.roomId, reason: 'ended' });
    expect(card()).toBeNull();
    act(() => state.detail(null, { success: true, call: invite }));
    show();
    expect(card()).toBeNull();
  });
  it('clears a sibling-device answer without joining media', () => {
    show();
    fire('friendCall:accepted', { roomId: invite.roomId });
    expect(card()).toBeNull();
    show();
    expect(card()).toBeNull();
    expect(host.textContent).not.toContain('Active call');
  });
  it('waits for this socket’s own successful accept ACK if the signed event arrives first', () => {
    show();
    tapAccept();
    fire('friendCall:accepted', { roomId: invite.roomId });
    expect(card()).not.toBeNull();
    act(() => state.ack(null, { success: true, call: { ...invite, state: 'accepted' } }));
    expect(card()).toBeNull();
    expect(host.textContent).toContain('Active call');
  });
  it('ignores a details response crossing disconnect and already accepted rooms from fresh details', () => {
    push();
    fire('disconnect');
    act(() => state.detail(null, { success: true, call: invite }));
    expect(card()).toBeNull();
    push();
    act(() => state.detail(null, { success: true, call: { ...invite, state: 'accepted' } }));
    expect(card()).toBeNull();
  });
  it('uses the authenticated server duration even with a skewed or adjusted device wall clock', () => {
    invite.expiresAt = invite.serverNow + 60_000;
    vi.setSystemTime(Date.now() - 70_000);
    show();
    expect(card()).not.toBeNull();
    act(() => vi.advanceTimersByTime(30_000));
    vi.setSystemTime(Date.now() + 360_000);
    act(() => vi.advanceTimersByTime(29_999));
    expect(card()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(card()).toBeNull();
  });
  it('hides the expired prompt but honors an already-pending signed accept ACK', () => {
    invite.expiresAt = invite.serverNow + 100;
    show();
    tapAccept();
    act(() => vi.advanceTimersByTime(100));
    expect(card()).toBeNull();
    fire('friendCall:accepted', { roomId: invite.roomId });
    act(() => state.ack(null, { success: true, call: { ...invite, state: 'accepted' } }));
    expect(host.textContent).toContain('Active call');
  });
  it('does not honor a pending ACK after termination, or display invalid server time', () => {
    fire('friendCall:incoming', { ...invite, serverNow: NaN });
    expect(card()).toBeNull();
    show();
    tapAccept();
    fire('friendCall:ended', { roomId: invite.roomId, reason: 'ended' });
    act(() => state.ack(null, { success: true, call: { ...invite, state: 'accepted' } }));
    expect(card()).toBeNull();
    expect(host.textContent).not.toContain('Active call');
  });
  it('keeps the legacy card behavior when the staging flag is unset', () => {
    vi.stubEnv('VITE_MESSENGER_CALL_STAGING', '');
    act(() => root.unmount());
    root = createRoot(host);
    act(() => root.render(React.createElement(SocialCallController)));
    show();
    act(() => vi.advanceTimersByTime(25_000));
    expect(card()).not.toBeNull();
    fire('friendCall:ended', { roomId: invite.roomId, reason: 'ended' });
    expect(card()).toBeNull();
  });
});
