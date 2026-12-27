// The same local numbering is printed on the board, used in the move tray
// and inverted for pointer picking. Both seats bring their men home at near right.
export const STEP = 0.096;
export const HALF_BAR = 0.052;
export const BED = 0.036;
export const DISC = 0.022;
export const BAR = -1,
  OFF = 24;
export const localPoint = (seat, point) =>
  point === BAR || point === OFF || !seat ? point : 23 - point;
export const labelPoint = (seat, p) =>
  p === OFF ? 'Off' : p === BAR ? 'Bar' : String(localPoint(seat, p) + 1);
export function fileX(column) {
  return (column < 6 ? -1 : 1) * (HALF_BAR + Math.abs(column - 5.5) * STEP);
}

export function checkerPosition(seat, owner, p, index) {
  const home = seat === owner ? 1 : -1;
  if (p === OFF) return [home * 0.666, BED + 0.029, home * (0.445 - index * 0.028)];
  const point = localPoint(seat, p);
  const row = index % 5;
  const column = point < 12 ? 11 - point : point - 12;
  const side = point === BAR ? home : point < 12 ? 1 : -1;
  return [
    point === BAR ? 0 : fileX(column),
    BED + DISC * (Math.floor(index / 5) + 0.5) + (point === BAR ? 0.029 : 0),
    side * (0.444 - row * 0.087)
  ];
}

export function pointAt(seat, x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 0.72 || Math.abs(z) > 0.58)
    return null;
  if (Math.abs(x) < HALF_BAR) return BAR;
  if (Math.abs(x) > HALF_BAR + STEP * 6) return x > 0 && z > 0 ? OFF : null;
  const i = Math.min(5, Math.floor((Math.abs(x) - HALF_BAR) / STEP));
  const column = x > 0 ? i + 6 : 5 - i;
  return localPoint(seat, z > 0 ? 11 - column : 12 + column);
}

// When two dice can take off the same man prefer the exact distance.
// Both choices stay explicit in the accessible move list.
export function matchTarget(moves, from, to, preferred) {
  const valid = moves.filter((m) => m.from === from && m.to === to);
  return valid.find((m) => m.die === preferred) ?? valid.sort((a, b) => a.die - b.die)[0];
}
export const FINISHES = {
  club: {
    name: 'Emerald',
    felt: '#13564c',
    points: ['#dbb57b', '#122a33'],
    piece: ['#fff0d3', '#b22a32'],
    wood: '#773f27',
    chair: '#35302d'
  },
  ocean: {
    name: 'Sapphire',
    felt: '#1b405d',
    points: ['#b4def3', '#102035'],
    piece: ['#fffaff', '#e44729'],
    wood: '#492d2a',
    chair: '#19344b'
  },
  dusk: {
    name: 'Burgundy',
    felt: '#722d3e',
    points: ['#ebc699', '#361b25'],
    piece: ['#ffe8c2', '#183444'],
    wood: '#724629',
    chair: '#472329'
  }
};
export const DICE = {
  ivory: { name: 'Ivory', body: '#fff6e5', pip: '#121719', rim: '#dfab59' },
  onyx: { name: 'Onyx', body: '#121726', pip: '#ffffff', pipEmissive: '#eceef8', rim: '#ffcd70' },
  jade: { name: 'Jade', body: '#0d564e', pip: '#fff3ce', pipEmissive: '#fff3ce', rim: '#c39b5f' }
};
