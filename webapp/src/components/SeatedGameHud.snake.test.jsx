import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SeatedGameAvatars } from './SeatedGameHud';

let host, root;
const players = [
  { index: 0, seatIndex: 1, name: 'Opponent', photoUrl: '/opponent.svg', label: 'Opponent at start' },
  { index: 1, seatIndex: 0, name: 'You', photoUrl: '/self.svg', label: 'You (you), current turn' }
];
const anchors = new Map([[0, { x: 50, y: 86, depth: 2.5 }], [1, { x: 80, y: 40, depth: 3 }]]);
const avatar = () => host.querySelector('img[data-self-player="true"]');
const seat = () => avatar().closest('[data-seat-index]');
const opponent = () => host.querySelector('[data-seat-index="1"]');
function render(props = {}) {
  act(() => root.render(<SeatedGameAvatars players={players} anchors={anchors}
    localIndex={1} turn={1} timerPct={0.6} {...props} />));
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

it('keeps center positioning by default and docks only the actual local player when requested', () => {
  render();
  expect(seat().style.left).toBe('50%');
  expect(seat().style.top).toBe('86%');
  expect(seat().style.transform).toBe('translate(-50%, -50%)');
  const baselineOpponent = opponent().outerHTML;
  const baselineAvatar = avatar().outerHTML;
  render({ localAvatarPlacement: 'bottom-left' });
  expect(seat().classList.contains('seated-game-avatar--bottom-left')).toBe(true);
  expect(seat().style.left).toBe('');
  expect(seat().style.top).toBe('');
  expect(seat().style.transform).toBe('');
  expect(opponent().outerHTML).toBe(baselineOpponent);
  expect(avatar().outerHTML).toBe(baselineAvatar);
  expect(seat().querySelector('.avatar-timer-ring')).not.toBeNull();
  expect(seat().getAttribute('aria-current')).toBe('true');
});
it('does not dock the watched opponent or alter the opponent popup', () => {
  const onPlayer = vi.fn();
  render({ localAvatarPlacement: 'bottom-left', localIndex: null, onPlayer });
  expect(host.querySelector('.seated-game-avatar--bottom-left')).toBeNull();
  expect(avatar()).toBeNull();
  act(() => opponent().querySelector('button').click());
  expect(onPlayer).toHaveBeenCalledWith(0);
});
