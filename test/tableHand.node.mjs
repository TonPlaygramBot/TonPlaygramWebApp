import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { bindHandStroke, createMurlanHand } from '../webapp/src/pages/Games/shared/murlanHand.js';

const murlan = readFileSync(
  new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url),
  'utf8'
);
const domino = readFileSync(
  new URL('../webapp/public/domino-royal-game.js', import.meta.url),
  'utf8'
);
function source(text, name) {
  const start = text.indexOf('function ' + name + '(');
  assert.ok(start >= 0);
  const end = text.indexOf('\n}', text.indexOf(' {\n', start) + 3);
  return text.slice(start, end + 2);
}

const W = 0.312,
  H = 0.4368,
  D = 0.0078;
const picker = new Function(
  'THREE',
  'CARD_W',
  'CARD_H',
  'CARD_D',
  source(murlan, 'pickMostPreciseCardAtPointer') + '\nreturn pickMostPreciseCardAtPointer;'
)(T, W, H, D);
for (const [width, height] of [
  [360, 800],
  [390, 844],
  [430, 932],
  [844, 390]
]) {
  test(
    'Murlan ' +
      width +
      '×' +
      height +
      ' · every physical index is on screen and picks its own card',
    () => {
      const arena = new T.Group(),
        camera = new T.PerspectiveCamera(48, width / height, 0.1, 100);
      arena.position.set(1.8, -0.2, 7);
      arena.rotation.y = -0.3;
      camera.position.set(3, 2, 4);
      const fan = createMurlanHand(W, H, 1.08, { matches: false });
      fan.resize(width, height, 24);
      const rect = { left: 0, top: 0, width, height };
      for (const count of [1, 2, 5, 13, 14, 18]) {
        const cards = Array.from({ length: count }, (_, i) => {
          const m = new T.Object3D();
          m.userData.cardId = 'c-' + i;
          m.renderOrder = 16 + i;
          arena.add(m);
          return m;
        });
        for (const yaw of [-0.51, 0.55]) {
          camera.rotation.set(-0.42, yaw, 0);
          fan.reset();
          cards.forEach((m, i) => fan.add(m, i % 3 === 0, false, 0, 0));
          fan.update(camera, arena, 900);
          for (const [i, m] of cards.entries()) {
            for (const x of [-0.5, 0.5])
              for (const y of [-0.5, 0.5]) {
                const p = m.localToWorld(new T.Vector3(x * W, y * H, D * 0.5)).project(camera);
                assert.ok(
                  Math.abs(p.x) < 1 && p.y < 1 && p.y > -1 + (2 * (24 + 55)) / height,
                  'clear of edge and buttons'
                );
              }
            const v = m.localToWorld(new T.Vector3(-W * 0.395, H * 0.39, D * 0.5)).project(camera);
            const event = { clientX: (v.x + 1) * width * 0.5, clientY: (1 - v.y) * height * 0.5 };
            assert.equal(
              picker({ event, rect, camera, selectionTargets: cards }),
              m.userData.cardId,
              'index ' + i + ' in ' + count
            );
          }
        }
        arena.clear();
      }
    }
  );
}

test('Murlan · swipe adds or removes a range and ignores a cancelled or foreign pointer', () => {
  const targets = ['A', 'B', 'C', 'D', 'E'].map((cardId) => ({ userData: { cardId } }));
  const selected = new Set(),
    listeners = new Map();
  let active;
  const node = {
    addEventListener: (n, fn) => listeners.set(n, fn),
    removeEventListener: (n) => listeners.delete(n),
    setPointerCapture: (id) => (active = id),
    releasePointerCapture: () => (active = null),
    hasPointerCapture: (id) => active === id
  };
  const dispose = bindHandStroke(
    node,
    () => ({ targets, selected: [...selected] }),
    (e) => e.id,
    (ids, add) => ids.forEach((id) => (add ? selected.add(id) : selected.delete(id)))
  );
  const send = (name, id, pointerId = 4) =>
    listeners.get('pointer' + name)({ id, pointerId, button: 0, stopImmediatePropagation() {} });
  send('down', 'A');
  send('move', 'D');
  send('move', 'E', 8);
  send('move', 'C');
  send('up', 'C');
  assert.deepEqual([...selected], ['A', 'B', 'C', 'D']);
  send('down', 'D');
  send('move', 'B');
  send('cancel');
  send('move', 'A');
  assert.deepEqual([...selected], ['A']);
  send('down', 'D');
  dispose();
  assert.equal(active, null);
  assert.equal(listeners.size, 0);
});

test('Domino · plate children resolve to an actionable side, and arrivals use one live mesh after reshuffling', () => {
  const drawAnimations = [];
  const piecesG = new T.Group();
  piecesG.position.set(2, 0.12, 5);
  const tile = { a: 2, b: 4 };
  const players = [{ hand: [tile] }];
  const calls = [];
  const helpers = [
    'spawnDrawAnimation',
    'bindDrawDestination',
    'updateDrawAnimations',
    'findPickRoot'
  ]
    .map((k) => source(domino, k))
    .join('\n');
  const api = new Function(
    'THREE',
    'drawAnimations',
    'players',
    'piecesG',
    'calls',
    `
 const drawMotion={matches:false},human=1,DOMINO_WIDTH=.13, DOMINO_LENGTH=.19, DRAW_ANIM_DURATION=760;
 const orientDominoFlat=o=>o.rotation.x=-Math.PI/2;
 const seatedPlayers={receive(...a){calls.push(a)}};
 const refreshTurnControls=()=>{};
 ${helpers}
 return {spawnDrawAnimation,bindDrawDestination,updateDrawAnimations,findPickRoot};
 `
  )(T, drawAnimations, players, piecesG, calls);
  const marker = new T.Group(),
    plate = new T.Object3D();
  marker.userData = { marker: true, side: -1 };
  plate.userData.marker = true;
  marker.add(plate);
  assert.equal(api.findPickRoot(plate), marker);
  api.spawnDrawAnimation(new T.Vector3(2, 1.12, 5), 0);
  assert.equal(drawAnimations.length, 1);
  const a = drawAnimations[0];
  assert.ok(a.start.distanceTo(new T.Vector3(0, 1, 0)) < 1e-6);
  assert.equal(a.mesh, undefined);
  players[0].hand.unshift({ a: 1, b: 2 });
  tile.mesh = new T.Object3D();
  tile.mesh.position.set(-0.34, 0.81, 0.45);
  api.bindDrawDestination(tile, tile.mesh);
  assert.equal(tile.mesh.visible, false);
  api.updateDrawAnimations(a.startTime + 420);
  assert.equal(calls.length, 1);
  assert.equal(tile.mesh.visible, true);
  tile.mesh = new T.Object3D();
  tile.mesh.position.set(0.22, 0.94, 1.12);
  tile.mesh.scale.set(0.1, 0.2, 0.12);
  api.bindDrawDestination(tile, tile.mesh);
  api.updateDrawAnimations(a.startTime + 690);
  api.updateDrawAnimations(a.startTime + 960);
  assert.equal(calls.length, 1);
  assert.equal(drawAnimations.length, 0);
  assert.equal(tile.mesh.visible, true);
  assert.ok(tile.mesh.position.distanceTo(a.end) < 1e-6);
  assert.ok(tile.mesh.scale.distanceTo(a.endScale) < 1e-6);
  assert.ok(tile.mesh.quaternion.angleTo(a.endQuat) < 1e-6);
});

test('Murlan · private cards stay unrasterized until revealed and the same face is reused', () => {
  let calls = 0;
  const make = new Function(
    'THREE',
    'makeCardFace',
    'makeCardBackTexture',
    `
    const CARD_FRONT_BASE_COLOR='#eee',CARD_BACK_BASE_COLOR='#fff';
    ${['resolveFaceTexture', 'createCardMesh', 'updateCardFace'].map((n) => source(murlan, n)).join('\n')}
    return {createCardMesh,updateCardFace};
  `
  )(
    T,
    () => {
      calls++;
      return new T.Texture();
    },
    () => new T.Texture()
  );
  const cache = new Map();
  const deck = Array.from({ length: 54 }, (_, i) =>
    make.createCardMesh({ id: String(i), rank: String(i), suit: '♣' }, new T.BoxGeometry(), cache, {
      id: 'a',
      backColor: '#555'
    })
  );
  deck.forEach((m, i) => make.updateCardFace(m, i < 14 ? 'front' : 'back'));
  assert.equal(calls, 14);
  assert.equal(cache.size, 14);
  assert.ok(!deck[15].userData.frontMaterial.map);
  const back = deck[15].userData.backMaterial;
  assert.equal(deck[15].material[4], back);
  assert.equal(deck[15].material[5], back);
  make.updateCardFace(deck[15], 'front');
  const face = deck[15].userData.frontMaterial.map;
  assert.ok(face);
  make.updateCardFace(deck[15], 'back');
  make.updateCardFace(deck[15], 'front');
  assert.equal(face, deck[15].material[4].map);
  assert.equal(calls, 15);
});

test('Murlan keeps ranks hidden before dealing and ignores picks while a card travels', () => {
  const camera = new T.PerspectiveCamera(50, 390 / 844, 0.1, 10);
  const parent = new T.Group();
  const mesh = new T.Object3D();
  mesh.userData.cardId = 'tag';
  mesh.position.set(0, 0, -2);
  parent.add(mesh);
  const motion = { matches: false };
  const fan = createMurlanHand(W, H, 1.08, motion);
  fan.resize(390, 844);
  fan.add(mesh, false, true, 600, 0);
  fan.update(camera, parent, 200);
  assert.equal(mesh.visible, false);
  const pick = () => {
    const v = mesh.localToWorld(new T.Vector3()).project(camera);
    const event = { clientX: (1 + v.x) * 195, clientY: (1 - v.y) * 422 };
    return picker({
      camera,
      rect: { left: 0, top: 0, width: 390, height: 844 },
      selectionTargets: [mesh],
      event
    });
  };
  assert.equal(pick(), null);
  fan.update(camera, parent, 800);
  assert.equal(mesh.visible, true);
  assert.equal(pick(), null);
  fan.update(camera, parent, 1000);
  assert.equal(pick(), 'tag');
  fan.reset();
  motion.matches = true;
  fan.add(mesh, false, true, 300, 1000);
  fan.update(camera, parent, 1001);
  assert.equal(pick(), 'tag');
});

test('Domino locks controls during a placement, permits passing on an empty stock and unlocks after recovery', () => {
  const code = ['hasPendingDominoAction', 'refreshTurnControls']
    .map((n) => source(domino, n))
    .join('\n');
  const setup = new Function(`
  let gameFinished=false, contextLost=false,current=0,human=0,pendingTurnAdvanceTimeout=null;
  const drawAnimations=[],placementAnimations=[],boneyard=[{}],btnDraw={setAttribute(){}},btnPass={};
  const setControlEnabled=value=>btnDraw.disabled=btnPass.disabled=!value;
  ${code}
  return {drawAnimations,placementAnimations,boneyard,btnDraw,btnPass,refreshTurnControls,setTurn:n=>current=n,setTimeout:n=>pendingTurnAdvanceTimeout=n};
 `)();
  const expect = (draw, pass) => {
    setup.refreshTurnControls();
    assert.equal(!setup.btnDraw.disabled, draw);
    assert.equal(!setup.btnPass.disabled, pass);
  };
  expect(true, true);
  setup.drawAnimations.push({});
  expect(false, false);
  setup.drawAnimations.pop();
  setup.placementAnimations.push({});
  expect(false, false);
  setup.placementAnimations.pop();
  setup.setTimeout(38);
  expect(false, false);
  setup.setTimeout(null);
  setup.boneyard.length = 0;
  expect(false, true);
  setup.setTurn(2);
  expect(false, false);
  setup.setTurn(0);
  expect(false, true);
});

test('Domino · a fresh left marker can be tapped before the next render and a hidden tile cannot intercept', () => {
  const load = new Function(
    `${source(domino, 'findPickRoot')}\n${source(domino, 'pickDominoTarget')}\nreturn pickDominoTarget`
  );
  const pick = load(),
    camera = new T.PerspectiveCamera(40, 1, 0.01, 20),
    ray = new T.Raycaster();
  camera.position.set(0, 0, 4);
  const pieces = new T.Group(),
    markers = {};
  pieces.position.set(0.12, 0.07, 0);
  for (const sign of [-1, 1]) {
    const marker = new T.Group();
    marker.position.x = sign * 0.6;
    marker.userData = { marker: true, side: sign };
    const plate = new T.Mesh(new T.BoxGeometry(0.41, 0.23, 0.1));
    plate.userData.marker = true;
    marker.add(plate);
    pieces.add(marker);
    markers[sign < 0 ? 'L' : 'R'] = marker;
  }
  const hidden = new T.Mesh(new T.BoxGeometry(1, 1, 0.3));
  hidden.visible = false;
  hidden.position.set(-0.6, 0.07, 0.2);
  hidden.userData = { owner: 0 };
  pieces.add(hidden);
  const pointer = new T.Vector2(
    -0.48 / (4 * Math.tan((20 * Math.PI) / 180)),
    0.07 / (4 * Math.tan((20 * Math.PI) / 180))
  );
  assert.equal(pick(ray, camera, pointer, [hidden], markers, 0), markers.L);
  markers.L.visible = false;
  assert.equal(pick(ray, camera, pointer, [hidden], markers, 0), null);
  hidden.visible = true;
  assert.equal(pick(ray, camera, pointer, [hidden], markers, 1), null);
  assert.equal(pick(ray, camera, pointer, [hidden], markers, 0), hidden);
});

test('Domino · changing table themes mid-throw releases the piece for immediate chain redraw', () => {
  const reload = new Function(`
    const activeHandMeshes = new Set(), players = [], disposed = [];
    let boneyardStackVisible = 0, boneyardStackTopLocal = 0;
    const chain = [{ animating: true, mesh: null }];
    const drawAnimations = [{ mesh: 'draw' }];
    const placementAnimations = [{ mesh: 'play', segment: chain[0] }];
    const boneyardStackG = { children: [] };
    const disposeDominoMesh = (mesh) => disposed.push(mesh);
    ${source(domino, 'clearExistingDominoMeshes')}
    clearExistingDominoMeshes();
    clearExistingDominoMeshes();
    return { disposed, chain, placementAnimations, drawAnimations };
  `);
  const state = reload();
  assert.deepEqual(state.disposed, ['draw', 'play']);
  assert.equal(state.chain[0].animating, false);
  assert.equal(state.placementAnimations.length + state.drawAnimations.length, 0);
});

test('Domino · the opposite face stays clear and both side badges stay on screen', () => {
  const place = new Function(source(domino, 'seatedBadgeX') + '\nreturn seatedBadgeX')();
  for (const width of [360, 390, 430, 844]) {
    const rect = { left: 6, width: width - 12 };
    const faceX = width / 2;
    assert.ok(place(faceX, rect, 2) + 50 < faceX - 20);
    assert.ok(place(-100, rect, 3) >= rect.left + 50);
    assert.ok(place(width + 100, rect, 1) <= rect.left + rect.width - 50);
  }
});
