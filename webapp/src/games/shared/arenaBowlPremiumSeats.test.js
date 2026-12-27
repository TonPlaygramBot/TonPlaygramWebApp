import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { buildBowl } from './arenaBowl.js';
import { arenaFinish } from './arenaFinish.js';

const asset = readFileSync(new URL('../../../public/assets/arena/seat-fabric084-packed-v1.png', import.meta.url));
test('packed CC0 fabric resource is the verified 512x512 RGBA texture',()=>{
  assert.equal(asset.byteLength,754363);
  assert.equal(createHash('sha256').update(asset).digest('hex'),'20276301deefdca73019b61d63145b9a612d60417f7814acac60a2552d56af02');
  assert.equal(asset.readUInt32BE(16),512);
  assert.equal(asset.readUInt32BE(20),512);
  assert.equal(asset[25],6);
});
test('premium upholstery by default for Pool and Snooker; same seat transforms, draw objects and one owned scan',()=>{
  let loads=0,disposes=0;
  const T={...THREE,TextureLoader:class{load(url,done){loads++;assert.equal(url,'/assets/arena/seat-fabric084-packed-v1.png');const t=new THREE.Texture();t.addEventListener('dispose',()=>disposes++);done(t);return t;}}};
  const totals=group=>group.children.reduce((num,o)=>num+(o.geometry?.index?.count||0)/3,0);
  for(const unit of [.55,.8,1]){
    const base=new T.Group(),defaultBowl=buildBowl(T,'Chess Battle Royal',base,[2,4],unit,false);
    assert.equal(base.children.length,10);assert.equal(totals(base),22826);assert.equal(defaultBowl.seats.length,240);
    assert(base.children.every(o=>!o.geometry.getAttribute('arenaSeatDetail')));
    for(const game of ['Pool Royale','Pool Royal','Snooker Royal']){
      const premium=new T.Group(),beforeLoads=loads,b=buildBowl(T,game,premium,[2,4],unit,false);
      assert.deepEqual(b.seats,defaultBowl.seats);assert.equal(premium.children.length,10);
      // The existing rail has ten six-sided tubes and eight hexagonal
      // caps in place of the older thirteen flat quads in each section.
      const railDelta = 8 * (10 * 6 * 2 + 8 * 4 - 13 * 2);
      assert.equal(totals(premium),32362 + railDelta);assert.equal(loads,beforeLoads+1);
      assert(premium.children.filter(o=>o.name.startsWith('Terrace')).every(o=>o.geometry.getAttribute('arenaSeatDetail')));
      assert(premium.children.every(o=>Array.from(o.geometry.attributes.position.array).every(Number.isFinite)));
      const beforeDisposes=disposes;b.dispose();assert.equal(disposes,beforeDisposes+1);
    }
    defaultBowl.dispose();
  }
  assert.equal(loads,9);assert.equal(disposes,9);
});
test('new upholstery patches keep original edge lines, height and seat bounds, retreating only away from the occupant',()=>{
  const source=readFileSync(new URL('./arenaBowl.js',import.meta.url),'utf8');
  const chair=new Function(source.slice(source.indexOf('function chair('),source.indexOf('// Luminous bay identifiers'))+';return chair;')();
  for(const yaw of [0,.2,1.3,3.2])for(const unit of [.55,.8,1]){
    const seat={x:1,y:1.5,z:2,yaw},base=[],premium=[];
    chair((...q)=>base.push(q),[],seat,0,unit);chair((...q)=>premium.push(q),[],seat,0,unit,true);
    const box=q=>{const b=new THREE.Box3();q.forEach(x=>x.slice(0,4).forEach(v=>b.expandByPoint(new THREE.Vector3(...v))));return b;};
    const bounds=box(base),nextBounds=box(premium);
    assert(bounds.min.distanceTo(nextBounds.min)<1e-9&&bounds.max.distanceTo(nextBounds.max)<1e-9);
    const faces=premium.filter(q=>q[11]);assert.equal(faces.length,20);
    faces.forEach((q,ix)=>{
      const old=base[2+Math.floor(ix/4)];
      q[11].forEach(([u,v],i)=>{
        const bilinear=[0,1,2].map(j=>(old[0][j]*(1-u)+old[1][j]*u)*(1-v)+(old[3][j]*(1-u)+old[2][j]*u)*v);
        const delta=new THREE.Vector3(...q[i]).sub(new THREE.Vector3(...bilinear));
        const inward=delta.x*Math.sin(yaw)+delta.z*Math.cos(yaw);
        assert(Math.abs(delta.y)<1e-9);
        assert(inward<=1e-9&&inward>=-.012*unit-1e-9);
        if(u===0||u===1||v===0||v===1)assert(delta.length()<1e-9);
      });
    });
  }
});

test('late decode, failed load and repeated retirement never resurrect or double release scan',()=>{
  for(const scenario of ['late','failure','ready']){
    let resolve,reject,disposed=0;
    const T={...THREE,TextureLoader:class{load(_url,ok,_progress,err){resolve=ok;reject=err;const texture=new THREE.Texture();texture.addEventListener('dispose',()=>disposed++);return texture;}}};
    const finish=arenaFinish(T,[2,4]), mat=finish.architecture(null,true);
    const texture=mat.userData.arenaSeatFabric;
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>\n#include <color_vertex>',fragmentShader:'#include <color_fragment>'};
    mat.onBeforeCompile(shader);
    const ready=shader.uniforms.arenaFabricReady;
    assert.equal(ready.value,0);
    if(scenario==='ready'){resolve(texture);assert.equal(ready.value,1);}
    if(scenario==='failure'){reject(Error('mock'));assert.equal(ready.value,0);}
    finish.dispose();finish.dispose();assert.equal(disposed,1);assert.equal(ready.value,0);
    if(scenario==='late')resolve(texture);
    assert.equal(ready.value,0);assert.equal(disposed,1);
    mat.dispose();
  }
});

test('premium fascia preserves every printed screen vertex, color, atlas UV, seat origin, and draw object',()=>{
  const T={...THREE,TextureLoader:class{load(_url,done){const t=new THREE.Texture();done(t);return t;}}};
  const printed=g=>{const uv=g.attributes.uv.array,pos=g.attributes.position.array,color=g.attributes.color.array,out=[];for(let i=0;i<g.attributes.position.count;i++)if(uv[i*2]>900)out.push([...pos.slice(i*3,i*3+3),...uv.slice(i*2,i*2+2),...color.slice(i*3,i*3+3)]);return out;};
  for(const live of [false,true]){
    const base=new T.Group(),a=buildBowl(T,'Chess Battle Royal',base,[2,4],1,live);
    for(const game of ['Snooker Royal','Pool Royale']){
      const target=new T.Group(),b=buildBowl(T,game,target,[2,4],1,live);
      assert.deepEqual(a.seats,b.seats);assert.equal(target.children.length,base.children.length);
      let metal=0;
      for(let i=0;i<target.children.length;i++){
        const x=base.children[i].geometry,y=target.children[i].geometry;
        if(x.attributes.color)assert.deepEqual(printed(x),printed(y));
        const detail=y.attributes.arenaSeatDetail?.array,position=y.attributes.position.array;
        if(detail)for(let j=0;j<detail.length;j+=3)if(detail[j+2]===16384){
          metal++;
          const radius=Math.hypot(position[j],position[j+2]);
          assert(radius>=5.35&&radius<=9.3);
        }
      }
      assert.equal(metal,5504);b.dispose();
    }
    a.dispose();
  }
});

test('table halls opt into the same scanned grandstand without extra render objects, with mobile fallback', async () => {
  const { detailedTableArena } = await import('./arenaGraphics.js');
  const renderer = { isWebGLRenderer: true, capabilities: { isWebGL2:true, maxTextureSize: 4096 } };
  const T = { ...THREE, TextureLoader:class{load(_url,done){const t=new THREE.Texture();done(t);return t;}} };
  for (const game of ['Chess Battle Royal','Checkers Battle Royal','Backgammon','OLIGARCHS',
    'Domino Royal','Murlan Royale','Texas Hold’em','Four in Row Royal','Ludo Battle Royal','Snake & Ladder']) {
    const detailed = detailedTableArena(renderer,game,'fhd60',{deviceMemory:4});
    assert.equal(detailed,true,game);
    for (const preset of ['low', 'sd30']) {
      assert.equal(detailedTableArena(renderer, game, preset, {deviceMemory: 8, hardwareConcurrency: 8}), false, game);
    }
    for(const device of [{deviceMemory:2}, {deviceMemory:8,connection:{saveData:true}}, {}]) {
      assert.equal(detailedTableArena(renderer,game,'fhd60',device),false);
    }
    assert.equal(detailedTableArena(renderer,game,'qhd90',{hardwareConcurrency:8}),true);
    const root = new T.Group();
    const venue = buildBowl(T, game, root, [1.4,1.4], 1, false, 1024, false, undefined, detailed);
    assert.equal(venue.seats.length,240);
    assert.equal(root.children.length,10);
    const terrace = root.children.find(obj=>obj.name.startsWith('Terrace'));
    assert.ok(terrace.geometry.getAttribute('arenaSeatDetail'));
    assert.ok(terrace.material.userData.arenaSeatFabric);
    venue.dispose();
  }
  assert.equal(detailedTableArena(renderer,'Air Hockey','uhd120',{deviceMemory:8}),false);
});
