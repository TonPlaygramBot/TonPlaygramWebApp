import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoyaleLobby, { BowlingRoyaleLobby } from './PrivateRoyaleLobby.jsx';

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
  it('shows Bowling without presenting unfinished modes as playable', () => {
    draw(<BowlingRoyaleLobby />);
    expect(host.querySelector('h1').textContent).toBe('Bowling Royale');
    expect(host.textContent).toContain('TEN-PIN BOWLING');
    expect(host.querySelector('.rrl--lanes')).toBeTruthy();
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
    draw(<PrivateRoyaleLobby gameId="unknown-game" adapters={{ ai: Runtime }} />);
    expect(host.querySelector('h1')).toBeNull();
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
    draw(<BowlingRoyaleLobby onClose={onClose} adapters={{ ai: Runtime }} />);
    click(button('Back to game selection'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(Runtime).not.toHaveBeenCalled();
  });
});
