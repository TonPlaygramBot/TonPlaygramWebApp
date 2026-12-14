import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import MurlanPlayAssist from './MurlanPlayAssist';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it('keeps the local rack accessible, distinguishes jokers and restores focus on Escape', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const props = {
    hand: [
      { id: '3s', rank: '3', suit: '♠' },
      { id: 'b', rank: 'JB' },
      { id: 'r', rank: 'JR' }
    ],
    selected: ['3s'],
    label: (card) => card.rank,
    message: 'Open with 3♠',
    onToggle: vi.fn(),
    onHint: vi.fn()
  };
  try {
    await act(async () => root.render(<MurlanPlayAssist {...props} />));
    const toggle = host.querySelector('[aria-expanded]');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await act(async () => toggle.click());
    const buttons = [...host.querySelectorAll('[aria-pressed]')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      '3 of spades',
      'Black joker',
      'Red joker'
    ]);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    await act(async () => {
      buttons[0].click();
      buttons[2].click();
      buttons[1].focus();
      buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(props.onToggle.mock.calls).toEqual([
      [['3s'], false],
      [['r'], true]
    ]);
    expect(host.querySelector('[aria-pressed]')).toBeNull();
    expect(document.activeElement).toBe(toggle);
    const hint = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Hint');
    hint.click();
    expect(props.onHint).toHaveBeenCalledOnce();
    await act(async () =>
      root.render(<MurlanPlayAssist {...props} error="No legal play. Press Pass." />)
    );
    expect(host.querySelector('[role="status"]').textContent).toMatch(/Press Pass/);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
