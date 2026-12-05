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
    invite = { roomId: 'fixture-room', state: 'ringing', expiresAt: Date.now() + 25_000 };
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
    act(() => state.ack(null, { success: true }));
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
