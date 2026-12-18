import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Messages from './Messages.jsx';
import { clearLocalCalls, listLocalCalls, recordLocalCall } from '../utils/socialHubState.js';

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(), prepare: vi.fn(), load: vi.fn(), send: vi.fn(), decrypt: vi.fn(), remove: vi.fn(), clear: vi.fn(),
  release: vi.fn(), accept: vi.fn(), reset: vi.fn(), listeners: new Map(),
  acceptRequest: vi.fn(), telegramId: vi.fn(), friends: vi.fn(), requests: vi.fn(), read: vi.fn(), emit: vi.fn()
}));
vi.mock('../hooks/useTelegramBackButton.js', () => ({ default: () => {} }));
vi.mock('../components/LeaderboardCard.jsx', () => ({ default: () => <div>Leaderboard</div> }));
vi.mock('../components/LinkGoogleButton.jsx', () => ({ default: () => <button>Sign in with Google</button> }));
vi.mock('../utils/telegram.js', () => ({ getPlayerId: () => 'self', getTelegramId: () => mocks.telegramId() }));
vi.mock('../utils/api.js', () => ({
  listFriends: (...args) => mocks.friends(...args), listFriendRequests: (...args) => mocks.requests(...args),
  markInboxRead: (...args) => mocks.read(...args), acceptFriendRequest: (...args) => mocks.acceptRequest(...args), rejectFriendRequest: vi.fn()
}));
vi.mock('../utils/socket.js', () => ({ socket: {
  connected: true, connect: vi.fn(), emit: (...args) => mocks.emit(...args),
  on: (event, handler) => { const handlers = mocks.listeners.get(event) || new Set(); handlers.add(handler); mocks.listeners.set(event, handlers); },
  off: (event, handler) => mocks.listeners.get(event)?.delete(handler)
} }));
vi.mock('../utils/secureMessages.js', () => ({
  initializeSecureMessaging: (...args) => mocks.initialize(...args),
  prepareConversation: (...args) => mocks.prepare(...args), loadMessages: (...args) => mocks.load(...args),
  sendSecureMessage: (...args) => mocks.send(...args), decryptMessages: (...args) => mocks.decrypt(...args),
  deleteSecureMessage: (...args) => mocks.remove(...args), clearSecureConversation: (...args) => mocks.clear(...args),
  releaseMessageAttachments: (...args) => mocks.release(...args), acceptPeerKeyChange: (...args) => mocks.accept(...args),
  resetConversationDeviceKey: (...args) => mocks.reset(...args)
}));

const NOW = Date.now();
const row = (id, text, changes = {}) => ({ _id: id, from: 'self', to: 'peer', text, createdAt: new Date(NOW - 60000).toISOString(), ...changes });
const readyContext = peerId => ({ selfId: 'self', peerId, canSend: true, security: 'encrypted', ownFingerprint: 'SELF-CODE', peerFingerprint: 'PEER-CODE' });
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Social Hub privacy and conversation controls', () => {
  let container, root;
  const byLabel = label => container.querySelector(`[aria-label="${label}"]`);
  const button = text => [...container.querySelectorAll('button')].find(element => element.textContent.trim() === text);
  const click = async element => { expect(element).toBeTruthy(); await act(async () => element.click()); };
  const type = async (element, value) => { await act(async () => { Object.getOwnPropertyDescriptor(element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); }); };
  const dispatch = async (event, data) => { await act(async () => { await Promise.all([...mocks.listeners.get(event) || []].map(handler => handler(data))); }); };
  const render = async () => { await act(async () => root.render(<Messages />)); };
  const open = async (name = 'Arta') => click([...container.querySelectorAll('.hub-person')].find(element => element.textContent.includes(name)));

  beforeEach(() => {
    vi.clearAllMocks(); mocks.listeners.clear(); localStorage.clear();
    mocks.telegramId.mockReturnValue(1);
    mocks.friends.mockResolvedValue([{ accountId: 'peer', telegramId: 2, nickname: 'Arta' }, { accountId: 'other', telegramId: 3, nickname: 'Besa' }]);
    mocks.requests.mockResolvedValue([]); mocks.read.mockResolvedValue({ success: true });
    mocks.initialize.mockResolvedValue({ selfId: 'self', isReady: true, securityReason: null });
    mocks.prepare.mockImplementation(async (_self, peer) => readyContext(peer));
    mocks.load.mockResolvedValue([]); mocks.decrypt.mockImplementation(async (_context, rows) => rows);
    mocks.send.mockResolvedValue(row('sent-1', 'Hello privately'));
    mocks.remove.mockResolvedValue({ success: true }); mocks.clear.mockResolvedValue({ cutoffAt: new Date(NOW).toISOString() });
    mocks.accept.mockImplementation(async ctx => ({ ...ctx, canSend: true, securityReason: null }));
    mocks.reset.mockImplementation(async ctx => ({ ...ctx, canSend: true, securityReason: null }));
    container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  });
  afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); });

  it('shows real people and empty call history without invented online, unread or notification data', async () => {
    await render();
    expect(container.textContent).not.toContain('Online');
    expect(container.querySelectorAll('.hub-person')).toHaveLength(2);
    await click(button('Calls'));
    expect(container.textContent).toContain('No call activity');
    expect(container.querySelectorAll('.hub-call')).toHaveLength(0);
  });

  it('fits the portrait composer to a shrunken visual viewport, not pinch zoom or a closed keyboard', async () => {
    const viewport = Object.assign(new EventTarget(), {height: 470, offsetTop: 30, scale: 1});
    vi.stubGlobal('visualViewport', viewport);
    const portrait = Object.assign(new EventTarget(), {matches: true});
    vi.stubGlobal('matchMedia', vi.fn(() => portrait));
    vi.stubGlobal('innerHeight', 844);
    try {
      await render(); await open();
      const hub = container.querySelector('.hub-v2');
      vi.spyOn(hub, 'getBoundingClientRect').mockReturnValue({ top: 40 });
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('');
      await act(async () => byLabel('Message').focus());
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('460px');
      // Moving focus to a composer action cannot relocate it under the keyboard before click.
      await act(async () => byLabel('Choose emoji').focus());
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('460px');
      portrait.matches = false;
      await act(async () => portrait.dispatchEvent(new Event('change')));
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('');
      portrait.matches = true;
      await act(async () => byLabel('Message').focus());
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('460px');
      viewport.scale = 1.2;
      await act(async () => viewport.dispatchEvent(new Event('resize')));
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('');
      viewport.scale = 1; viewport.height = 820; viewport.offsetTop = 0;
      await act(async () => viewport.dispatchEvent(new Event('resize')));
      expect(hub.style.getPropertyValue('--hub-keyboard-height')).toBe('');
    } finally { vi.unstubAllGlobals(); }
  });

  it('offers a keyboard-accessible jump to latest without changing history or contacting the server', async () => {
    await render(); await open();
    const thread = container.querySelector('.hub-thread');
    Object.defineProperties(thread, {scrollHeight: {value: 1100}, clientHeight: {value: 400}});
    thread.scrollTop = 250;
    await act(async () => thread.dispatchEvent(new Event('scroll')));
    await click(button('Jump to latest'));
    expect(thread.scrollTop).toBe(1100); // The browser clamps the scroll position.
    expect(document.activeElement).toBe(thread);
    expect(button('Jump to latest')).toBeUndefined();
    expect(mocks.load).toHaveBeenCalledTimes(1);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('filters request cards by displayed name without hiding the total pending count', async () => {
    mocks.requests.mockResolvedValue([{requestId: 'one', fromName: 'Arta'}, {requestId: 'two', fromName: 'Besa'}]);
    await render();
    await click(container.querySelector('.hub-tabs button:nth-child(3)'));
    const input = byLabel('Search friend requests');
    await type(input, 'bes');
    expect([...container.querySelectorAll('.hub-request strong')].map(e => e.textContent)).toEqual(['Besa']);
    expect(container.querySelector('.hub-tabs button:nth-child(3) b').textContent).toBe('2');
    await type(input, 'absent');
    expect(container.textContent).toContain('No matching requests');
    await click(byLabel('Clear search'));
    expect(container.querySelectorAll('.hub-request')).toHaveLength(2);
    expect(mocks.acceptRequest).not.toHaveBeenCalled();
  });

  it('sends through encryption with chosen timer and no plaintext path', async () => {
    await render(); await open();
    await click(button('Disappearing: Off')); await click([...container.querySelectorAll('.hub-timers button')].find(element => element.textContent.includes('24 hours')));
    await type(byLabel('Message'), 'Hello privately'); await click(byLabel('Send encrypted message'));
    expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ peerId: 'peer', canSend: true }), { text: 'Hello privately', attachment: null, replyTo: null, ttlSeconds: 86400 });
    expect(container.textContent).toContain('Hello privately');
    expect(byLabel('Message').value).toBe('');
  });

  it('recovers automatically on reconnect after the conversation failed to open', async () => {
    mocks.prepare.mockRejectedValueOnce(new Error('Offline'));
    await render(); await open();
    expect(byLabel('Message').disabled).toBe(true);
    await dispatch('connect');
    expect(byLabel('Message').disabled).toBe(false);
    expect(button('Retry conversation')).toBeUndefined();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('invalidates old friend refreshes on session expiry and waits for sign-in', async () => {
    await render(); await open();
    const previous = deferred();
    mocks.friends.mockReturnValueOnce(previous.promise);
    await act(async () => window.dispatchEvent(new Event('friend-request:push')));
    await dispatch('social:authentication-required');
    await act(async () => previous.resolve([{ accountId: 'old', nickname: 'Previous account' }]));
    await dispatch('friendRequest');
    expect(mocks.friends).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toMatch(/Previous account|Arta/);
    await act(async () => window.dispatchEvent(new Event('social-auth-changed')));
    await open();
    expect(byLabel('Message').value).toBe('');
  });

  it('ignores late request and call confirmations from a previous sign-in', async () => {
    const pending = deferred();
    mocks.requests.mockResolvedValueOnce([{ requestId: 'incoming', fromName: 'Alba' }]);
    mocks.acceptRequest.mockReturnValueOnce(pending.promise);
    await render(); await open();
    await click(byLabel('Voice call Arta'));
    const onCall = mocks.emit.mock.calls[0][2];
    await click(button('Friends')); await click(button('Accept'));
    expect(mocks.acceptRequest).toHaveBeenCalledWith('incoming');
    mocks.telegramId.mockReturnValue(88);
    await act(async () => window.dispatchEvent(new Event('accountUpdated')));
    await act(async () => {
      pending.resolve({ success: true });
      onCall({ success: true, call: { roomId: 'old' } });
    });
    expect(mocks.friends.mock.calls.map(call => call[0])).toEqual([1, 88]);
    expect(listLocalCalls('self')).toEqual([]);
    expect(container.textContent).not.toContain('Friend added');
  });

  it('keeps the active draft and file on reconnect and retry without storing or resending them', async () => {
    await render(); await open();
    await type(byLabel('Message'), 'My private draft');
    const input = container.querySelector('input[type="file"]');
    const file = new File(['sample'], 'private.txt', { type: 'text/plain' });
    Object.defineProperty(input, 'files', { value: [file] });
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
    await dispatch('connect');
    expect(byLabel('Message').value).toBe('My private draft');
    expect(container.textContent).toContain(file.name);
    mocks.send.mockRejectedValueOnce(new Error('Network interrupted'));
    await click(byLabel('Send encrypted message'));
    await click(button('Retry conversation'));
    expect(byLabel('Message').value).toBe('My private draft');
    expect(container.textContent).toContain(file.name);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(localStorage)).not.toMatch(/My private draft|private.txt/);
    await open('Besa');
    expect(byLabel('Message').value).toBe('');
    expect(container.textContent).not.toContain(file.name);
  });

  it('locks repeated submits and defers reconnect until the server confirms delivery', async () => {
    const pending = deferred();
    mocks.send.mockReturnValueOnce(pending.promise);
    await render(); await open(); await type(byLabel('Message'), 'Hello once');
    const form = container.querySelector('.hub-composer');
    await act(async () => {
      for (let i = 0; i < 2; i++) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await dispatch('connect'); await dispatch('connect');
    expect(mocks.prepare).toHaveBeenCalledTimes(1);
    expect(byLabel('Send encrypted message').disabled).toBe(true);
    const sent = row('m1', 'Hello once');
    mocks.load.mockResolvedValueOnce([sent]);
    await act(async () => pending.resolve(sent));
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(byLabel('Message').value).toBe('');
    expect(container.querySelectorAll('.hub-message')).toHaveLength(1);
  });

  it('clears the previous contact when accounts change, including pending history and drafts', async () => {
    const pending = deferred();
    mocks.load.mockReturnValueOnce(pending.promise);
    await render(); await open(); await type(byLabel('Message'), 'Private');
    mocks.friends.mockResolvedValue([]);
    mocks.telegramId.mockReturnValue(77);
    await act(async () => window.dispatchEvent(new Event('telegramAuthUpdated')));
    expect(mocks.friends.mock.calls.map(call => call[0])).toEqual([1, 77]);
    await act(async () => pending.resolve([row('past', 'Previous history')]));
    expect(container.textContent).not.toMatch(/Previous history|Arta/);
    expect(byLabel('Message')).toBeNull();
    expect(mocks.prepare).toHaveBeenCalledTimes(1);
  });

  it('keeps the reading position when loading history and when a live message arrives', async () => {
    const recent = row('new', 'Recent');
    mocks.load.mockResolvedValueOnce(Object.assign([recent], { hasMore: true }))
      .mockResolvedValueOnce([row('old', 'Earlier', { createdAt: new Date(NOW - 120000).toISOString() })]);
    await render(); await open();
    const thread = container.querySelector('.hub-thread');
    Object.defineProperties(thread, {
      clientHeight: { value: 300 },
      scrollHeight: { get: () => 550 + thread.querySelectorAll('.hub-message').length * 200 }
    });
    thread.scrollTop = 15;
    await click(button('Load earlier messages'));
    expect(thread.scrollTop).toBe(215);
    await dispatch('privateMessage', row('live', 'New arrival', { createdAt: new Date(NOW).toISOString() }));
    expect(thread.scrollTop).toBe(215);
    thread.scrollTop = 850;
    await dispatch('privateMessage', row('next', 'Next arrival', { createdAt: new Date(NOW + 1).toISOString() }));
    expect(thread.scrollTop).toBeGreaterThan(850);
  });

  it('respects the composer limit without splitting emoji', async () => {
    await render(); await open();
    await type(byLabel('Message'), 'a'.repeat(1999));
    await click(byLabel('Choose emoji'));
    expect(byLabel('Add 😀').disabled).toBe(true);
    await click(byLabel('Add ⚡'));
    expect(byLabel('Message').value).toHaveLength(2000);
    expect(byLabel('Add ⚡').disabled).toBe(true);
  });

  it('deduplicates live delivery and enforces both conversation participants', async () => {
    mocks.load.mockResolvedValue([row('m1', 'Existing')]); await render(); await open();
    await dispatch('privateMessage', row('m1', 'Existing'));
    await dispatch('privateMessage', row('alien', 'Someone else', { from: 'outsider', to: 'peer' }));
    expect(container.querySelectorAll('.hub-message')).toHaveLength(1);
    expect(container.textContent).not.toContain('Someone else');
  });

  it('does not leak a delayed history response into a different conversation', async () => {
    const pending = deferred(); mocks.load.mockReturnValueOnce(pending.promise).mockResolvedValueOnce([row('besa', 'Besa message', { to: 'other' })]);
    await render(); await open(); await click(byLabel('Back to conversations')); await open('Besa');
    await act(async () => pending.resolve([row('arta', 'Arta private history')]));
    expect(container.textContent).toContain('Besa message'); expect(container.textContent).not.toContain('Arta private history');
  });

  it('uses the raw page cursor when every decoded row has expired', async () => {
    const emptyPage = Object.assign([], { hasMore: true, nextCursor: 'raw-expired-cursor' });
    mocks.load.mockResolvedValueOnce(emptyPage).mockResolvedValueOnce(Object.assign([row('older', 'Older message')], { hasMore: false, nextCursor: 'older' }));
    await render(); await open(); await click(button('Load earlier messages'));
    expect(mocks.load.mock.calls[1][1]).toEqual({ before: 'raw-expired-cursor', limit: 50 });
    expect(container.textContent).toContain('Older message'); expect(button('Load earlier messages')).toBeUndefined();
  });

  it('does not append a delayed send into the next conversation or erase its draft', async () => {
    const pending = deferred(); mocks.send.mockReturnValue(pending.promise);
    await render(); await open(); await type(byLabel('Message'), 'First chat'); await click(byLabel('Send encrypted message'));
    await click(byLabel('Back to conversations')); await open('Besa'); await type(byLabel('Message'), 'Second draft');
    await act(async () => pending.resolve(row('late-send', 'First chat')));
    expect(byLabel('Message').value).toBe('Second draft');
    expect(container.textContent).not.toContain('First chat');
  });

  it('removes expired messages and destroys reply quotes derived from them', async () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    mocks.load.mockResolvedValue([row('original', 'Secret quote', { expiresAt: new Date(NOW + 2000).toISOString() }), row('reply', 'My reply', { replyTo: { id: 'original', from: 'self' } })]);
    await render(); await open();
    expect(container.querySelector('.hub-quote').textContent).toContain('Secret quote');
    await act(async () => vi.advanceTimersByTime(2500));
    expect(container.textContent).not.toContain('Secret quote');
    expect(container.querySelector('.hub-quote').textContent).toContain('Original message unavailable');
  });

  it('keeps only reply references in newly sent payloads', async () => {
    mocks.load.mockResolvedValue([row('original', 'Do not copy this plaintext')]);
    await render(); await open(); await click(byLabel('Actions for your message')); await click(button('Reply privately'));
    await type(byLabel('Message'), 'Reply'); await click(byLabel('Send encrypted message'));
    expect(mocks.send.mock.calls[0][1].replyTo).toEqual({ id: 'original', from: 'self' });
  });

  it('deletes a sender message for everyone only after the explicit confirmation', async () => {
    mocks.load.mockResolvedValue([row('m1', 'Remove me')]); await render(); await open();
    await click(byLabel('Actions for your message')); await click([...container.querySelectorAll('.hub-option')].find(element => element.textContent.includes('Delete for everyone')));
    expect(mocks.remove).not.toHaveBeenCalled();
    await click(button('Delete for everyone'));
    expect(mocks.remove).toHaveBeenCalledWith(expect.objectContaining({ peerId: 'peer' }), 'm1', 'everyone');
    expect(container.textContent).not.toContain('Remove me');
  });

  it('does not resurrect a message whose decryption finishes after clear, while preserving newer messages', async () => {
    const pending = deferred(); mocks.decrypt.mockReturnValueOnce(pending.promise);
    await render(); await open();
    let incoming;
    await act(async () => { incoming = [...mocks.listeners.get('privateMessage')][0](row('old', 'Late old message')); });
    await dispatch('privateMessage:cleared', { withId: 'peer', cutoffAt: new Date(NOW).toISOString() });
    await act(async () => { pending.resolve([row('old', 'Late old message')]); await incoming; });
    await dispatch('privateMessage', row('new', 'After clear', { createdAt: new Date(NOW + 1000).toISOString() }));
    expect(container.textContent).not.toContain('Late old message');
    expect(container.textContent).toContain('After clear');
  });

  it('keeps post-cutoff messages received while a clear request is pending', async () => {
    const pending = deferred(); mocks.clear.mockReturnValue(pending.promise); mocks.load.mockResolvedValue([row('old', 'Before clear')]);
    await render(); await open(); await click(byLabel('Conversation options'));
    await click([...container.querySelectorAll('.hub-option')].find(element => element.textContent.includes('Clear conversation for me')));
    await click(button('Clear conversation for me'));
    await dispatch('privateMessage', row('new', 'After clear', { createdAt: new Date(NOW + 1000).toISOString() }));
    await act(async () => pending.resolve({ cutoffAt: new Date(NOW).toISOString() }));
    expect(container.textContent).not.toContain('Before clear'); expect(container.textContent).toContain('After clear');
  });

  it('pauses sending on a key change until an explicit external-code verification', async () => {
    mocks.prepare.mockResolvedValue({ ...readyContext('peer'), canSend: false, securityReason: 'KEY_CHANGED' });
    await render(); await open(); expect(byLabel('Send encrypted message').disabled).toBe(true);
    await click(button('Review key')); expect(button('Trust verified new key').disabled).toBe(true);
    await click(container.querySelector('.hub-checkbox input')); await click(button('Trust verified new key'));
    expect(mocks.accept).toHaveBeenCalledTimes(1);
  });

  it('clears decrypted state and offers reauthentication after socket authentication expires', async () => {
    mocks.load.mockResolvedValue([row('secret', 'Private existing message')]); await render(); await open();
    await type(byLabel('Message'), 'Private draft'); await dispatch('social:authentication-required', {});
    expect(container.textContent).not.toContain('Private existing message');
    expect(container.textContent).toContain('Verify your identity to continue');
    expect(byLabel('Message')).toBeNull();
  });

  it('opens read-only key help from an empty friend list and closes it on session expiry', async () => {
    mocks.friends.mockResolvedValue([]);
    mocks.initialize.mockResolvedValue({ selfId: 'self', isReady: false, securityReason: 'DEVICE_KEY_UNAVAILABLE' });
    await render();
    expect(container.querySelectorAll('.hub-person')).toHaveLength(0);
    expect(container.textContent).toContain('Your encryption key isn’t available here.');
    await click(button('About your key'));
    const sheet = byLabel('About your encryption key');
    expect(sheet.textContent).toContain('the app or browser where you first enabled encrypted messages');
    expect(sheet.textContent).toContain('not linked to your wallet');
    expect(button('Replace active key for this device')).toBeUndefined();
    await click(byLabel('Close dialog'));
    expect(byLabel('About your encryption key')).toBeNull();
    await click(button('About your key'));
    await dispatch('social:authentication-required', {});
    expect(byLabel('About your encryption key')).toBeNull();
    expect(mocks.reset).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('keeps the account key warning on cancel and failure and clears it only after setup verifies success', async () => {
    const missing = { selfId: 'self', isReady: false, securityReason: 'DEVICE_KEY_UNAVAILABLE' };
    mocks.initialize.mockResolvedValue(missing);
    mocks.prepare.mockResolvedValue({ ...readyContext('peer'), canSend: false, securityReason: missing.securityReason });
    await render(); await open();
    await click(button('Device key options'));
    await click(byLabel('Close dialog'));
    expect(mocks.reset).not.toHaveBeenCalled();
    expect(button('About your key')).toBeTruthy();
    await click(button('Device key options'));
    await click(container.querySelector('.hub-checkbox input'));
    mocks.reset.mockRejectedValueOnce(new Error('Key setup failed'));
    await click(button('Replace active key for this device'));
    expect(container.textContent).toContain('Key setup failed');
    expect(button('About your key')).toBeTruthy();
    const verification = deferred();
    mocks.initialize.mockReturnValueOnce(verification.promise);
    mocks.prepare.mockResolvedValue(readyContext('peer'));
    await click(button('Replace active key for this device'));
    expect(mocks.initialize).toHaveBeenCalledTimes(2);
    expect(button('About your key')).toBeTruthy();
    await act(async () => verification.resolve({ selfId: 'self', isReady: true, securityReason: null }));
    expect(button('About your key')).toBeUndefined();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('requires explicit missing-key confirmation before replacement', async () => {
    mocks.prepare.mockResolvedValue({ ...readyContext('peer'), canSend: false, securityReason: 'DEVICE_KEY_UNAVAILABLE' });
    await render(); await open(); await click(button('Device key options'));
    expect(button('Replace active key for this device').disabled).toBe(true);
    await click(container.querySelector('.hub-checkbox input')); await click(button('Replace active key for this device'));
    expect(mocks.reset).toHaveBeenCalledTimes(1);
  });
});

describe('local call metadata privacy', () => {
  beforeEach(() => localStorage.clear());
  it('scopes records by account, deduplicates a call and excludes media/signaling', () => {
    recordLocalCall('alice', { roomId: 'call-a', toAccountId: 'bob', toName: 'Bob', type: 'voice', sdp: 'secret', token: 'private' });
    recordLocalCall('alice', { roomId: 'call-a', toAccountId: 'bob', toName: 'Bob' }, { status: 'ended' });
    expect(listLocalCalls('alice')).toHaveLength(1); expect(listLocalCalls('bob')).toHaveLength(0);
    expect(JSON.stringify(listLocalCalls('alice'))).not.toMatch(/secret|private|sdp|token/);
    clearLocalCalls('alice', 'call-a'); expect(listLocalCalls('alice')).toEqual([]);
  });
  it('expires local call history after seven days', () => {
    recordLocalCall('alice', { roomId: 'call-a', toAccountId: 'bob', toName: 'Bob' });
    expect(listLocalCalls('alice', Date.now() + 8 * 86400000)).toEqual([]);
  });
});
