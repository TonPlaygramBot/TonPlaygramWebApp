import * as T from 'three';
import { BED, DISC, FINISHES, STEP, checkerPosition, fileX } from '../../../backgammon/layout.mjs';
import { createGame } from '../../../backgammon/rules.mjs';
import { buildArenaChair } from '../../../shared/arenaFurniture.js';
import { boardOctagon, boardSeatDistance, SNAKE_SEATING } from '../../../shared/boardTableLayout.js';
import { createMurlanStyleTable, TABLE_SHAPE_OPTIONS } from '../../../../utils/murlanTable.js';
import {
  createLudoPremiumBoardCarrier,
  createLudoPremiumTileGeometry
} from '../../../../utils/ludoPremiumBoardSurface';

const colors = [0xbd262d, 0x1a9065, 0x265abb, 0xffbb27];
const ivory = 0xffedd2;
function batch(root: T.Group, g: T.BufferGeometry, cells: number[][]) {
  const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.45 }), cells.length);
  cells.forEach(([x, y, z, color, sx = 1, sy = 1, sz = 1], i) => {
    m.setMatrixAt(i, new T.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z));
    m.setColorAt(i, new T.Color(color));
  });
  root.add(m);
}
// Match the playable board's opening and colours without its textures or animation loop.
function oligarchs(root: T.Group) {
  root.name = 'OLIGARCHS – Shqipëri';
  const cells = [[0, 0.018, 0, 0xaa7531, 0.91, 0.036, 0.91], [0, 0.037, 0, 0x111923, 0.894, 0.004, 0.894]];
  for (let i = 0; i < 32; i++) {
    const t = (i % 8 - 4) * 0.098;
    const [x, z] = [[-t, .392], [-.392, -t], [t, -.392], [.392, t]][Math.floor(i / 8)];
    cells.push([x, .04, z, i % 8 ? 0x364156 : 0xe2b561, .091, .004, .091]);
  }
  batch(root, new T.BoxGeometry(), cells);
  batch(root, new T.CylinderGeometry(.011, .018, .055, 10),
    [0x50e2d3, 0xfd7668, 0xad92ff, 0xffc653].map((c, i) =>
      [.37 + (i % 2) * .044, .07, .37 + Math.floor(i / 2) * .044, c]));
}

function backgammon(root: T.Group) {
  root.name = 'Backgammon opening';
  root.scale.setScalar(0.74);
  const hex = (color: string) => new T.Color(color).getHex();
  const palette = FINISHES.club;
  const wood = hex(palette.wood);
  const pointColors = palette.points.map(hex);
  const checkerColors = palette.piece.map(hex);
  const boxes = [
    [0, BED / 2, 0, hex(palette.felt), 1.26, BED, 1],
    [0, BED + 0.014, 0, wood, 0.1, 0.028, 1]
  ];
  const pips: number[][] = [];
  for (const side of [-1, 1]) {
    boxes.push(
      [side * 0.66, 0.034, 0, wood, 0.06, 0.068, 1],
      [0, 0.034, side * 0.53, wood, 1.38, 0.068, 0.06],
      [0, 0.069, side * 0.53, 0xdba959, 1.36, 0.002, 0.006],
      [0.3 + side * 0.05, BED + 0.032, 0, ivory, 0.064, 0.064, 0.064]
    );
    for (const n of side < 0 ? [0] : [-1, 0, 1])
      pips.push([0.3 + side * 0.05 + n * 0.017, BED + 0.065, n * 0.017, 0x171923]);

    // Reverse the base vertices on the far row so both faces point upwards.
    const half = side * STEP * 0.47;
    const triangle = new T.BufferGeometry();
    triangle.setAttribute('position', new T.Float32BufferAttribute([
      -half, 0, side * 0.49, half, 0, side * 0.49, 0, 0, side * 0.076
    ], 3));
    triangle.computeVertexNormals();
    batch(root, triangle, Array.from({ length: 12 }, (_, i) => [
      fileX(i), BED + 0.0005, 0, pointColors[(i + (side > 0 ? 1 : 0)) % 2]
    ]));
  }
  batch(root, new T.BoxGeometry(), boxes);
  batch(root, new T.CylinderGeometry(0.005, 0.005, 0.002, 8), pips);
  const checkers: number[][] = [];
  for (const [point, count] of createGame().points.entries()) {
    const owner = count > 0 ? 0 : 1;
    for (let i = 0; i < Math.abs(count); i++)
      checkers.push([...checkerPosition(0, owner, point, i), checkerColors[owner]]);
  }
  batch(root, new T.CylinderGeometry(0.041, 0.043, DISC, 20), checkers);
}
function ludo(root: T.Group) {
  const unit = 0.062,
    tiles: number[][] = [],
    pawns: number[][] = [];
  root.add(createLudoPremiumBoardCarrier(15, unit));
  for (let x = -7; x <= 7; x++)
    for (let z = -7; z <= 7; z++) {
      const ax = Math.abs(x),
        az = Math.abs(z);
      let color = ivory;
      if (ax > 1 && az > 1) {
        color = colors[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)];
        if (ax >= 3 && ax <= 6 && az >= 3 && az <= 6) color = ivory;
      } else if (ax <= 1 && az <= 1) color = 0xba8841;
      else if ((x === 0 && az < 7) || (x === 1 && z === -6) || (x === -1 && z === 6))
        color = colors[z < 0 ? 1 : 2];
      else if ((z === 0 && ax < 7) || (z === -1 && x === -6) || (z === 1 && x === 6))
        color = colors[x < 0 ? 0 : 3];
      tiles.push([x * unit, 0.011, z * unit, color]);
    }
  for (const x of [-5.5, -3.5, 3.5, 5.5])
    for (const z of [-5.5, -3.5, 3.5, 5.5])
      pawns.push([x * unit, 0.017, z * unit, colors[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)]]);
  batch(root, createLudoPremiumTileGeometry(unit * 0.974, 0.012), tiles);
  batch(
    root,
    new T.LatheGeometry(
      [
        [0, 0],
        [0.026, 0],
        [0.026, 0.01],
        [0.018, 0.016],
        [0.012, 0.041],
        [0.02, 0.052],
        [0.016, 0.068],
        [0, 0.074]
      ].map(([x, y]) => new T.Vector2(x, y)),
      16
    ),
    pawns
  );
}
function board(root: T.Group, slug: string) {
  const pieces: number[][] = [],
    base: number[][] = [];
  if (slug === 'domino-royal') {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.092;
      base.push([x, 0.012, 0, ivory]);
      for (const side of [-1, 1]) {
        const dots = side > 0 ? i + 1 : i;
        for (const [n, [a, b]] of [
          [0, 0],
          [-1, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [0, -1],
          [0, 1]
        ].entries()) {
          if (n === 0 ? dots % 2 : n <= dots - (dots % 2))
            pieces.push([x + side * 0.022 + a * 0.011, 0.024, b * 0.011, 0x171923]);
        }
      }
    }
    batch(root, new T.BoxGeometry(0.09, 0.023, 0.044), base);
    batch(root, new T.CylinderGeometry(0.004, 0.004, 0.002, 8), pieces);
  } else if (slug === 'fourinrowroyale') {
    for (let i = -3; i <= 3; i++)
      for (let j = 0; j < 6; j++)
        base.push([i * 0.082, 0.05 + j * 0.082, 0, j < 2 ? colors[(i + j) % 2 === 0 ? 0 : 3] : 0x17365e]);
    const rings = new T.CylinderGeometry(0.039, 0.039, 0.022, 24);
    rings.rotateX(Math.PI / 2);
    batch(root, rings, base);
    batch(root, new T.BoxGeometry(0.018, 0.52, 0.15), [
      [-0.301, 0.26, 0, 0x24477c],
      [0.301, 0.26, 0, 0x24477c]
    ]);
  } else {
    const snake = slug === 'snake',
      chess = slug === 'chessbattleroyal',
      count = snake ? 10 : 8;
    for (let i = 0; i < count; i++)
      for (let j = 0; j < count; j++) {
        const x = (i - (count - 1) / 2) * 0.086,
          z = (j - (count - 1) / 2) * 0.086;
        base.push([x, 0.008, z, snake ? colors[(i + j) % 4] : (i + j) % 2 ? 0x744327 : ivory]);
        if (!snake && (chess ? j < 2 || j > 5 : (j < 3 || j > 4) && (i + j) % 2 === 1))
          pieces.push([x, 0.029, z, j < 4 ? 0x211c1a : 0xe5bd75]);
      }
    batch(root, new T.BoxGeometry(0.085, 0.016, 0.085), base);
    if (chess) {
      batch(
        root,
        new T.LatheGeometry(
          [
            [0, 0],
            [0.03, 0],
            [0.026, 0.013],
            [0.012, 0.045],
            [0.021, 0.061],
            [0, 0.077]
          ].map(([x, y]) => new T.Vector2(x, y)),
          16
        ),
        pieces.map(([x, , z, c]) => [x, 0.016, z, c])
      );
    } else if (snake) {
      for (const sign of [-1, 1])
        for (const side of [-1, 1]) pieces.push([0.22 * sign + 0.027 * side, 0.038, 0.12 * sign, 0xab713b]);
      batch(root, new T.BoxGeometry(0.01, 0.014, 0.37), pieces);
      const steps: number[][] = [];
      for (const sign of [-1, 1])
        for (let i = -3; i <= 3; i++) steps.push([0.22 * sign, 0.043, 0.12 * sign + i * 0.049, 0xecd39a]);
      batch(root, new T.BoxGeometry(0.062, 0.012, 0.008), steps);
    } else batch(root, new T.CylinderGeometry(0.034, 0.034, 0.026, 24), pieces);
  }
}
export async function setTable(root: T.Group, slug: string, dirty: () => void, signal: AbortSignal) {
  if (slug === 'tabletennisroyal') {
    const { createTableTennisPaddle } = await import('../../../shared/racketEquipment');
    batch(root, new T.BoxGeometry(1.525, 0.06, 2.74), [[0, 0.745, 0, 0x1f5383]]);
    const legs: number[][] = [];
    for (const i of [-1, 1]) for (const j of [-1, 1]) legs.push([i * 0.61, 0.357, j * 1.1, 0x323947]);
    batch(root, new T.BoxGeometry(0.06, 0.714, 0.06), legs);
    batch(root, new T.BoxGeometry(.006, .003, 2.74), [[0, .776, 0, ivory]]);
    batch(root, new T.SphereGeometry(.02, 16, 8), [[.34, .795, .95, ivory]]);
    batch(root, new T.BoxGeometry(1.56, 0.16, 0.012), [[0, 0.855, 0, 0x28303e]]);
    batch(root, new T.BoxGeometry(1.56, 0.01, 0.014), [[0, 0.94, 0, ivory]]);
    for (const side of [-1, 1]) {
      batch(root, new T.BoxGeometry(1.525, .003, .02), [[0, .776, side * 1.36, ivory]]);
      batch(root, new T.BoxGeometry(.02, .003, 2.74), [[side * .752, .776, 0, ivory]]);
      const racket = createTableTennisPaddle();
      racket.rotation.x = (-side * Math.PI) / 2;
      racket.position.set(0, 0.81, side * 0.95);
      root.add(racket);
    }
    return;
  }
  // Stay within the club's 2.55 m station, including the backs of all
  // four full-size chairs. The octagon's long and short axes differ.
  const options = {
    arena: root,
    tableRadius: 0.69,
    tableHeight: SNAKE_SEATING.tableHeight,
    topThicknessScale: 0.58,
    shapeOption: boardOctagon(TABLE_SHAPE_OPTIONS, 0.93),
    flushPlayingSurface: true,
    textures: false
  };
  const table = createMurlanStyleTable(options);
  try {
    table.materials.topWoodMat.color.set(0x482619);
    table.materials.rimWoodMat.color.set(0x845c3d);
    table.materials.surfaceMat.color.set(0x185546);
    const play = new T.Group();
    root.add(play);
    const { chairTemplate } = buildArenaChair({
      width: SNAKE_SEATING.width,
      depth: SNAKE_SEATING.depth,
      seatY: SNAKE_SEATING.seatY,
      backHeight: SNAKE_SEATING.backHeight,
      seatColor: '#234139'
    });
    const seats = ['backgammon', 'chessbattleroyal', 'checkersbattleroyal', 'fourinrowroyale'].includes(slug)
      ? 2
      : 4;
    for (let i = 0; i < seats; i++) {
      const angle = (i * 2 * Math.PI) / seats;
      const chair = chairTemplate.clone();
      const direction = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
      chair.position.copy(direction).multiplyScalar(boardSeatDistance(table, direction, i === 0));
      chair.rotation.y = angle + Math.PI;
      root.add(chair);
    }
    if (slug === 'oligarchs') oligarchs(play);
    else if (slug === 'backgammon') backgammon(play);
    else if (slug === 'ludobattleroyal') ludo(play);
    else if (slug === 'texasholdem' || slug === 'murlanroyale') {
      const { createCardGeometry, createCardMesh } = await import('../../../../utils/cards3d.js');
      const geometry = createCardGeometry(0.115, 0.16, 0.002);
      for (const [i, rank] of ['A', 'K', '8', '5', '2'].entries()) {
        const mesh = createCardMesh({ rank, suit: ['S', 'H', 'D', 'C', 'H'][i] }, geometry, undefined);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set((i - 2) * 0.123, 0.002, 0);
        play.add(mesh);
      }
      if (!signal.aborted) {
        const id = setTimeout(dirty, 450);
        signal.addEventListener('abort', () => clearTimeout(id), { once: true });
      }
      if (slug === 'texasholdem') {
        const chips: number[][] = [];
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < i + 3; j++) chips.push([(i - 1.5) * 0.081, 0.006 + j * 0.011, 0.24, colors[i]]);
        batch(play, new T.CylinderGeometry(0.034, 0.034, 0.01, 24), chips);
      }
    } else board(play, slug);

    // Fit each display once, in local space. The half-diagonal must stay
    // inside the narrowest octagon face. Never enlarge cards or small pieces.
    const box = new T.Box3().setFromObject(play);
    const x = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
    const z = Math.max(Math.abs(box.min.z), Math.abs(box.max.z));
    const limit = table.feltRadius * Math.cos(Math.PI / 8) - 0.02;
    const fit = Math.min(1, limit / Math.hypot(x, z));
    play.scale.multiplyScalar(fit);
    play.position.y = table.surfaceY - box.min.y * fit;
    return table.dispose;
  } catch (error) {
    table.dispose();
    throw error;
  }
}
