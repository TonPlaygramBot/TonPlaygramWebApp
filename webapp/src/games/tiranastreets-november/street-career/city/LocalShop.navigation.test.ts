// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { Box3 } from 'three';
import { BusinessRoom } from './BusinessRoom';
import { fitLocalShop, localBackdrop, localWelcome, shopReference } from './localShop';
import type { BusinessDoor, BusinessKind } from '../../../tirana-street-life/businessDoor.mjs';

function door(kind: BusinessKind, trade: string, name: string, id = 'site'): BusinessDoor {
  return { id, name, kind, trade, street: '', x: 0, z: 0, nx: 0, nz: 1 };
}
const examples = [
  ['spar', door('grocery', 'supermarket', 'Spar')],
  ['big', door('grocery', 'supermarket', 'BIG market')],
  ['conad', door('grocery', 'supermarket', 'Conad')],
  ['kmy', door('grocery', 'supermarket', 'kmy', 'node/8833033917')],
  ['mulliri', door('cafe', 'cafe', 'Mulliri i vjetër')],
  ['western', door('finance', 'money_transfer', 'Western Union')],
  ['digicom', door('tech', 'telecommunication', 'digicom')],
  ['digitalb', door('tech', 'mobile_phone', 'DigitalB')]
] as const;

it.each(examples)('keeps the %s installation inside the existing sign and counter slots', (ref, site) => {
  expect(shopReference(site)).toBe(ref);
  expect(localWelcome(site)?.every(Boolean)).toBe(true);
  const counter = new BusinessRoom(13, vi.fn());
  const wall = new BusinessRoom(13, vi.fn());
  const labels = vi.fn();
  const mock = { fillRect: vi.fn(), fillText: labels };
  wall.panel = vi.fn((_x, _y, _z, _w, _h, _height, paint) =>
    paint(mock as unknown as CanvasRenderingContext2D)
  );
  try {
    expect(fitLocalShop(counter, site)).toBe(true);
    expect(localBackdrop(wall, site)).toBe(true);
    expect(wall.panel).toHaveBeenCalledTimes(1);
    expect(labels).toHaveBeenCalledTimes(2);
    counter.build();
    const b = new Box3().setFromObject(counter.group);
    expect(b.isEmpty()).toBe(false);
    expect(b.min.y).toBeCloseTo(1.045, 3);
    expect(b.max.y).toBeLessThan(1.75);
    expect(b.min.x).toBeGreaterThan(0.26);
    expect(b.max.x).toBeLessThan(1.51);
    expect(b.min.z).toBeGreaterThan(-1.82);
    expect(b.max.z).toBeLessThan(-1.18);
  } finally {
    counter.dispose();
    wall.dispose();
  }
});

it('keeps unrelated stores, unconfirmed branches and other lines of business on trade defaults', () => {
  for (const other of [
    door('grocery', 'supermarket', 'kmy'),
    door('grocery', 'supermarket', 'Spar Express'),
    door('apparel', 'clothes', 'Spar'),
    door('dining', 'restaurant', 'Mulliri Gourmet'),
    door('tech', 'electronics', 'Digicom'),
    door('finance', 'bureau_de_change', 'Western Union'),
    door('finance', 'money_transfer', 'Unionnet/Western Union')
  ]) {
    expect(shopReference(other)).toBeUndefined();
    expect(localWelcome(other)).toBeUndefined();
  }
});
