import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import MurlanPlayAssist from './MurlanPlayAssist';
import { createMurlanHand } from './murlanHand.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it('keeps the chooser above every raised 3D card across rotation and safe-area changes', () => {
  const [w, h, d] = [.312, .4368, .0078];
  const fan = createMurlanHand(w, h, 1.08, { matches: true });
  const camera = new T.PerspectiveCamera(48, 1, .1, 100);
  const table = new T.Group();
  for (let i = 0; i < 14; i++) {
    const card = new T.Object3D();
    table.add(card);
    fan.add(card, true, false, 0, 0);
  }
  for (const [width, height, inset] of [
    [568, 320, 0], [667, 375, 21], [844, 390, 21], [390, 844, 34],
    [375, 540, 0], [320, 568, 0], [568, 320, 0]
  ]) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const clearance = fan.resize(width, height, inset);
    fan.update(camera, table, 500);
    for (const card of table.children) {
      for (const x of [-w / 2, w / 2]) {
        const front = card.localToWorld(new T.Vector3(x, h / 2, d / 2)).project(camera);
        expect((1 + front.y) * height / 2).toBeLessThan(clearance);
      }
    }
    // Two 44px rows, gap, padding and border, plus the separate controls.
    if (width === 568) expect(height - clearance).toBeGreaterThanOrEqual(102 + 44 + 8);
  }
});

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
