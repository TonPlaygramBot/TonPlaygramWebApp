import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LeaderboardCard from './LeaderboardCard.jsx';

const api = vi.hoisted(() => ({
  getLeaderboard: vi.fn(), listFriends: vi.fn(), listFriendRequests: vi.fn(),
  sendFriendRequest: vi.fn(),
}));
vi.mock('../utils/api.js', () => ({
  ...api,
  getOnlineCount: async () => ({ count: 0 }), getOnlineUsers: async () => ({}),
  fetchTelegramInfo: async () => ({}), getProfile: async () => ({}),
  getWatchCount: async () => ({ count: 0 }), pingOnline: async () => ({}),
  getAccountInfo: async () => ({}), getSnakeResults: async () => ({ results: [] }),
}));
vi.mock('../utils/telegram.js', () => ({
  getTelegramId: () => '11', getPlayerId: () => '100', getTelegramPhotoUrl: () => '',
}));
vi.mock('../utils/avatarUtils.js', () => ({
  getAvatarUrl: () => '', saveAvatar: () => {}, loadAvatar: () => '',
}));
vi.mock('../utils/socket.js', () => ({
  socket: { on: () => {}, off: () => {}, emit: () => {}, connect: () => {}, connected: true },
}));
vi.mock('./LoginOptions.jsx', () => ({ default: () => null }));
vi.mock('./InvitePopup.jsx', () => ({ default: () => null }));
vi.mock('./RoomSelector.jsx', () => ({ default: () => null }));
vi.mock('./GiftPopup.jsx', () => ({ default: () => null }));
vi.mock('./GiftIcon.jsx', () => ({ default: () => null }));
vi.mock('../utils/nftGifts.js', () => ({ NFT_GIFTS: [] }));
vi.mock('../config/gamesCatalog.js', () => ({ default: [], inviteGamesCatalog: [] }));
vi.mock('../config/gameAssets.js', () => ({ getGameThumbnail: () => '' }));
vi.mock('../utils/gameInviteUrl.js', () => ({ getGameInvitePath: () => '' }));

let host, root;
const button = (label) => [...document.querySelectorAll('button')].find((node) => node.textContent.trim() === label);
const open = async () => {
  await act(async () => root.render(<LeaderboardCard />));
  await act(async () => host.querySelector('tbody tr').click());
};
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  api.getLeaderboard.mockResolvedValue({ users: [{ telegramId: '22', accountId: '200', nickname: 'Rival', balance: 100 }] });
  api.listFriends.mockResolvedValue([]);
  api.listFriendRequests.mockResolvedValue([]);
  api.sendFriendRequest.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('Games leaderboard friend requests', () => {
  it('blocks duplicate taps and confirms only after the server succeeds', async () => {
    let finish;
    api.sendFriendRequest.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await open();
    await act(async () => { button('Add friend').click(); button('Add friend').click(); });
    expect(button('Sending…').disabled).toBe(true);
    expect(document.body.textContent).not.toContain('Waiting for acceptance');
    expect(api.sendFriendRequest).toHaveBeenCalledExactlyOnceWith('11', '22');
    await act(async () => finish({ success: true }));
    expect(button('Request sent').disabled).toBe(true);
    expect(document.querySelector('[role="status"]').textContent).toContain('Waiting for acceptance');
  });

  it('restores an already sent request from the server without offering another send', async () => {
    api.listFriendRequests.mockResolvedValue([{ fromId: '11', toId: '22', status: 'pending' }]);
    await open();
    expect(button('Request sent').disabled).toBe(true);
    expect(api.sendFriendRequest).not.toHaveBeenCalled();
  });

  it('distinguishes an incoming request from one already sent', async () => {
    api.listFriendRequests.mockResolvedValue([{ fromId: '22', toId: '11' }]);
    await open();
    expect(button('Request received').disabled).toBe(true);
    expect(document.querySelector('[role="status"]').textContent).toContain('Open Messages');
    expect(button('Request sent')).toBeUndefined();
  });

  it('keeps failures visible and allows retry instead of falsely confirming', async () => {
    api.sendFriendRequest.mockRejectedValueOnce(new Error('Network disconnected')).mockResolvedValueOnce({ success: true });
    await open();
    await act(async () => button('Add friend').click());
    expect(document.querySelector('[role="alert"]').textContent).toContain('Network disconnected');
    expect(button('Request sent')).toBeUndefined();
    await act(async () => button('Add friend').click());
    expect(button('Request sent').disabled).toBe(true);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
});
