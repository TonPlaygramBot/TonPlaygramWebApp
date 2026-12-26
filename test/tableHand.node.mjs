import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_CONFIG, legalCombosFromHand, detectCombo } from '../lib/murlan.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { RoundedBoxGeometry } from '../webapp/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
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
 const VIEW_MODES={threeD:"3d"},cameraViewMode=VIEW_MODES.threeD;
 const seatedPlayers={receive(...a){calls.push(a);return true;}};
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
  assert.equal(fan.update(camera, parent, 800), false);
  assert.equal(mesh.visible, true);
  assert.equal(pick(), null);
  assert.equal(fan.update(camera, parent, 1000), true);
  assert.equal(pick(), 'tag');
  fan.reset();
  motion.matches = true;
  fan.add(mesh, false, true, 300, 1000);
  assert.equal(fan.update(camera, parent, 1001), true);
  assert.equal(pick(), 'tag');
});

test('Domino locks controls during a placement, permits passing on an empty stock and unlocks after recovery', () => {
  const code = [
    'hasPendingDominoAction',
    'dominoTurnAction',
    'canPlayAny',
    'enableDominoControl',
    'refreshTurnControls'
  ]
    .map((n) => source(domino, n))
    .join('\n');
  const setup = new Function(`
  let gameFinished=false, contextLost=false,current=0,human=0,pendingTurnAdvanceTimeout=null;
  const drawAnimations=[],placementAnimations=[],boneyard=[{}],btnDraw={setAttribute(){}},btnPass={setAttribute(){}};
  const ends={L:{v:6},R:{v:0}},hand=[{a:1,b:2}],players=[{hand}];
  const updateDominoRack=()=>{};
  ${code}
  return {drawAnimations,placementAnimations,boneyard,btnDraw,btnPass,hand,refreshTurnControls,setTurn:n=>current=n,setTimeout:n=>pendingTurnAdvanceTimeout=n};
 `)();
  const expect = (draw, pass) => {
    setup.refreshTurnControls();
    assert.equal(!setup.btnDraw.disabled, draw);
    assert.equal(!setup.btnPass.disabled, pass);
  };
  expect(true, false);
  setup.hand.push({ a: 0, b: 3 });
  expect(false, false);
  setup.hand.pop();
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
  setup.hand.push({ a: 2, b: 6 });
  expect(false, false);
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

test('Domino · drag, pinch, capture loss, cancellation and a changed object must never play a tile', () => {
  const bind = new Function(source(domino, 'bindDominoGestures') + '\nreturn bindDominoGestures')();
  const canvas = new EventTarget();
  const captured = new Set(),
    picks = [],
    zoom = [],
    drags = [];
  canvas.setPointerCapture = (id) => captured.add(id);
  canvas.hasPointerCapture = (id) => captured.has(id);
  canvas.releasePointerCapture = (id) => captured.delete(id);
  const controller = new AbortController();
  const tap = (type, x, id = 7) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        clientX: x,
        clientY: 10,
        pointerId: id,
        button: 0
      })
    );
  let object = {};
  const reset = bind(
    canvas,
    () => object,
    (p) => picks.push(p),
    (dx) => drags.push(dx),
    (dz) => zoom.push(dz),
    controller.signal
  );
  tap('pointerdown', 0);
  assert.equal(picks.length, 0);
  tap('pointerup', 5);
  assert.deepEqual(picks, [object]);
  tap('pointerdown', 10);
  tap('pointerup', 50);
  tap('pointerdown', 10);
  tap('pointermove', 36);
  tap('pointerup', 10);
  assert.deepEqual(drags, [26]);
  tap('pointerdown', 12);
  tap('pointerdown', 112, 8);
  tap('pointermove', 152, 8);
  tap('pointermove', 17);
  tap('pointerup', 152, 8);
  tap('pointerup', 12);
  assert.deepEqual(zoom, [40, -5]);
  assert.deepEqual(drags, [26]);
  for (const event of ['pointercancel', 'lostpointercapture']) {
    tap('pointerdown', 12);
    tap(event, 12);
    tap('pointerup', 12);
  }
  tap('pointerdown', 20);
  object = {};
  tap('pointerup', 20);
  tap('pointerdown', 20);
  reset();
  tap('pointerup', 20);
  tap('pointerdown', 20);
  controller.abort();
  tap('pointerup', 20);
  assert.equal(picks.length, 1);
  assert.equal(captured.size, 0);
});

test('Domino · a forced draw stops at the first playable tile, updates once and blocks a second draw or pass', () => {
  const fns = [
    'hasPendingDominoAction',
    'canPlayAny',
    'validSidesFor',
    'dominoTurnAction',
    'drawDominoHand',
    'drawTileFromStock',
    'passDominoHand'
  ]
    .map((s) => source(domino, s))
    .join('\n');
  const api = new Function(`
    let selectedTile=null, gameFinished=false, contextLost=false, current=0, human=0, pendingTurnAdvanceTimeout=null;
    const ends={L:{v:0},R:{v:6}},hand=[{a:4,b:4}],players=[{hand}];
    const drawAnimations=[],placementAnimations=[],boneyard=[{a:5,b:6},{a:0,b:3},{a:1,b:2}];
    const calls=[],SFX={drawTile:()=>calls.push('sound'),pass:()=>calls.push('pass')};
    const getBoneyardTopWorld=()=>({}),renderBoneyardStack=()=>{},isValidTile=()=>true;
    const refreshTurnControls=()=>{},setStatus=()=>{},clearMarkers=()=>{};
    const renderHands=()=>calls.push('drawn'),emitDominoOnlineState=e=>calls.push(e);
    const schedulePassTurnAdvance=()=>{pendingTurnAdvanceTimeout=4;};
    const spawnDrawAnimation=()=>drawAnimations.push(hand.at(-1));
    ${fns}
    return {calls,hand,boneyard,drawAnimations,drawDominoHand,passDominoHand,dominoTurnAction};
  `)();
  api.passDominoHand();
  assert.deepEqual(api.calls, []);
  api.drawDominoHand();
  api.drawDominoHand();
  api.passDominoHand();
  assert.deepEqual(api.calls, ['drawn', 'sound', 'draw']);
  assert.deepEqual(api.drawAnimations, [
    { a: 1, b: 2 },
    { a: 0, b: 3 }
  ]);
  assert.deepEqual(api.boneyard, [{ a: 5, b: 6 }]);
  api.drawAnimations.length = 0;
  assert.equal(api.dominoTurnAction(), 'play');
  api.drawDominoHand();
  api.hand.pop();
  api.boneyard.length = 0;
  api.passDominoHand();
  api.passDominoHand();
  assert.deepEqual(api.calls, ['drawn', 'sound', 'draw', 'pass']);
});

test('Murlan · a final coalesced pointerup selects intermediate cards', () => {
  const canvas = new EventTarget();
  canvas.setPointerCapture = () => {};
  canvas.hasPointerCapture = () => false;
  const selected = new Set();
  const targets = ['a', 'b', 'c'].map((cardId) => ({ userData: { cardId } }));
  const dispose = bindHandStroke(
    canvas,
    () => ({ targets, selected: [] }),
    (e) => e.id,
    (ids) => ids.forEach((id) => selected.add(id))
  );
  for (const [type, id] of [
    ['pointerdown', 'a'],
    ['pointerup', 'c']
  ]) {
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 4, button: 0, id }));
  }
  assert.deepEqual([...selected], ['a', 'b', 'c']);
  dispose();
});

test('Murlan · hints cycle only legal opening cards, never play them and report no move', () => {
  const hint = new Function(
    'GAME_CONFIG',
    'legalCombosFromHand',
    source(murlan, 'nextMurlanHint') + '\nreturn nextMurlanHint'
  )(DEFAULT_CONFIG, legalCombosFromHand);
  const cards = [
    { rank: '3', suit: '♥', id: 'a' },
    { rank: '4', suit: '♠', id: 'b' },
    { rank: '4', suit: '♥', id: 'c' }
  ];
  const state = {
    activePlayer: 0,
    players: [{ hand: cards }],
    firstMove: true,
    openingCard: cards[1],
    tableCombo: null
  };
  assert.deepEqual(hint(state, []), [cards[1]]);
  assert.deepEqual(hint(state, ['b']), [cards[1], cards[2]]);
  assert.deepEqual(hint(state, ['b', 'c']), [cards[1]]);
  assert.equal(state.players[0].hand.length, 3);
  state.firstMove = false;
  state.tableCombo = detectCombo([{ rank: 'JR', suit: '' }]);
  assert.deepEqual(hint(state, []), []);
});

test('Domino · side badges and the far seat stay clear of play while panning', () => {
  const x = new Function(source(domino, 'seatedBadgeX') + '\nreturn seatedBadgeX')();
  const y = new Function(source(domino, 'seatedBadgeY') + '\nreturn seatedBadgeY')();
  const rect = { left: 6, top: 13, width: 378, height: 818 };
  assert.ok(x(33, rect, 2) - 50 > 33 + 20);
  assert.ok(y(425, rect, 3) + 42 < 395);
  assert.ok(y(415, rect, 1) + 42 < 395);
  assert.equal(y(189, rect, 2), 189);
});

test('Domino · button labels follow the real endpoint after a bend or a camera turn', () => {
  const camera = new T.PerspectiveCamera(60, 0.5, 0.01, 15);
  camera.position.set(0, 0, 2);
  const markers = {};
  for (const name of ['L', 'R']) {
    markers[name] = new T.Group();
    markers[name].add(new T.Object3D());
  }
  const buttons = [{ dataset: {} }, { dataset: {} }];
  const label = new Function(
    'THREE',
    'markers',
    'camera',
    'endButtons',
    `
    const selectedTile={a:0,b:6}, ends={L:{v:6},R:{v:0}};
    ${source(domino, 'labelDominoEnds')}
    return labelDominoEnds;
  `
  )(T, markers, camera, buttons);
  markers.L.position.x = 0.3;
  label();
  assert.deepEqual(
    buttons.map((b) => b.dataset.side),
    ['1', '-1']
  );
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ['Left · 0', 'Right · 6']
  );
  markers.L.position.y = 0.6;
  label();
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ['Top · 6', 'Bottom · 0']
  );
  markers.R = null;
  label();
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ['Cancel', 'Play · 6']
  );
});

function touchFixture() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { defaultView: win });
  const held = new Set();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    setPointerCapture: id => held.add(id),
    hasPointerCapture: id => held.has(id),
    releasePointerCapture: id => held.delete(id)
  });
  const send = (type, clientX, clientY = 0, pointerId = 1, target = canvas) => {
    target.dispatchEvent(Object.assign(new Event(type), {
      clientX, clientY, pointerId, isPrimary: pointerId === 1, button: 0, pointerType: 'touch'
    }));
  };
  return { win, doc, canvas, held, send };
}

for (const [width, height] of [[360, 800], [390, 844], [430, 932], [844, 390]]) {
  test(`Murlan ${width}×${height} · lifting a card cannot select the one under a stationary finger`, () => {
    const rect = { width, height, left: 13, top: 21 };
    const camera = new T.PerspectiveCamera(48, width / height, 0.1, 100);
    const arena = new T.Group();
    const fan = createMurlanHand(W, H, 1.08, { matches: false });
    fan.resize(width, height, 24);
    const targets = Array.from({ length: 14 }, (_, i) => {
      const mesh = new T.Object3D();
      mesh.userData.cardId = 'c' + i;
      mesh.renderOrder = 16 + i;
      arena.add(mesh);
      return mesh;
    });
    const selected = new Set();
    function update(time) {
      fan.reset();
      for (const mesh of targets) fan.add(mesh, selected.has(mesh.userData.cardId), false, 0, time);
      fan.update(camera, arena, time);
    }
    const { send, canvas } = touchFixture();
    const hit = (event, selectionTargets, frame) => picker({ event, rect, camera, selectionTargets, frame });
    const dispose = bindHandStroke(
      canvas, () => ({ targets, selected: [...selected] }), hit,
      (ids, add) => ids.forEach(id => add ? selected.add(id) : selected.delete(id))
    );
    update(10);
    const p = targets[6].localToWorld(new T.Vector3(-W * 0.42, -H * 0.4, D / 2)).project(camera);
    const x = rect.left + width * (p.x + 1) / 2, y = rect.top + height * (1 - p.y) / 2;
    send('pointerdown', x, y);
    assert.deepEqual([...selected], ['c6']);
    update(210);
    // Confirm the animated fan did uncover a different card at this pixel.
    assert.equal(hit({ clientX: x, clientY: y }, targets), 'c5');
    // Move past tap slop while staying inside the original projected card.
    send('pointermove', x, y + 6);
    send('pointerup', x, y);
    assert.deepEqual([...selected], ['c6']);
    // A fresh contact must use the current fan.
    send('pointerdown', x, y);
    send('pointerup', x, y);
    assert.deepEqual([...selected], ['c6', 'c5']);
    dispose();
  });
}

test('Murlan · swipes visit each index once and never cross turns, hidden views or lost capture', () => {
  const { send, doc, win, canvas, held } = touchFixture();
  const targets = ['A', 'B', 'C', 'D', 'E'].map(cardId => ({ userData: { cardId } }));
  let turn = 1;
  const visits = [];
  const dispose = bindHandStroke(canvas,
    () => ({ targets, turn, selected: [] }),
    e => targets[Math.floor(e.clientX / 16)].userData.cardId,
    ids => visits.push(...ids));
  send('pointerdown', 15);
  send('pointermove', 17);
  send('pointerup', 18);
  assert.deepEqual(visits, ['A'], 'a three-pixel wobble is not a swipe');
  visits.length = 0;
  send('pointerdown', 32);
  send('pointermove', 0);
  send('pointermove', 64);
  send('pointerup', 16);
  assert.deepEqual(visits, ['C', 'A', 'B', 'D', 'E']);
  for (const interrupt of [
    () => turn++,
    () => send('blur', 0, 0, 1, win),
    () => { doc.hidden = true; send('visibilitychange', 0, 0, 1, doc); doc.hidden = false; },
    () => send('pointerup', 64, 0, 1, win),
    () => send('lostpointercapture'),
    () => send('webglcontextlost'),
    () => dispose.cancel()
  ]) {
    visits.length = 0;
    send('pointerdown', 0);
    interrupt();
    send('pointerup', 64);
    assert.deepEqual(visits, ['A']);
    assert.equal(held.size, 0);
  }
  visits.length = 0;
  send('pointerdown', 2, 0, 2);
  canvas.setPointerCapture = () => { throw new Error('detached'); };
  send('pointerdown', 0);
  send('pointerup', 32);
  assert.deepEqual(visits, []);
  dispose();
});

test('Domino · only the actual end plates, not their outlines, can commit a move', () => {
  const { makeMarker, pick } = new Function('THREE', 'RoundedBoxGeometry', `
    const DOMINO_LENGTH = 0.16, DOMINO_WIDTH = 0.08, CLOTH_TOP = 0;
    const markerMat = new THREE.MeshStandardMaterial();
    ${source(domino, 'makeMarker')}
    ${source(domino, 'findPickRoot')}
    ${source(domino, 'pickDominoTarget')}
    return {makeMarker, pick: pickDominoTarget};
  `)(T, RoundedBoxGeometry);
  const camera = new T.PerspectiveCamera(45, 390 / 844, 0.01, 100);
  camera.position.set(0, 2, 0.001);
  camera.lookAt(0, 0, 0);
  const ray = new T.Raycaster();
  const markers = { L: makeMarker(), R: makeMarker() };
  for (const [side, marker] of [[-1, markers.L], [1, markers.R]]) {
    marker.userData.side = side;
    marker.position.x = side * 0.2;
    assert.ok(marker.children.some(m => m.isLineSegments));
  }
  const at = x => pick(ray, camera, new T.Vector2(x, 0), [], markers, 0);
  assert.equal(at(-0.52), markers.L);
  assert.equal(at(0.52), markers.R);
  for (const empty of [-0.9, -0.15, 0, 0.18, 0.9]) assert.equal(at(empty), null);
  markers.L.children[0].visible = false;
  assert.equal(at(-0.52), null);
});

test('Domino · a physical tile outranks adjacent touch padding in upright and flat views', () => {
  const { makeDomino, pick } = new Function('THREE', 'RoundedBoxGeometry', `
    const DOMINO_WORLD_SCALE = 1;
    ${domino.match(/const (?:DOMINO_BODY_SEGMENTS|SHARED_DOMINO_BODY_GEOMETRY) = [^;]+;/g).join('\n')}
    const porcelainMat = new THREE.MeshStandardMaterial(), accentMat = porcelainMat, dominoStyleProfile = {};
    ${['isValidTile', 'canonTile', 'roundedRectAbs', 'addAccentPerimeter', 'makeDomino', 'findPickRoot', 'pickDominoTarget']
      .map(name => source(domino, name)).join('\n')}
    return {makeDomino, pick: pickDominoTarget};
  `)(T, RoundedBoxGeometry);
  const camera = new T.PerspectiveCamera(45, 390 / 844, 0.01, 100);
  const ray = new T.Raycaster();
  for (const flat of [true, false]) {
    const rack = [-1, 1].map(sign => {
      const tile = makeDomino(1, 4, { flat, faceUp: false });
      tile.userData.owner = 0;
      tile.position.x = sign * 0.05;
      return tile;
    });
    camera.position.set(0, flat ? 2 : 0, flat ? 0.001 : 2);
    camera.lookAt(0, 0, 0);
    const at = x => pick(ray, camera, new T.Vector2(x, 0), rack, {}, 0);
    assert.equal(at(-0.007), rack[0]);
    assert.equal(at(0.007), rack[1]);
    assert.equal(at(0.27), rack[1], 'a slight miss receives edge padding');
    assert.equal(at(0.34), null);
    assert.equal(at(0.6), null);
  }
});

test('Domino · after a pinch the last finger cannot pan, and cancellation releases both contacts', () => {
  const bind = new Function(source(domino, 'bindDominoGestures') + '\nreturn bindDominoGestures')();
  const { send, win, canvas, held } = touchFixture();
  const moves = [], rolls = [], zoom = [], target = {};
  const controller = new AbortController();
  bind(canvas, () => target, tile => rolls.push(tile), dx => moves.push(dx),
    delta => zoom.push(delta), controller.signal);
  send('pointerdown', 20, 10);
  send('pointerdown', 120, 10, 2);
  send('pointermove', 160, 10, 2);
  send('pointerup', 160, 10, 2);
  send('pointermove', 55, 10);
  send('pointerup', 55, 10);
  assert.deepEqual(zoom, [40]);
  assert.deepEqual(moves, []);
  for (const interrupt of ['pointercancel', 'lostpointercapture', 'webglcontextlost', 'blur', 'pointerup']) {
    send('pointerdown', 20, 10);
    send('pointerdown', 40, 10, 2);
    send(interrupt, 40, 10, 2, ['blur', 'pointerup'].includes(interrupt) ? win : canvas);
    assert.equal(held.size, 0);
    send('pointerup', 20, 10);
  }
  assert.deepEqual(rolls, []);
  send('pointerdown', 10, 10);
  send('pointerup', 10, 10);
  assert.deepEqual(rolls, [target]);
  controller.abort();
});
