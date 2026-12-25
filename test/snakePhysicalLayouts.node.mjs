import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseSnakePhysicalLayout, findSnakePhysicalLayout, snakePhysicalLayoutCatalog, SNAKE_PHYSICAL_LAYOUT_VERSION } from '../lib/snakePhysicalLayoutCatalog.mjs';
import { GameRoom } from '../bot/gameEngine.js';

test('versioned layout bank preserves exact rule counts, unique endpoints and encoded visual controls', () => {
  const catalog=snakePhysicalLayoutCatalog();
  const source=readFileSync(new URL('../webapp/src/games/snake/physicalRouteData.mjs',import.meta.url),'utf8');
  const controls=JSON.parse(source.match(/const controls=(.*);\nexport function/)[1]);
  const unique=new Set();
  assert.equal(catalog.length,201);
  for(const layout of catalog) {
    const [drops,climbs]=layout.counts.split(',').map(Number);
    assert.equal(Object.keys(layout.snakes).length,drops);
    assert.equal(Object.keys(layout.ladders).length,climbs);
    const all=[...Object.keys(layout.snakes),...Object.values(layout.snakes),...Object.keys(layout.ladders),...Object.values(layout.ladders)].map(Number);
    assert.equal(new Set(all).size,all.length);
    assert.ok(all.every(n=>Number.isInteger(n)&&n>1&&n<50));
    const intervals=[];
    for(const [a,b] of Object.entries(layout.snakes)){assert.ok(+a>b&&a-b<=20);intervals.push([b,+a]);}
    for(const [a,b] of Object.entries(layout.ladders)){assert.ok(b>+a&&b-a<=20);intervals.push([+a,b]);}
    if(layout.kind!=='online'){
      intervals.sort((a,b)=>a[0]-b[0]);for(let i=1;i<intervals.length;i++)assert.ok(intervals[i][0]>intervals[i-1][1]+1);
    }
    const key=JSON.stringify([layout.snakes,layout.ladders]);assert.ok(!unique.has(key));unique.add(key);
    assert.deepEqual(findSnakePhysicalLayout(layout.snakes,layout.ladders),{id:layout.id,version:SNAKE_PHYSICAL_LAYOUT_VERSION});
    const rows=controls[layout.id];assert.equal(rows.length,drops+climbs);
    const starts=rows.map(([id,points])=>{assert.ok(points.length>=4);assert.ok(points.every(p=>p.length===3&&p.every(Number.isInteger)));return id;});
    assert.deepEqual(new Set(starts),new Set([...Object.keys(layout.snakes),...Object.keys(layout.ladders)].map(Number)));
  }
  for(let s=0;s<=8;s++)for(let l=0;l<=8;l++)if(s||l){
    const selected=chooseSnakePhysicalLayout(s,l,'local',()=>.25);
    assert.ok(selected);assert.equal(Object.keys(selected.snakes).length,s);assert.equal(Object.keys(selected.ladders).length,l);
  }
});

test('new authoritative boards serialize a validated layout; restored and legacy endpoints are unchanged', () => {
  const oldRandom=Math.random;let seed=42;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  try{
    const seen=new Set(),last=new Map();
    for(let i=0;i<300;i++){
      const room=new GameRoom('board-qa-'+i,{},4),state=room.getState();
      const s=Object.keys(state.snakes).length,l=Object.keys(state.ladders).length,key=s+','+l;
      assert.ok(s>=6&&s<=8&&l>=6&&l<=8);
      assert.equal(state.visualLayoutVersion,SNAKE_PHYSICAL_LAYOUT_VERSION);
      assert.notEqual(last.get(key),state.visualLayoutId);last.set(key,state.visualLayoutId);seen.add(state.visualLayoutId);
      const endpoints=[...Object.keys(state.snakes),...Object.values(state.snakes),...Object.keys(state.ladders),...Object.values(state.ladders)].map(Number);
      for(const cell of Object.keys(state.diceCells))assert.ok(!endpoints.includes(Number(cell)));
      const saved=new GameRoom('restored-'+i,{},4,{snakes:state.snakes,ladders:state.ladders,diceCells:state.diceCells}).getState();
      assert.deepEqual(saved.snakes,state.snakes);assert.deepEqual(saved.ladders,state.ladders);assert.deepEqual(saved.diceCells,state.diceCells);assert.equal(saved.visualLayoutId,state.visualLayoutId);
    }
    assert.equal(seen.size,27);
    const original={snakes:{9:2},ladders:{3:8},diceCells:{12:1}};
    const legacy=new GameRoom('legacy',{},4,original).getState();
    assert.deepEqual(legacy.snakes,original.snakes);assert.deepEqual(legacy.ladders,original.ladders);assert.equal(legacy.visualLayoutVersion,null);assert.equal(legacy.visualLayoutId,null);
  }finally{Math.random=oldRandom;}
});

test('client selects precomputed controls by canonical authoritative map, legacy renderer remains separate',()=>{
  const b=readFileSync(new URL('../webapp/src/components/SnakeBoard3D.jsx',import.meta.url),'utf8');
  assert.ok(b.includes('findSnakePhysicalLayout(snakes, ladders)'));
  assert.ok(b.includes('physicalSnakeRoutePoints(physicalLayout.id)'));
  assert.ok(b.includes('collector ? buildCollectorSnakeBoard : buildSnakeBoard'));
  assert.ok(b.includes('collector ? updateCollectorLadders : updateLadders'));
  assert.ok(b.includes('collector ? updateCollectorSnakes : updateSnakes'));
  assert.ok(b.includes('reducedMotion, collector'));
  assert.ok(b.includes('Object.values(pieces).every(collectorPawnFits)'));
  assert.ok(b.includes('pendingLegacyPieces.current = true'));
  assert.ok(b.includes('token && !token.userData?.isSliding'));
  const http=readFileSync(new URL('../bot/server.js',import.meta.url),'utf8');
  const idx=http.indexOf("app.get('/api/snake/board/:id'");
  assert.ok(http.slice(idx,idx+650).includes('visualLayoutVersion: room.visualLayoutVersion'));
  assert.ok(http.slice(http.indexOf("socket.on('watchRoom'"),http.indexOf("socket.on('leaveWatch'")).includes('visualLayoutVersion: room.visualLayoutVersion'));
  const engine=readFileSync(new URL('../bot/gameEngine.js',import.meta.url),'utf8');
  assert.ok(engine.slice(engine.indexOf('  addPlayer('),engine.indexOf('  removePlayer(')).includes('visualLayoutVersion: this.visualLayoutVersion'));
});
