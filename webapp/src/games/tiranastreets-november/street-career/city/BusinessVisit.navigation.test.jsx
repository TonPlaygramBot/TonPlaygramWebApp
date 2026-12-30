import { afterEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import BusinessVisit from './BusinessVisit';
import { CITY_VENUES } from './venues.mjs';

const room = vi.hoisted(() => ({ greet: vi.fn(), dispose: vi.fn(), stop: vi.fn(), invalidate: vi.fn() }));
vi.mock('./BusinessInterior', () => ({
  BusinessInterior: class {
    constructor(_door, _night, _source, onNear) {
      onNear(true);
      return room;
    }
  }
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.replaceChildren();
});

it.each([true, false])('recommends a real nearby game without overwriting existing GPS (%s)', (existing) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const proto = Object.getPrototypeOf(document.createElement('dialog'));
  const open = proto.showModal,
    close = proto.close;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  const mount = document.body.appendChild(document.createElement('div'));
  const root = createRoot(mount);
  const release = vi.fn(),
    leave = vi.fn();
  const game = {
    renderer: { atmosphere: { current: { night: 0 } } },
    canVisit: true,
    showClub: vi.fn(() => release),
    destination: existing ? { id: 'parcel' } : null,
    setDestination: vi.fn()
  };
  try {
    const door = { kind: 'bakery', name: 'Byrektore', x: 909.039, z: 223.85 };
    act(() => {
      root.render(<BusinessVisit game={game} door={door} onClose={leave} />);
    });
    act(() => mount.querySelector('.tl-visit-controls button').click());
    expect(room.greet).toHaveBeenCalledTimes(1);
    const route = mount.querySelector('.tl-visit-route');
    if (existing) {
      expect(route).toBeNull();
      act(() => mount.querySelector('header button').click());
      expect(game.setDestination).not.toHaveBeenCalled();
    } else {
      game.destination = { id: 'parcel' };
      act(() => route.click());
      expect(game.setDestination).not.toHaveBeenCalled();
      game.destination = null;
      act(() => route.click());
      const { id, name, x, z } = CITY_VENUES.find((v) => v.id === 'park-1291703569');
      expect(game.setDestination).toHaveBeenCalledWith({ id, name, x, z });
    }
    expect(leave).toHaveBeenCalledTimes(1);
  } finally {
    act(() => {
      root.unmount();
    });
    proto.showModal = open;
    proto.close = close;
  }
  expect(game.showClub).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
  expect(room.dispose).toHaveBeenCalledTimes(1);
});
