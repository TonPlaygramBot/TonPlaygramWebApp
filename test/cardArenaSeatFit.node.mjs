import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { createMurlanStyleTable, TABLE_SHAPE_OPTIONS } from '../webapp/src/utils/murlanTable.js';
import { ARENA_BOARD_HUMAN_HEIGHT } from '../webapp/src/pages/Games/shared/tablePlayers.js';
import { MURLAN_OPPONENT_HEIGHT } from '../webapp/src/pages/Games/shared/murlanPresentation.js';
import { CARD_D, TABLE_RADIUS, TABLE_HEIGHT, seatSurface } from '../webapp/src/pages/Games/shared/texasSurface.js';
import { buildArenaChair, arenaChairStyle, mountArenaPedestal } from '../webapp/src/games/shared/arenaFurniture.js';

// Evaluate the same runtime builders as the three active games without
// mounting an app, requesting any textures or setting up a WebGL context.
const source = path => readFileSync(new URL('../webapp/' + path, import.meta.url), 'utf8');
function block(text, from, to) {
  const start = text.indexOf(from), end = text.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return text.slice(start, end);
}
const helper = (src, name) => block(src, 'function ' + name + '(', '\n}') + '\n}';
const down = new THREE.Vector3(0, -1, 0);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' vs ' + expected);

function checkChair(chair, unit, metre) {
  const { width, depth, backHeight } = chair.userData.arenaChair;
  close(width * chair.scale.x, metre * .56);
  close(depth * chair.scale.z, metre * .54);
  close(backHeight * chair.scale.y, metre * .48);
  close(new THREE.Box3().setFromObject(chair, true).min.y, 0);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 2, 0), down);
  close(ray.intersectObject(chair, true)[0].point.y, unit * .46);
}

test('Domino contact plane supports the real tile thickness, with rail flush and pedestal on floor', () => {
  const src = source('public/domino-royal-game.js');
  const output = Function('THREE', 'mountArenaPedestal', 'buildArenaChair', 'arenaChairStyle', 'playerHeight', [
    block(src, 'const MODEL_SCALE =', 'function normalizeAvatarSource'),
    block(src, 'const TABLE_PLAYFIELD_SIDE_EXPANSION =', ';') + ';',
    helper(src, 'createRegularPolygonShape'),
    `const tableParts = {}, proceduralTableG = new THREE.Group(), proceduralTableParts = [];
     proceduralTableG.rotation.y = Math.PI/8;
     proceduralTableG.scale.x = TABLE_LEFT_RIGHT_SHRINK_FACTOR;
     const tableMaterials = Object.fromEntries(['top','rim','column','trim','accent','felt']
       .map(k => [k, new THREE.MeshStandardMaterial()]));`,
    block(src, 'const TABLE_OUTER_RADIUS =', 'function getTileSpanAlongChain'),
    helper(src, 'buildProceduralChairTemplate'),
    `let chairTemplateBounds;
     const chair = buildProceduralChairTemplate({id:'club', seatColor:'#444444',legColor:'#333333'});
     return {parts:tableParts, group:proceduralTableG, h:TABLE_HEIGHT,
       contact:CHAIN_TILE_Y - DOMINO_WIDTH * .11, edge:XMAX, chair:chair.chairTemplate};`
  ].join('\n'))(THREE, mountArenaPedestal, buildArenaChair, arenaChairStyle, ARENA_BOARD_HUMAN_HEIGHT);
  const { parts, group, h, edge, contact, chair } = output;
  group.updateMatrixWorld(true);
  const bounds = obj => new THREE.Box3().setFromObject(obj, true);
  close(bounds(parts.column).min.y, 0);
  close(bounds(parts.column).max.y, bounds(parts.top).min.y);
  close(bounds(parts.rim).max.y, h);
  assert.ok(bounds(parts.top).max.y < h);
  for (const [x,z] of [[0,0], [edge,0], [-edge,0], [0,edge], [0,-edge]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 2, z), down);
    const [hit] = ray.intersectObject(group, true);
    assert.equal(hit?.object === parts.felt, true, 'tile at ' + [x,z] + ' must contact the cloth');
    close(hit.point.y, contact);
  }
  checkChair(chair, h / .76, h / .76 * ARENA_BOARD_HUMAN_HEIGHT / 1.78);
});

test('Murlan and Texas seats follow the selected rail through rotated table changes', () => {
  const m = source('src/pages/Games/MurlanRoyaleArena.jsx');
  const p = source('src/pages/Games/TexasHoldemArena.jsx');
  const height = .94*.75 - .1*.09*.75*1.5*1.3*1.3*1.14 + .05*.75;
  const radius = 3.4*.75*.83;
  const murlan = Function('TABLE_RADIUS','TABLE_HEIGHT','MURLAN_OPPONENT_HEIGHT','buildArenaChair','arenaChairStyle',[
    block(m, 'const CHAIR_VISUAL_SCALE =', ';') + ';',
    block(m, 'const MURLAN_CHAIR_METRE =', 'const TABLE_SIDE_TRIM_SCALE'),
    helper(m, 'createProceduralChair'),
    `const c = createProceduralChair({id:'club'}).chairTemplate;
     c.scale.set(CHAIR_VISUAL_SCALE, CHAIR_VISUAL_SCALE * 1.08, CHAIR_VISUAL_SCALE);
     return {seat:murlanChairRadius, metre:MURLAN_CHAIR_METRE, chair:c};`
  ].join('\n'))(radius, height, MURLAN_OPPONENT_HEIGHT, buildArenaChair, arenaChairStyle);
  checkChair(murlan.chair, height / .76, height / .76 * MURLAN_OPPONENT_HEIGHT / 1.78);
  const texas = Function('THREE','TABLE_RADIUS','CARD_D',[
    block(p, 'const MODEL_SCALE =', 'const TABLE_MODEL_TARGET_DIAMETER'),
    helper(p, 'texasChairRadius'),
    'return {seat:texasChairRadius, metre:TEXAS_CHAIR_METRE};'
  ].join('\n'))(THREE,TABLE_RADIUS,CARD_D);
  for (const game of [murlan, texas]) {
    for (const rotationY of [0, Math.PI / 8]) for (const shapeOption of TABLE_SHAPE_OPTIONS) {
      const table = createMurlanStyleTable({
        arena:new THREE.Group(), tableRadius:game === murlan ? radius : TABLE_RADIUS,
        tableHeight:game === murlan ? height : TABLE_HEIGHT, shapeOption, rotationY,
        flushPlayingSurface:true, topThicknessScale:game === murlan ? .58 : .65, textures:false
      });
      table.group.updateMatrixWorld(true);
      for (const count of game === murlan ? [4] : [2,3,4,5,6,7,8]) {
        for (let i=0; i<count; i++) {
          const { forward } = seatSurface(i, count);
          const edge = table.getOuterRadius(forward);
          const front = game.seat(table, forward, i === 0) - game.metre * .27;
          if (game === texas && rotationY === 0 && shapeOption.id === (count === 8 ? 'classicOctagon' : 'hexagonTable')) {
            const radius = game.seat(table, forward, i === 0);
            assert.ok(radius >= 2.96 && radius <= 3.424, 'out of calibrated hand reach at radius ' + radius);
          }
          close((front - edge) / game.metre, i === 0 ? .045 : .055);
          const ray = new THREE.Raycaster(forward.clone().multiplyScalar(front).setY(2), down);
          assert.equal(ray.intersectObject(table.group, true).length, 0, shapeOption.id + ' seat ' + i + '/' + count);
        }
      }
      table.dispose();
    }
  }
});
