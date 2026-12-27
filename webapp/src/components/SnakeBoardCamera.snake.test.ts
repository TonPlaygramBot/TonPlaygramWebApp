import { expect, it, vi } from 'vitest';
import { SNAKE_FINAL_TILE } from '../../../lib/snakeRules.js';
import * as THREE from 'three';
import { updateSnakeBoardLabels, computeDiceThrowLayout, getSnakeOverheadDistance, createSnakeBoardScene, createCollectorSnakeBoardScene, updateSnakeBoardLadders, SNAKE_SCENE_DIMENSIONS as sizes, updateSnakeBoardTokens, resolveSnakeFirearmAnimationId } from './SnakeBoard3D';
import { snakeSquareGuides } from '../utils/snakeBoardGuide';
import { sampleSnakePawn } from '../utils/snakePawnMotion';
import { createSnakeCameraDirector } from '../utils/snakeCameraDirector';
import { createMurlanStyleTable } from '../utils/murlanTable';

// Stub canvas before imported material factories run; all meshes/transforms stay real.
vi.hoisted(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) })
  }, { get: (object, key) => object[key] ?? (() => {}) }) as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,');
});

function scene() {
  const root = new THREE.Group();
  root.position.y = 0.8;
  root.scale.set(sizes.footprintScale, sizes.boardScale, sizes.footprintScale);
  const board = createSnakeBoardScene(root, new THREE.Vector3(0,0.8,0), null, []);
  root.updateMatrixWorld(true);
  return { board, root };
}

it('looks toward the actual board tiles from the same player position', () => {
  const { board, root } = scene();
  const camera = new THREE.PerspectiveCamera(52, 390/844, 0.1, 100);
  const home = new THREE.Vector3(0,3,6), homeTarget = new THREE.Vector3(0,0.8,0);
  camera.position.copy(home);
  const director = createSnakeCameraDirector(camera, homeTarget.clone());
  for (const [tile, local] of board.indexToPosition) {
    const center = root.localToWorld(local.clone());
    director.start({ id: String(tile), priority: 2, points: () => [center] }, tile * 100, home, homeTarget);
    director.update(tile * 100 + 20, home, homeTarget, true);
    expect(camera.position.equals(home)).toBe(true);
    expect(center.clone().project(camera).x).toBeCloseTo(0, 5);
    expect(center.clone().project(camera).y).toBeCloseTo(0, 5);
  }
  expect(board.indexToPosition.size).toBe(SNAKE_FINAL_TILE);
  expect(board.indexToPosition.has(SNAKE_FINAL_TILE)).toBe(true);
  expect(board.indexToPosition.has(SNAKE_FINAL_TILE + 1)).toBe(false);
});

it.each([
  ['slot-10-ak47-gltf', 'ak47VolleyAttack'], ['slot-11-krsv-gltf', 'krsvBurstAttack'],
  ['slot-12-smith-gltf', 'smithSidearmAttack'], ['slot-13-mosin-gltf', 'mosinMarksmanAttack'],
  ['slot-14-uzi-gltf', 'uziSprayAttack'], ['slot-15-sigsauer-gltf', 'sigsauerTacticalAttack'],
  ['slot-16-awp-glb', 'sniperShotAttack'], ['slot-18-fps-gun-gltf', 'shotgunBlastAttack'],
  ['poly-shotgun-01', 'polyShotgun01Attack'], ['glockSidearmAttack', 'glockSidearmAttack'],
  ['droneAttack', null], ['missileJavelin', null], ['fighterJetAttack', null]
])('routes %s to the correct firearm sequence', (id, expected) => {
  expect(resolveSnakeFirearmAnimationId(id)).toBe(expected);
});

it('preserves the entry world position and does not reparent a moving token on React updates', () => {
  const { board } = scene();
  const player = { position: 0, seatIndex: 0, color: '#fbbf24' };
  const update = (position: number) => updateSnakeBoardTokens(
    board.boardTokensGroup, board.reserveTokensGroup, [{ ...player, position }],
    board.indexToPosition, board.serpentineIndexToXZ, { baseLevelTop: board.baseLevelTop }
  );
  update(0);
  const token = board.reserveTokensGroup.children[0];
  const before = token.getWorldPosition(new THREE.Vector3());
  board.boardTokensGroup.attach(token);
  expect(token.getWorldPosition(new THREE.Vector3()).distanceTo(before)).toBeLessThan(1e-8);
  token.userData.isSliding = true;
  update(0);
  expect(token.parent).toBe(board.boardTokensGroup);
  expect(token.getWorldPosition(new THREE.Vector3()).distanceTo(before)).toBeLessThan(1e-8);
  token.userData.isSliding = false;
  update(1);
  expect(token.parent).toBe(board.boardTokensGroup);
});

it('rests the whole pyramid inside the felt and supports each rising tile without changing the path', () => {
  const { root, board } = scene();
  const arena = new THREE.Group();
  const table = createMurlanStyleTable({
    arena, tableRadius: sizes.tableRadius * sizes.tableVisualScale, tableHeight: sizes.tableHeight,
    floorY: sizes.floorY, topThicknessScale: sizes.topThicknessScale, flushPlayingSurface: true, textures: false
  });
  root.position.y = table.surfaceY + sizes.boardFootRise;
  root.updateMatrixWorld(true);
  const layers = board.platformGroup.children.slice(0, 5).map(mesh => new THREE.Box3().setFromObject(mesh));
  expect(layers[0].min.y).toBeCloseTo(table.surfaceY, 6);
  const width = layers[0].getSize(new THREE.Vector3()).x / sizes.unitsPerMetre;
  expect(width).toBeGreaterThan(0.63);
  expect(width).toBeLessThan(0.65);
  for (const x of [layers[0].min.x, layers[0].max.x]) for (const z of [layers[0].min.z, layers[0].max.z]) {
    const direction = new THREE.Vector3(x, 0, z);
    expect(direction.length() + 0.04).toBeLessThan(table.getInnerRadius(direction.clone().normalize()));
  }
  for (let i = 1; i < layers.length; i++) expect(layers[i].min.y).toBeLessThanOrEqual(layers[i-1].max.y + 1e-6);
  for (const [id, tile] of board.tileMeshes) {
    const box = new THREE.Box3().setFromObject(tile, true);
    const layer = layers[id < 25 ? 1 : id < 41 ? 2 : id < 49 ? 3 : 4];
    const center = root.localToWorld(board.indexToPosition.get(id).clone());
    expect(box.min.y, 'base of tile ' + id).toBeCloseTo(layer.max.y, 5);
    expect(box.max.y, 'top of tile ' + id).toBeCloseTo(center.y, 5);
    expect(Math.abs(center.x)).toBeLessThan(layer.max.x);
    expect(Math.abs(center.z)).toBeLessThan(layer.max.z);
  }
  table.dispose();
});

it('separates all four reserves from the die and preserves space for four pawns sharing a tile', () => {
  const { board, root } = scene();
  root.position.y = sizes.tableHeight + sizes.boardFootRise;
  const seatAnchors = Array.from({ length: 4 }, (_, i) => {
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 1, sizes.chairRadius).applyAxisAngle(THREE.Object3D.DEFAULT_UP, i * Math.PI / 2);
    return anchor;
  });
  const tableInfo = { radius: sizes.tableRadius * sizes.tableVisualScale, surfaceY: sizes.tableHeight };
  const place = (position: number) => updateSnakeBoardTokens(
    board.boardTokensGroup, board.reserveTokensGroup, seatAnchors.map((_, seatIndex) => ({ position, seatIndex })),
    board.indexToPosition, board.serpentineIndexToXZ, { seatAnchors, boardRoot: board.root, tableInfo }
  );
  place(0);
  root.updateMatrixWorld(true);
  const platform = new THREE.Box3().setFromObject(board.platformGroup);
  for (const [seat, piece] of board.reserveTokensGroup.children.entries()) {
    const reserve = new THREE.Box3().setFromObject(piece, true);
    expect(reserve.intersectsBox(platform)).toBe(false);
    expect(reserve.min.y).toBeCloseTo(tableInfo.surfaceY + 0.001, 6);
    const local = computeDiceThrowLayout({ ...board, seatAnchors, tableInfo }, seat, 1).basePositions[0];
    const die = root.localToWorld(local);
    expect(reserve.distanceToPoint(die)).toBeGreaterThan(0.06);
    for (const aspect of [360/800, 390/844, 430/932, 16/9]) {
      const camera = new THREE.PerspectiveCamera(78, aspect, 0.1, 50);
      camera.position.set(0, sizes.tableHeight + getSnakeOverheadDistance(aspect), 0.06);
      camera.lookAt(0, sizes.tableHeight, 0);
      camera.updateMatrixWorld(true);
      const p = die.clone().project(camera);
      expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(0.94);
    }
  }
  place(24);
  root.updateMatrixWorld(true);
  const pieces = board.boardTokensGroup.children.map(child => new THREE.Box3().setFromObject(child, true));
  expect(pieces).toHaveLength(4);
  for (const [index, piece] of pieces.entries()) {
    for (const other of pieces.slice(index+1)) expect(piece.intersectsBox(other)).toBe(false);
  }
});

it.each([2,3,4])('rolls into the active lane and passes the settled die clear of the pyramid with %i players', async count => {
  const { createSnakeDicePass, SNAKE_DICE_PASS_MS } = await import('../utils/snakeDicePass');
  const { createSnakeDiceRollAnimation, getDiceOrientationQuaternion } = await import('./SnakeBoard3D');
  const { LUDO_DICE_PRESENTATION_MS } = await import('../utils/ludoDiceMotion');
  const { board, root } = scene();
  root.position.y = sizes.tableHeight + sizes.boardFootRise;
  const seatAnchors = Array.from({ length: count }, (_, i) => {
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 1, sizes.chairRadius).applyAxisAngle(THREE.Object3D.DEFAULT_UP, i * Math.PI * 2/count);
    return anchor;
  });
  const tableInfo = { radius: sizes.tableRadius * sizes.tableVisualScale, surfaceY: sizes.tableHeight };
  const layout = (index:number) => computeDiceThrowLayout({ ...board, seatAnchors, tableInfo }, index, 1);
  const die = board.diceSet[0];
  const pyramid = new THREE.Box3().setFromObject(board.platformGroup);
  for (let source = 0; source < count; source++) {
    const {basePositions:[home],bouncePoints:[landing]} = layout(source);
    const receiver = layout((source + count - 1) % count).basePositions[0];
    expect(home.length() - landing.length()).toBeGreaterThan(0.07);
    die.position.copy(home);
    const motion = createSnakeDiceRollAnimation([die],{
      startedAt: 0, actor: null, basePositions:[landing], values:[4], rollId: source,
      visibility: {update(){}, dispose(){}}
    });
    // A slow frame can skip release and both bounces.
    motion.update(LUDO_DICE_PRESENTATION_MS);
    expect(die.position.distanceTo(landing)).toBeLessThan(1e-6);
    const world = die.getWorldPosition(new THREE.Vector3());
    expect(world.clone().setY(0).normalize().dot(seatAnchors[source].position.clone().setY(0).normalize())).toBeCloseTo(1,6);
    const face = getDiceOrientationQuaternion(4);
    expect(die.quaternion.angleTo(face)).toBeLessThan(1e-6);
    motion.update(LUDO_DICE_PRESENTATION_MS+749);
    expect(die.position.distanceTo(landing)).toBeLessThan(1e-6);
    const pass = createSnakeDicePass(die,receiver,9000);
    for (let i=0;i<=32;i++){
      const finished=pass.update(9000+i*SNAKE_DICE_PASS_MS/32);
      expect(finished).toBe(i===32);
      expect(die.quaternion.angleTo(face)).toBeLessThan(1e-6);
      const position=die.getWorldPosition(new THREE.Vector3());
      expect(pyramid.distanceToPoint(position)).toBeGreaterThan(sizes.diceSize*sizes.boardScale*.72);
      expect(Math.hypot(position.x,position.z)).toBeLessThan(tableInfo.radius);
    }
    expect(die.position.distanceTo(receiver)).toBeLessThan(1e-6);
    die.position.copy(landing);
    const reduced=createSnakeDicePass(die,receiver,9000,true);
    reduced.update(9010);
    expect(die.position.equals(landing)).toBe(true);
    expect(reduced.update(10900)).toBe(true);
    expect(die.position.equals(receiver)).toBe(true);
    motion.dispose();
  }
});

it('marks only real routes, shows rewards at the landing, and rejects invalid destinations', () => {
  const guides = snakeSquareGuides(50, [[17, 5], [23, 30], [12, 0]], [[8, 15], [49, 51], [6, 3]], { 15: 2, 16: 0, 50: 1 });
  expect(guides.size).toBe(50);
  expect(guides.get(8)).toEqual({ kind: 'ladder', from: 8, to: 15, bonus: true });
  expect(guides.get(15)?.kind).toBe('bonus');
  expect(guides.get(17)).toEqual({ kind: 'snake', from: 17, to: 5, bonus: false });
  expect(guides.get(50)).toEqual({ kind: 'finish', from: 50, to: 50, bonus: false });
  for (const index of [6, 12, 16, 23, 49]) expect(guides.get(index)?.kind).toBe('tile');
});

it('clears only the spent bonus stamp without replacing labels or redrawing unchanged textures', () => {
  const { board } = scene();
  const labels = board.labelGroup;
  const before = [...labels.children];
  const bonus = before.find(mesh => mesh.userData.number === 8)!.userData;
  const ladder = before.find(mesh => mesh.userData.number === 3)!.userData;
  const diceTexture = bonus.texture;
  const guides = snakeSquareGuides(50, [[18, 12]], [[3, 8]], { 8: 1 });
  updateSnakeBoardLabels(labels, guides);
  const version = bonus.texture.version;
  const otherVersion = ladder.texture.version;
  expect(bonus.kind).toBe('bonus');
  updateSnakeBoardLabels(labels, guides);
  expect(bonus.texture.version).toBe(version);
  updateSnakeBoardLabels(labels, snakeSquareGuides(50, [[18, 12]], [[3, 8]], {}));
  expect(bonus.kind).toBe('tile');
  expect(bonus.texture).toBe(diceTexture);
  expect(bonus.texture.version).toBe(version + 1);
  expect(ladder.texture.version).toBe(otherVersion);
  expect(labels.children.every((label, index) => label === before[index])).toBe(true);
});

it.each(['ladder', 'snake'])('keeps the %s ride continuous at pickup, at both curve joints and at landing', kind => {
  const from = new THREE.Vector3(.4, .1, -.3);
  const to = new THREE.Vector3(.1, .3, .2);
  if (kind === 'snake') [from.y, to.y] = [to.y, from.y];
  const curve = new THREE.CatmullRomCurve3([
    from.clone().addScalar(.03), new THREE.Vector3(.3, .5, .04), to.clone().addScalar(.03)
  ]);
  const sample = (t: number, reduced = false) =>
    sampleSnakePawn(new THREE.Vector3(), from, to, curve, kind, t, .1, reduced);
  expect(sample(-1).equals(from)).toBe(true);
  expect(sample(2).equals(to)).toBe(true);
  for (const t of [0, .13, .18, .87, .9, 1]) {
    expect(sample(t - 1e-5).distanceTo(sample(t + 1e-5))).toBeLessThan(.0001);
  }
  expect(sample(.5).y).toBeGreaterThan(curve.getPointAt(.5).y);
  expect(sample(.5, true).distanceTo(from.clone().lerp(to, .5))).toBeLessThan(1e-6);
  const midway = sample(.5);
  for (let i = 0; i < 30; i++) sample(i / 60);
  expect(sample(.5).equals(midway)).toBe(true);
});

it('lifts a far-seat reserve pawn above the pyramid when it enters the game', () => {
  const { board } = scene();
  const from = new THREE.Vector3(.2, -.06, -1.15);
  const to = board.indexToPosition.get(1)!;
  const upper = board.indexToPosition.get(50)!;
  const curve = new THREE.LineCurve3(from, to);
  const sample = (t: number) => sampleSnakePawn(new THREE.Vector3(), from, to, curve, 'normal', t, .125);
  expect(sample(0).equals(from)).toBe(true);
  expect(sample(.5).y).toBeGreaterThan(upper.y);
  expect(sample(1).equals(to)).toBe(true);
});

it.each([
  ['classic', createSnakeBoardScene],
  ['collector', createCollectorSnakeBoardScene]
] as const)('batches %s ceramic finishes without changing touch targets, colours or glowing treads', (_, build) => {
  const root = new THREE.Group(), teardown: (() => void)[] = [];
  const board = build(root, new THREE.Vector3(), null, teardown);
  board.rotationRoot.rotation.y = .47;
  root.updateMatrixWorld(true);
  const batch = root.getObjectByName('Snake ceramic treads') as THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>;
  const mesh = batch.geometry;
  expect(mesh.groups).toHaveLength(3);
  const originals = [...board.tileMeshes.values()] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial[]>[];
  const total = originals.reduce((sum, tile) => sum + tile.geometry.index!.count, 0);
  expect(mesh.index!.count).toBe(total);
  expect(originals).toHaveLength(50);
  const fromAbove = new THREE.Raycaster();
  let base = 0;
  for (const tile of originals) {
    expect(tile.visible).toBe(false);
    const at = tile.getWorldPosition(new THREE.Vector3());
    fromAbove.set(at.add(new THREE.Vector3(0,1,0)), new THREE.Vector3(0,-1,0));
    expect(fromAbove.intersectObjects(originals, false)[0].object).toBe(tile);
    for (const group of tile.geometry.groups) {
      const v = tile.geometry.index!.getX(group.start);
      const tint = new THREE.Color().fromBufferAttribute(mesh.getAttribute('color'), base + v);
      const src = tile.material[group.materialIndex!].color;
      expect(Math.max(Math.abs(tint.r - src.r), Math.abs(tint.g - src.g), Math.abs(tint.b - src.b))).toBeLessThan(1e-6);
      const local = new THREE.Vector3().fromBufferAttribute(tile.geometry.attributes.position, v).add(tile.position);
      expect(new THREE.Vector3().fromBufferAttribute(mesh.attributes.position, base + v).distanceTo(local)).toBeLessThan(1e-6);
    }
    base += tile.geometry.attributes.position.count;
    tile.userData.topMaterial.emissive.set(0);
  }
  for (const id of [1, 12, 13, 49]) board.tileMeshes.get(id).userData.topMaterial.emissive.set(0xffba00);
  board.syncTreadHighlights();
  expect(originals.filter(t => t.visible).map(t => t.userData.index)).toEqual([1, 12, 13, 49]);
  const represented = originals.filter(t => t.visible).reduce((sum, t) => sum + t.geometry.index!.count, 0);
  expect(mesh.groups.reduce((sum, g) => sum + g.count, represented)).toBe(total);
  for (const tile of originals) tile.userData.topMaterial.emissive.set(0);
  board.syncTreadHighlights();
  expect(mesh.groups).toHaveLength(3);
  const dispose = vi.spyOn(mesh, 'dispose');
  teardown.forEach(fn => fn());
  expect(dispose).toHaveBeenCalledTimes(1);
});

it('keeps the same die markings and ladder paths and disposes the batches on board change', () => {
  const teardown: (() => void)[] = [];
  const board = createSnakeBoardScene(new THREE.Group(), new THREE.Vector3(), null, teardown);
  const die = board.diceSet[0];
  const pips = die.children.find(mesh => mesh.material === die.userData.materials.pip);
  expect(die.children).toHaveLength(3);
  expect(pips.count).toBe(21);
  for (let value = 1; value <= 6; value++) {
    die.userData.setValue(value);
    let up = 0;
    for (let i = 0; i < pips.count; i++) {
      const matrix = new THREE.Matrix4();
      pips.getMatrixAt(i, matrix);
      const normal = new THREE.Vector3(0,1,0).transformDirection(matrix).applyQuaternion(die.quaternion);
      if (normal.y > .99) up++;
    }
    expect(up).toBe(value);
  }
  const group = board.laddersGroup;
  const replace = () => updateSnakeBoardLadders(group, { 8: 17, 18: 27 }, {}, board.indexToPosition, board.serpentineIndexToXZ, new THREE.Texture());
  replace();
  expect(group.children).toHaveLength(2);
  expect([...group.userData.paths.keys()]).toEqual([8, 18]);
  const previous = vi.spyOn(group.children[0].geometry, 'dispose');
  replace();
  expect(previous).toHaveBeenCalledTimes(1);
  const current = vi.spyOn(group.children[0].geometry, 'dispose');
  const dispose = vi.spyOn(pips, 'dispose');
  teardown.forEach(fn => fn());
  expect(current).toHaveBeenCalledTimes(1);
  expect(dispose).toHaveBeenCalledTimes(1);
});
