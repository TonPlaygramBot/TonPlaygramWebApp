const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const web=createRequire(resolve(__dirname,'../webapp/package.json'));

const bundle=web('esbuild').build({
  entryPoints:[resolve(__dirname,'../webapp/src/games/tirana-environment/ResidentialYards.ts')],
  platform:'node',format:'esm',bundle:true,write:false,logLevel:'silent'
}).then(result=>import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')));

function plot(x,seed) {
  // Frontage and side walls straddle a cell boundary.
  const p=[[x,14],[x+12,14],[x+12,25],[x,25]];
  return p.map((a,i)=>[...a,...p[(i+1)%4],1.5,seed%4,i?0:3.2,seed]);
}

test('one yard remains a single batch through streaming, distance changes and disposal',async()=>{
  const {ResidentialYards}=await bundle;
  const layer=new ResidentialYards(undefined,plot(66,1));
  const {children}=layer.group;
  layer.update({x:NaN,z:20});
  assert.equal(children.length,0);
  layer.update({x:67,z:20});
  assert.equal(children.length,1);
  const near=children[0];
  const releases={near:0,geo:0,mat:0};
  near.addEventListener('dispose',()=>releases.near++);
  near.geometry.addEventListener('dispose',()=>releases.geo++);
  near.material.addEventListener('dispose',()=>releases.mat++);
  assert.equal(near.name,'Oborret:near');
  assert.ok(near.instanceMatrix.array.every(Number.isFinite));
  assert.ok(near.instanceColor.array.every(Number.isFinite));
  assert.ok(near.boundingSphere.radius>6);
  layer.update({x:68,z:20});
  assert.equal(near,children[0]);
  layer.update({x:25,z:20},true);
  assert.equal(children.length,1);
  const far=children[0];
  assert.equal(far.name,'Oborret:far');
  assert.ok(far.count>0 && far.count<near.count);
  assert.equal(far.geometry,near.geometry);
  assert.equal(far.material,near.material);
  assert.deepEqual(releases,{near:1,geo:0,mat:0});
  layer.update({x:25,z:20},false);
  assert.equal(children[0].name,'Oborret:near');
  layer.update({x:600,z:400});
  assert.equal(children.length,0);
  layer.update({x:67,z:20});
  assert.equal(children[0].count,near.count);
  layer.retire();
  layer.dispose();
  layer.update({x:67,z:20});
  assert.deepEqual(releases,{near:1,geo:1,mat:1});
  assert.equal(children.length,0);
});

test('a track intersecting the return wall excludes the entire house, leaving its neighbour intact',async()=>{
  const {ResidentialYards}=await bundle;
  const cut=(x,z,pad)=>Math.hypot(x-15,z-25)<=pad;
  const around=new ResidentialYards(cut,[...plot(10,4),...plot(36,5)]);
  const expected=new ResidentialYards(undefined,plot(36,5));
  for (const layer of [around,expected]) layer.update({x:20,z:16});
  const [only]=around.group.children;
  assert.equal(around.group.children.length,1);
  assert.ok(only.count>0);
  assert.deepEqual(only.instanceMatrix.array,expected.group.children[0].instanceMatrix.array);
  around.dispose();
  expected.dispose();
});

test('citywide streaming limits first frame work and converges on a stationary view',async()=>{
  const {ResidentialYards}=await bundle;
  const rows=[-140,-70,4,76,150].flatMap((x,i)=>plot(x,i));
  const layer=new ResidentialYards(undefined,rows);
  const {children}=layer.group;
  const viewer={x:12,z:21};
  for (const n of [2,4,5,5]) {
    layer.update(viewer);
    assert.equal(children.length,n);
  }
  const batches=children.slice();
  for (let i=0;i<50;i++) layer.update(viewer);
  assert.ok(batches.every((batch,i)=>children[i]===batch));
  layer.dispose();
});

test('real residential data is streamed in the shared city coordinate frame',async()=>{
  const {ResidentialYards}=await bundle;
  const {RESIDENTIAL_YARD_ROWS:rows}=await import('../webapp/src/games/tirana-environment/residentialYardData.mjs');
  const layer=new ResidentialYards();
  for (const style of [0,1,2,3]) {
    const [ax,az,bx,bz]=rows.find(row=>row[5]===style && row[6]>0);
    const x=(ax+bx)*.5,z=(az+bz)*.5;
    for (let i=0;i<8;i++) layer.update({x,z});
    const group=layer.group.children.find(m=>m.visible && m.name==='Oborret:near' &&
      x>=m.position.x && x<m.position.x+72 && z>=m.position.z && z<m.position.z+72);
    assert.ok(group);
    assert.ok(group.count>5);
  }
  layer.dispose();
});

test('house roof and garden stream with the gate and release their buffers on retirement',async()=>{
  const {ResidentialYards}=await bundle;
  const {hash}=await import('../webapp/src/games/tirana-city-completion/placementCore.mjs');
  const p=[[12,17],[12,23],[20,23],[20,17]];
  const houses=Array.from({length:6},(_,i)=>({
    id:'house-'+i,p:p.map(([x,z])=>[x+15*i,z]),tags:{building:'yes'},h:3.2,heightSource:'unknown'
  }));
  const rows=houses.flatMap((h,i)=>plot(10+15*i,hash(h.id)));
  const layer=new ResidentialYards(undefined,rows,houses);
  layer.update({x:55,z:20});
  const tile=layer.group.getObjectByName('Tirana:terracotta');
  const garden=layer.group.getObjectByName('Tirana:yard-garden');
  assert.ok(tile&&garden);
  let released=0;
  for(const resource of [tile.geometry,tile.material,tile.material.map,garden.geometry,garden.material]){
    resource.addEventListener('dispose',()=>released++);
  }
  layer.dispose();
  layer.retire();
  assert.equal(released,5);
});

test('the canopy shares its garden draw, respects track filtering and is released outside near range',async()=>{
  const {ResidentialYards}=await bundle;
  const {RESIDENTIAL_YARD_ROWS:rows}=await import('../webapp/src/games/tirana-environment/residentialYardData.mjs');
  const gate=rows.find(r=>r[7]===682371989&&r[6]);
  const [ax,az,bx,bz]=gate,x=(ax+bx)*.5,z=(az+bz)*.5;
  const house={id:'405907470',p:[],tags:{building:'yes'},h:6};
  const yards=new ResidentialYards(undefined,[gate],[house]);
  const race=new ResidentialYards(()=>true,[gate],[house]);
  try{
    race.update({x,z});
    assert.equal(race.group.children.length,0);
    yards.update({x,z});
    const mesh=yards.group.children[0],garden=mesh.getObjectByName('Tirana:yard-garden');
    assert.equal(mesh.children.length,1);
    const {position,normal,color}=garden.geometry.attributes;
    assert.ok(position.count>2000&&position.count===color.count&&normal.count===color.count);
    assert.ok(normal.array.every(Number.isFinite));
    const expected=position.array.slice();
    let released=0;
    garden.geometry.addEventListener('dispose',()=>released++);
    yards.update({x:mesh.position.x-41,z},true);
    assert.equal(released,1);
    assert.equal(yards.group.getObjectByName('Tirana:yard-garden'),undefined);
    yards.update({x,z});
    assert.deepEqual(yards.group.getObjectByName('Tirana:yard-garden').geometry.attributes.position.array,expected);
  } finally {yards.dispose();race.dispose();}
});
