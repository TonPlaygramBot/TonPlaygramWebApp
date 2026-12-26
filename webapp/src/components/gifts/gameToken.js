import { gearFor } from './gameGear.js';

// All artwork is local vector work. Reuse the same image at rest and in flight.
const dots = (points, r) => points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
const signs = {
  die: `<g transform="rotate(-13 60 60)"><rect x="31" y="31" width="58" height="58" rx="13"/><g fill="#172033" stroke="none">${dots(
    [
      [45, 45],
      [75, 45],
      [60, 60],
      [45, 75],
      [75, 75]
    ],
    5.7
  )}</g></g>`,
  wheel: `<circle cx="60" cy="60" r="32" fill="#121927" stroke="url(#s)" stroke-width="6"/>${Array.from({ length: 5 }, (_, i) => `<path transform="rotate(${i * 72} 60 60)" d="M55 58 49 34 56 31 65 57Z"/>`).join('')}<circle cx="60" cy="60" r="11"/><circle cx="60" cy="60" r="6" fill="url(#j)"/>`,
  skyline:
    '<path d="M25 83V53L38 50V83M43 83V36L62 27V83M68 83V45L82 47V83M86 83V61H94V83Z"/><path d="M49 44V76M56 40V76M74 53V76M31 59V76" stroke="#243144" stroke-width="3"/>',
  chip: `<circle cx="60" cy="60" r="34" fill="url(#j)" stroke="url(#s)" stroke-width="8" stroke-dasharray="14 7.36"/><circle cx="60" cy="60" r="25" fill="#111c33"/><path d="M60 39Q33 63 47 69 54 72 58 65L54 78H66L62 65Q71 77 77 64Q80 58 60 39"/>`,
  tiles: `<g transform="rotate(19 60 60)"><rect x="40" y="24" width="40" height="72" rx="7"/><path d="M41 60H79" stroke="#293244" stroke-width="3"/><g fill="#13223b" stroke="none">${dots(
    [
      [51, 34],
      [69, 49],
      [60, 42],
      [51, 69],
      [69, 69],
      [51, 85],
      [69, 85]
    ],
    4
  )}</g></g>`,
  cards:
    '<rect x="28" y="34" width="37" height="53" rx="5" transform="rotate(-18 46 60)"/><g transform="rotate(12 71 58)"><rect x="49" y="28" width="41" height="60" rx="6"/><path fill="#c52b46" stroke="none" d="M69 73Q43 47 61 46Q67 45 69 51Q74 42 81 47Q91 54 69 73Z"/></g>',
  eight:
    '<circle cx="60" cy="60" r="34" fill="#141b27" stroke="url(#s)" stroke-width="3"/><circle cx="57" cy="57" r="21"/><g fill="none" stroke="#131921" stroke-width="5" transform="rotate(-15 57 57)"><ellipse cx="57" cy="51" rx="6" ry="5"/><ellipse cx="57" cy="62" rx="8" ry="6"/></g>',
  rack: `<path d="M60 23 96 87H24Z" fill="#203333" stroke="url(#s)" stroke-width="5"/><g fill="url(#r)">${dots(
    [
      [60, 47],
      [52, 61],
      [68, 61],
      [44, 75],
      [60, 75],
      [76, 75]
    ],
    8
  )}</g>`,
  ball: '<circle cx="60" cy="60" r="34" fill="url(#j)"/><path d="M27 54Q67 54 62 94M60 26Q60 66 93 66" fill="none" stroke="#fffce4" stroke-width="5"/>',
  paddle:
    '<g transform="rotate(36 58 58)"><rect x="50" y="55" width="17" height="45" rx="4"/><ellipse cx="58" cy="48" rx="26" ry="29" fill="url(#r)" stroke="#fbe6ba" stroke-width="4"/></g><circle cx="82" cy="80" r="12"/>',
  puck: '<path d="M26 48V68C26 92 94 92 94 68V48" fill="#162133" stroke="url(#s)" stroke-width="3"/><ellipse cx="60" cy="48" rx="34" ry="19"/><ellipse cx="60" cy="48" rx="26" ry="13" fill="url(#j)"/><path d="M32 68Q61 86 88 68" fill="none" stroke="#d3efff" stroke-width="3"/>',
  ladder:
    '<g fill="none" stroke="url(#s)" stroke-width="6" transform="rotate(20 60 60)"><path d="M43 25V95M77 25V95M43 36H77M43 52H77M43 68H77M43 84H77"/></g><path d="M27 81C15 52 101 72 85 38" fill="none" stroke="url(#j)" stroke-width="8"/><ellipse cx="84" cy="36" rx="9" ry="8"/><circle cx="81" cy="34" r="2"/>',
  knight:
    '<path d="M32 88H87L82 78H40ZM42 76Q42 67 61 54L39 61 31 53 50 34V23L63 30C94 34 74 60 84 76Z"/><circle cx="52" cy="42" r="3" fill="#0e1a2c"/><path d="M67 35Q78 44 73 67" fill="none" stroke="#5a6a89" stroke-width="3"/>',
  crown:
    '<ellipse cx="60" cy="76" rx="33" ry="12" fill="url(#j)"/><ellipse cx="60" cy="68" rx="33" ry="12"/><path d="M38 60 28 33 48 48 60 27 72 48 92 33 82 60Q59 67 38 60Z" fill="url(#j)" stroke="url(#s)" stroke-width="3"/>',
  four: `<rect x="22" y="33" width="76" height="54" rx="7"/><g fill="#1f304b">${dots(
    [
      [36, 43],
      [52, 43],
      [68, 43],
      [84, 43],
      [36, 59],
      [52, 59],
      [68, 59],
      [84, 59]
    ],
    6.5
  )}</g><g fill="url(#r)">${dots(
    [
      [36, 75],
      [52, 75],
      [68, 75],
      [84, 75]
    ],
    7
  )}</g>`,
  target:
    '<circle cx="60" cy="60" r="34"/><circle cx="60" cy="60" r="27" fill="url(#r)"/><circle cx="60" cy="60" r="18"/><circle cx="60" cy="60" r="10" fill="url(#r)"/><path d="M60 60 87 33 89 21 98 21 98 33 87 33" stroke="#28344a" stroke-width="4"/>'
};
const art = new Map();
export function gameTokenUrl(gift) {
  const profile = gearFor(gift?.id);
  if (!profile) return '';
  if (art.has(gift.id)) return art.get(gift.id);
  const safe = (c) => (/^#[a-f0-9]{6}$/i.test(c) ? c : '#c7e3fe');
  const a = safe(gift.color),
    b = safe(gift.accent);
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 120 120">
  <defs>
    <linearGradient id="s" x2=".4" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#d6e0e5"/><stop offset=".7" stop-color="#8798ae"/><stop offset="1" stop-color="#fef3d5"/></linearGradient>
    <radialGradient id="r" cx=".3" cy=".2" r=".8"><stop stop-color="#ffb6ae"/><stop offset=".45" stop-color="#e43951"/><stop offset="1" stop-color="#8d122c"/></radialGradient>
    <radialGradient id="j" cx=".3" cy=".15" r=".85"><stop stop-color="#fff"/><stop offset=".25" stop-color="${b}"/><stop offset=".78" stop-color="${a}"/><stop offset="1" stop-color="#283247"/></radialGradient>
    <linearGradient id="rim" x2=".3" y2="1"><stop stop-color="${b}"/><stop offset=".45" stop-color="#38475d"/><stop offset=".51" stop-color="${a}"/><stop offset=".9" stop-color="#485367"/><stop offset="1" stop-color="${a}"/></linearGradient>
    <radialGradient id="enamel" cx=".4" cy=".1" r=".95"><stop stop-color="${a}"/><stop offset=".69" stop-color="#223249"/><stop offset=".97" stop-color="#0b1325"/></radialGradient>
    <g id="mark" fill="url(#s)" stroke="#162139" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${signs[profile.model]}</g>
  </defs>
  <circle cx="60" cy="63" r="54" fill="#090e18"/>
  <circle cx="60" cy="60" r="53" stroke="url(#rim)" stroke-width="4" fill="url(#enamel)"/>
  <circle cx="60" cy="60" r="47" stroke="${b}" opacity=".78" stroke-width="2" stroke-dasharray="1 4.9" fill="none"/>
  <use href="#mark" transform="translate(0 3)" opacity=".52"/><use href="#mark"/>
  <g fill="${b}" stroke="#1b2336">${dots(
    Array.from({ length: gift.tier }, (_, i) => [60 + 9 * (i - (gift.tier - 1) / 2), 105]),
    3.5
  )}</g></svg>`;
  // Several legacy in-game flight renderers detect the image by suffix.
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml) + '#token.svg';
  art.set(gift.id, url);
  return url;
}

// One transparent horizontal strip per game. A square crop shows a single
// collectible at the same camera angle as the 3D viewer, even without WebGL.
export function gameThumbnail(gift) {
  const profile = gearFor(gift?.id);
  if (!profile) return null;
  return {
    src: '/assets/gifts/game/' + profile.model + '.webp',
    position: (100 * profile.variant) / Math.max(1, profile.designs - 1) + '% 50%'
  };
}

export function fallbackToken(img, gift) {
  const url = gameTokenUrl(gift);
  if (url && img.getAttribute('src') !== url) img.src = url;
}
