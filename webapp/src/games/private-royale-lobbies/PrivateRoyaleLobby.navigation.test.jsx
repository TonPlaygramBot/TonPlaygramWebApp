import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoyaleLobby, { BowlingRoyaleLobby, RooftopRoyaleLobby } from './PrivateRoyaleLobby.jsx';

let host, root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});
const draw = (node) => act(() => root.render(node));
const button = (name) => [...host.querySelectorAll('button')].find(el => el.getAttribute('aria-label') === name || el.textContent === name);
const click = (el) => act(() => el.click());

describe('unpublished Royale lobbies', () => {
  it.each([
    [BowlingRoyaleLobby, 'Bowling Royale', 'TEN-PIN BOWLING', 'roofs'],
    [RooftopRoyaleLobby, 'Rooftop Royale', 'ROOFTOP PARKOUR', 'lanes']
  ])('shows its own portrait lobby without presenting unfinished modes as playable', (Lobby, title, kind, otherArt) => {
    draw(<Lobby />);
    expect(host.querySelector('h1').textContent).toBe(title);
    expect(host.textContent).toContain(kind);
    expect(host.querySelector('.rrl--' + otherArt)).toBeNull();
    expect([...host.querySelectorAll('h3')].map(el => el.textContent)).toEqual(['VS AI', 'Career', 'Online']);
    expect([...host.querySelectorAll('.rrl-unavailable')]).toHaveLength(3);
    expect(host.querySelectorAll('button')).toHaveLength(0);
  });

  it('launches only a supplied adapter, then returns to the same lobby', () => {
    const Runtime = vi.fn(({ onExit, mode, gameId }) => <button onClick={onExit}>{gameId + ':' + mode}</button>);
    draw(<BowlingRoyaleLobby adapters={{ ai: Runtime, online: {} }} />);
    expect(button('Play Online')).toBeUndefined();
    click(button('Play VS AI'));
    expect(Runtime.mock.calls[0][0]).toMatchObject({ gameId: 'bowling-royale', mode: 'ai' });
    click(button('bowling-royale:ai'));
    expect(host.querySelector('h1').textContent).toBe('Bowling Royale');
    expect(button('Play VS AI')).toBeTruthy();
  });

  it('does not invoke inactive adapters or retain a previous game session', () => {
    const Runtime = vi.fn(() => <div>IN MATCH</div>);
    const Career = vi.fn(() => <div>IN CAREER</div>);
    draw(<PrivateRoyaleLobby gameId="bowling-royale" adapters={{ ai: Runtime, career: Career }} />);
    expect(Runtime).not.toHaveBeenCalled();
    expect(Career).not.toHaveBeenCalled();
    click(button('Play VS AI'));
    expect(host.textContent).toContain('IN MATCH');
    draw(<PrivateRoyaleLobby gameId="rooftop-royale" adapters={{ ai: Runtime }} />);
    expect(host.querySelector('h1').textContent).toBe('Rooftop Royale');
    expect(host.textContent).not.toContain('IN MATCH');
  });

  it('ignores inherited adapters and unsupported route IDs', () => {
    const Runtime = vi.fn();
    draw(<BowlingRoyaleLobby adapters={Object.create({ ai: Runtime })} />);
    expect(button('Play VS AI')).toBeUndefined();
    draw(<PrivateRoyaleLobby gameId="__proto__" adapters={{ ai: Runtime }} />);
    expect(host.innerHTML).toBe('');
    expect(Runtime).not.toHaveBeenCalled();
  });

  it('operates the back control without starting a mode', () => {
    const onClose = vi.fn(), Runtime = vi.fn();
    draw(<RooftopRoyaleLobby onClose={onClose} adapters={{ ai: Runtime }} />);
    click(button('Back to game selection'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(Runtime).not.toHaveBeenCalled();
  });
});
