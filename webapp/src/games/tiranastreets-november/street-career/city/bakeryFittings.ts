import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { observedShops, type ShopPaint } from '../../../tirana-street-life/observedShops';
import type { BusinessRoom } from './BusinessRoom';

// The colours of the two signs come from dated exterior observations.
// The fittings and selection of products are interpretations of the trade.
export function bakeryStyle(door: BusinessDoor) {
  if (door.kind !== 'bakery' || door.id === 'user-byrektore-unit2') return;
  const bread = door.trade === 'bakery';
  const pastry = door.trade === 'pastry';
  if (!bread && !pastry && door.trade !== 'confectionery' && door.trade !== 'chocolate') return;
  const observed = (bread && door.id === 'node/11987175338') || (pastry && door.id === 'node/4975622448');
  const sign = observed ? observedShops.find((s) => s.id === door.id && s.name === door.name) : undefined;
  const seating = bread ? { seat: 0xc18140, table: 0xffdfae } : { seat: 0x9b4148, table: 0xfff0e0 };
  return { bread, pastry, sign, seating };
}

export function bakerySign(r: BusinessRoom, sign: ShopPaint) {
  r.panel(0, 2.21, -3.064, 2.68, 0.46, 128, (ctx) => {
    ctx.fillStyle = sign.bg;
    ctx.fillRect(0, 0, 768, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = sign.fg;
    if (sign.style === 'script') {
      ctx.font = 'italic bold 89px "Brush Script MT", Georgia, serif';
      ctx.fillText(sign.name, 384, 50, 640);
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText((sign.subtitle ?? '').split('').join(' '), 384, 108, 480);
    } else {
      ctx.font = '96px "Arial Narrow", sans-serif';
      ctx.fillText(sign.name.toUpperCase().split('').join(' '), 384, 60, 382);
      ctx.fillRect(0, 116, 768, 8);
    }
  });
}

type Style = NonNullable<ReturnType<typeof bakeryStyle>>;
const cream = 0xffeed0,
  bronze = 0xca985b,
  cocoa = 0x562a1d;

// Height is measured from the top of the shelf. Keep the front of the stock
// behind the light strip and the top below the next shelf, 453 mm above.
export function bakeryShelf(r: BusinessRoom, style: Style, x: number, base: number, accent: number) {
  const z = -3.068;
  r.box(style.bread ? 0x5d3720 : 0x62423b, x, base + 0.226, -3.246, 0.895, 0.451, 0.025);
  for (const side of [-1, 1])
    r.part('wood', 0xffdfae, x + side * 0.443, base + 0.226, -3.076, 0.024, 0.451, 0.368);
  if (style.bread) {
    const tall = base > 1.9 || (base < 1.4 && x < 0);
    r.part('wood', 0xc48e5b, x, base + 0.015, z, 0.836, 0.03, 0.286);
    for (const side of [-1, 1])
      r.part('wood', 0xdaab72, x + side * 0.41, base + 0.075, z, 0.018, 0.15, 0.285);
    if (tall) {
      for (let i = -3; i <= 3; i++) {
        const h = 0.33 + r.random() * 0.066;
        const cx = x + i * 0.109;
        r.part('fruit', i % 2 ? 0xc77a32 : 0xf2b553, cx, base + 0.03 + h / 2, z, 0.108, h, 0.122);
        for (const f of [0.45, 0.63, 0.81])
          r.box(
            0xffd987,
            cx,
            base + 0.03 + h * f,
            z + (f > 0.8 ? 0.043 : 0.056),
            0.058,
            0.012,
            0.014,
            0,
            0,
            0.42
          );
      }
    } else {
      for (let i = -1; i <= 1; i++) {
        const cx = x + i * 0.263;
        r.part('fruit', i ? 0xb0602b : 0xe29f46, cx, base + 0.129, z, 0.267, 0.198, 0.254);
        for (const dx of [-0.043, 0, 0.043])
          r.box(cream, cx + dx, base + (dx ? 0.217 : 0.225), z, 0.016, 0.014, 0.092, 0, 0.4);
      }
    }
    for (const dy of [0.048, 0.103]) r.part('wood', 0xffda98, x, base + dy, z + 0.149, 0.84, 0.044, 0.012);
    return;
  }
  if (style.pastry && base > 1.4 && base < 1.9) {
    // Two cakes on footed stands.
    for (const side of [-1, 1]) {
      const cx = x + 0.201 * side;
      const dark = side * x > 0;
      const disc = (tint: number, dy: number, w: number, h: number) =>
        r.part('round', tint, cx, base + dy, z, w, h, w);
      disc(bronze, 0.009, 0.159, 0.018);
      disc(bronze, 0.061, 0.048, 0.086);
      disc(cream, 0.114, 0.296, 0.02);
      disc(dark ? cocoa : 0xf49e91, 0.193, 0.255, 0.138);
      disc(dark ? 0x321910 : cream, 0.274, 0.26, 0.024);
      for (let i = -1; i <= 1; i++)
        r.part('fruit', 0xb91c3b, cx + i * 0.044, base + 0.306, z + 0.047, 0.045, 0.045, 0.045);
    }
    return;
  }
  // Boxes of different heights, folded lids and ribbon.
  for (let i = -1; i <= 1; i++) {
    const cx = x + i * 0.282;
    const layers = i === 0 ? (base > 1.9 ? 3 : 2) : base > 1.9 ? 2 : 3;
    for (let j = 0; j < layers; j++) {
      const dy = base + 0.124 * j;
      const tint = (i + j) % 2 ? cream : style.pastry ? 0xefab9b : cocoa;
      r.box(tint, cx, dy + 0.05, z, 0.247, 0.1, 0.22);
      r.box(tint, cx, dy + 0.112, z, 0.257, 0.024, 0.23);
      r.box(tint === cream ? accent : bronze, cx - 0.056, dy + 0.062, z + 0.113, 0.023, 0.124, 0.009);
    }
  }
}

// Shallow badge under the serving point, clear of the attendant and aisle.
export function bakeryBadge(r: BusinessRoom, style: Style, accent: number) {
  const y = 0.53;
  r.part('round', bronze, 0, y, -1.184, 0.51, 0.026, 0.51, Math.PI / 2);
  r.part('round', accent, 0, y, -1.166, 0.47, 0.014, 0.47, Math.PI / 2);
  for (const side of [-1, 1]) {
    r.box(bronze, side * 0.884, y, -1.192, 1.174, 0.011, 0.009);
    if (style.bread) {
      for (let i = 0; i < 3; i++)
        r.box(cream, side * 0.046, y - 0.051 + i * 0.075, -1.152, 0.037, 0.097, 0.015, 0, 0, -side * 0.87);
    }
  }
  if (style.bread) r.box(bronze, 0, y - 0.033, -1.152, 0.012, 0.279, 0.015);
  else {
    for (let i = 0; i < 3; i++)
      r.box(i === 1 ? 0xf69b90 : cream, 0, y - 0.085 + i * 0.062, -1.152, 0.279 - i * 0.051, 0.05, 0.015);
    r.part('fruit', bronze, 0, y + 0.117, -1.155, 0.077, 0.077, 0.026);
  }
}

// Shallow illuminated joinery above the two tables. Everything stays within
// the old wall panel footprint and shares the furniture's existing batches.
export function bakeryWall(r: BusinessRoom, style: Style, side: number, accent: number) {
  for (const z of [0, 1.715]) {
    r.part('wood', 0xc99468, side * 2.657, 1.86, z, 0.083, 1.09, 1.177);
    r.box(accent, side * 2.609, 1.86, z, 0.015, 0.98, 1.07);
    r.part('glow', 0xffdfaa, side * 2.594, 2.326, z, 0.019, 0.013, 0.956);
    for (let i = -1; i <= 1; i++) {
      const cz = z + 0.278 * i;
      const cy = 1.862 - Math.abs(i) * 0.092;
      if (style.bread) {
        r.box(bronze, side * 2.596, cy - 0.084, cz, 0.008, 0.44, 0.014);
        for (const dir of [-1, 1])
          for (let j = 0; j < 3; j++)
            r.box(0xecc384, side * 2.592, cy + 0.113 * j, cz + dir * 0.049, 0.009, 0.129, 0.045, dir * 0.74);
      } else {
        // Tiered pastry inlay on a brass cake stand.
        const bottom = cy - 0.115;
        r.box(bronze, side * 2.594, bottom, cz, 0.012, 0.024, 0.251);
        r.box(bronze, side * 2.594, bottom - 0.063, cz, 0.012, 0.103, 0.023);
        r.box(bronze, side * 2.594, bottom - 0.125, cz, 0.012, 0.022, 0.159);
        for (let j = 0; j < 3; j++)
          r.box(
            j === 1 ? 0xf69b90 : cream,
            side * 2.594,
            bottom + 0.058 + j * 0.087,
            cz,
            0.012,
            0.076,
            0.207 - j * 0.033
          );
        r.part('fruit', bronze, side * 2.594, bottom + 0.327, cz, 0.017, 0.091, 0.091);
      }
    }
  }
}
