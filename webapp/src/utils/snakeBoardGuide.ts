export type SquareGuide = {
  kind: 'snake' | 'ladder' | 'bonus' | 'finish' | 'tile';
  from: number;
  to: number;
  bonus: boolean;
};

// The renderer and tap preview read the same jump maps. The end of a climb
// can have a reward of its own, especially on multiplayer boards.
export function snakeSquareGuides(
  size: number, snakes: number[][], ladders: number[][], bonuses: Record<number, number> = {}
) {
  const guides = new Map<number, SquareGuide>();
  for (let from = 1; from <= size; from++) {
    const bonus = from < size && bonuses[from] > 0;
    guides.set(from, {
      kind: from === size ? 'finish' : bonus ? 'bonus' : 'tile', from, to: from, bonus
    });
  }
  const addRoutes = (pairs: number[][], kind: 'snake' | 'ladder') => {
    for (const [from, to] of pairs) {
      if (!guides.has(from) || from === size || !guides.has(to)) continue;
      if (kind === 'snake' ? to >= from : to <= from) continue;
      guides.set(from, { kind, from, to, bonus: to < size && bonuses[to] > 0 });
    }
  };
  addRoutes(ladders, 'ladder');
  addRoutes(snakes, 'snake');
  return guides;
}

export const snakeGuideColors = {
  snake: '#ff765d', ladder: '#47f5c2', bonus: '#ffcf47', finish: '#ffe193', tile: '#b7e4ff'
};

// Paint the cue in the existing label texture. No extra meshes, lights or
// transparent layers per square. Distinguish the direction even in grayscale.
export function paintSnakeBadge(ctx: CanvasRenderingContext2D, size: number, kind: SquareGuide['kind']) {
  if (kind === 'tile' || kind === 'finish') return;
  const x = size * .81;
  const y = size * .19;
  const r = size * .18;
  ctx.beginPath();
  if (kind === 'bonus') ctx.rect(x - r, y - r, r * 2, r * 2);
  else ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = snakeGuideColors[kind];
  ctx.fill();
  ctx.strokeStyle = '#071527';
  ctx.lineWidth = size * .022;
  ctx.stroke();
  ctx.fillStyle = '#071527';
  if (kind === 'bonus') {
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x + dx * r * .42, y + dy * r * .42, r * .21, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  } else {
    const sign = kind === 'snake' ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(x, y + sign * r * .67);
    ctx.lineTo(x + .7 * r, y - sign * r * .47);
    ctx.lineTo(x - .7 * r, y - sign * r * .47);
    ctx.closePath();
    ctx.fill();
  }
}
