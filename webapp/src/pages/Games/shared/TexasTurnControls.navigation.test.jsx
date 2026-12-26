import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import TexasTurnControls from './TexasTurnControls.jsx';
import { useTexasTurn } from './useTexasTurn.js';

const base = {
  handId: 2, lastActionId: 8, stage: 'flop', currentBet: 0, actionIndex: 0,
  players: [
    { id: 'self', name: 'Ada', chips: 100, bet: 0, isHuman: true },
    { id: 'opp', name: 'Arben', chips: 90, bet: 0 }
  ]
};

let host, root, current, setTable, submit, applied, tools;
function Board({ initial }) {
  const [table, setState] = useState(initial);
  const turn = useTexasTurn(table, setState, applied, 30);
  current = table;
  setTable = setState;
  submit = turn.handleAction;
  const player = table.players[0];
  const toCall = table.currentBet - player.bet;
  return <TexasTurnControls player={player} unit="TPG" seconds={turn.turnCountdown}
    turn={turn.isHumanTurn ? turn.turnKey : null} toCall={toCall} maxRaise={player.chips - toCall}
    minRaise={10} sliderValue={20} raiseAmount={20} undoDisabled={false}
    onAction={submit} onRaise={() => submit(toCall ? 'raise' : 'bet', 20)}
    onAllIn={() => submit('raise', player.chips - toCall)} {...tools} />;
}

const mount = (initial = base) => act(() => root.render(<Board initial={initial} />));
const el = selector => host.querySelector(selector);
const button = name => el('.texas-' + name);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  tools = { onGift: vi.fn(), onVideo: vi.fn(), onTopUp: vi.fn(), onSlide: vi.fn(), onUndo: vi.fn() };
  // Match the production reveal phase. The actor index has NOT advanced yet.
  applied = vi.fn((previous, action) => ({
    ...previous, lastActionId: previous.lastActionId + 1, action, pendingActionAdvance: true
  }));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('hides gifts and TPG top-ups when the local points table omits wallet actions', () => {
  act(() => root.render(<TexasTurnControls player={base.players[0]} unit="PTS" turn={null} />));
  expect(host.textContent).toContain('100 PTS');
  expect(host.textContent).not.toMatch(/Gift|TPG/);
  expect(button('funds')).toBeNull();
});

it('accepts only the first tap in the React batch and stays locked during the 1500ms reveal', () => {
  mount();
  const check = button('call'), fold = button('fold'), oldSubmit = submit;
  expect(check.textContent).toBe('Check');
  act(() => { check.click(); fold.click(); });
  expect(current).toMatchObject({ lastActionId: 9, pendingActionAdvance: true, action: 'check' });
  expect(applied).toHaveBeenCalledTimes(1);
  expect(el('.texas-turn')).toBeNull();
  expect(el('[role="timer"]')).toBeNull();
  act(() => { vi.advanceTimersByTime(1499); oldSubmit('fold'); });
  expect(applied).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
  act(() => setTable({ ...current, stage: 'turn', pendingActionAdvance: false, currentBet: 25 }));
  expect(button('call').textContent).toContain('Call');
  expect(button('call').textContent).toContain('25 TPG');
  act(() => oldSubmit('fold'));
  expect(applied).toHaveBeenCalledTimes(1);
  act(() => button('call').click());
  expect(current.action).toBe('call');
});

it('keeps the countdown across duplicate online snapshots and resolves the timeout once', () => {
  mount();
  act(() => vi.advanceTimersByTime(24000));
  act(() => setTable({ ...base, players: base.players.map(p => ({ ...p })) }));
  expect(el('[role="timer"]').textContent).toBe('6s');
  const saved = submit;
  act(() => { vi.advanceTimersByTime(6000); saved('fold'); });
  expect(applied).toHaveBeenCalledTimes(1);
  expect(current.action).toBe('check');
  act(() => vi.advanceTimersByTime(31000));
  expect(applied).toHaveBeenCalledTimes(1);
});

it('cancels the old clock on a new hand, preserves the existing timeout action, cleans up on exit', () => {
  mount();
  const saved = submit;
  act(() => vi.advanceTimersByTime(29000));
  act(() => setTable({ ...base, handId: 3, currentBet: 10 }));
  act(() => { saved('check'); vi.advanceTimersByTime(1000); });
  expect(applied).not.toHaveBeenCalled();
  expect(el('[role="timer"]').textContent).toBe('29s');
  act(() => vi.advanceTimersByTime(29000));
  expect(current.action).toBe('fold');
  act(() => setTable(base));
  expect(vi.getTimerCount()).toBe(1);
  act(() => root.render(null));
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  ['opponent', { actionIndex: 1 }], ['showdown', { stage: 'showdown' }],
  ['folded', { players: [{ ...base.players[0], folded: true }] }],
  ['all in', { players: [{ ...base.players[0], allIn: true }] }],
  ['no chips', { players: [{ ...base.players[0], chips: 0 }] }]
])('does not accept a tap or fallback action for %s', (_, override) => {
  mount({ ...base, ...override });
  expect(el('.texas-turn')).toBeNull();
  act(() => { submit('check'); vi.advanceTimersByTime(35000); });
  expect(applied).not.toHaveBeenCalled();
});

it('offers only valid choices with a short stack and keeps the video target clear of the action group', () => {
  mount({ ...base, currentBet: 100 });
  expect(el('[type="range"]')).toBeNull();
  expect(button('raise')).toBeNull();
  expect(button('all')).toBeNull();
  expect(button('call').textContent).toContain('Call');
  expect(host.querySelectorAll('[data-self-player="true"]')).toHaveLength(1);
  expect(el('.texas-turn [data-self-player]')).toBeNull();
  act(() => { button('video').click(); button('funds').click(); el('.texas-tools button:last-of-type'); });
  expect(tools.onVideo).toHaveBeenCalledOnce();
  expect(tools.onTopUp).toHaveBeenCalledOnce();
  expect(applied).not.toHaveBeenCalled();
});

it('updates the horizontal preview without submitting until the player confirms', () => {
  mount({ ...base, currentBet: 15 });
  const range = el('[type="range"]');
  expect(range.getAttribute('aria-label')).toBe('Raise amount');
  expect(range.max).toBe('85');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(range, '37');
    range.dispatchEvent(new Event('input', { bubbles: true }));
    el('.texas-sizing button').click();
  });
  expect(tools.onSlide).toHaveBeenCalledWith(37);
  expect(tools.onUndo).toHaveBeenCalledOnce();
  expect(applied).not.toHaveBeenCalled();
  act(() => button('raise').click());
  expect(applied).toHaveBeenCalledWith(expect.anything(), 'raise', 20);
});

it('labels the existing chip top-up control with the current TPG token name', () => {
  mount();
  expect(button('funds').textContent).toBe('+ TPG');
  expect(button('funds').getAttribute('aria-label')).toBe('Top up poker chips from TPG account');
  act(() => button('funds').click());
  expect(tools.onTopUp).toHaveBeenCalledOnce();
  expect(applied).not.toHaveBeenCalled();
});
