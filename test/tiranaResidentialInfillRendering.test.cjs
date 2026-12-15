const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const web=createRequire(resolve(__dirname,'../webapp/package.json'));
const bundle=web('esbuild').build({
  entryPoints:[resolve(__dirname,'../webapp/src/games/tirana-environment/ResidentialYards.ts')],
  platform:'node',format:'esm',bundle:true,write:false,logLevel:'silent'
}).then(result=>import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')));

function front(seed,flank,style=0,z=34){
  const half=flank+1.3;
  return [-135-.6*half,z-.8*half,-135+.6*half,z+.8*half,1.42,style,2.6,seed,0,0,1];
}

// Project the vertices of the actual instanced ironwork, masonry and trim
// back into metres along a rotated edge, including the block transform.
function assertOpening(group,row){
  const [ax,az,bx,bz,,,gap]=row;
  const len=Math.hypot(bx-ax,bz-az), ux=(bx-ax)/len, uz=(bz-az)/len;
  const origin=group.children[0].position;
  let left=-Infinity,right=Infinity;
  group.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return;
    const m=mesh.instanceMatrix.array,p=mesh.geometry.attributes.position;
    for(let i=0;i<mesh.count*16;i+=16){
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
        const dx=origin.x+m[i+12]+m[i]*x+m[i+4]*y+m[i+8]*z-(ax+bx)*.5;
        const dz=origin.z+m[i+14]+m[i+2]*x+m[i+6]*y+m[i+10]*z-(az+bz)*.5;
        const along=dx*ux+dz*uz;
        assert.ok(Math.abs(along)<=len*.5+.0001);
        assert.ok(Math.abs(along)>=gap*.5-.0001);
        if(along<0)left=Math.max(left,along);
        else right=Math.min(right,along);
      }
    }
  });
  assert.ok(Math.abs(left+gap*.5)<.0001 && Math.abs(right-gap*.5)<.0001);
}

test('short, stone-capped and long flanks leave the exact gate width open across both detail levels',async()=>{
  const {ResidentialYards}=await bundle;
  for(const flank of [1.08,1.7,2.8,10])for(const style of [0,1,2,3]){
    const row=front(399,flank,style);
    const layer=new ResidentialYards(undefined,[],[],[row]);
    layer.update({x:-135,z:34});
    const near=layer.group.getObjectByName('Oborret:gates:near');
    assert.equal(near.count,2);
    assertOpening(layer.group,row);
    const walls=layer.group.getObjectByName('Oborret:near');
    if(flank===1.08) assert.equal(walls,undefined);
    else assert.ok(walls.count>=4);
    let drops=0,units=0;
    near.addEventListener('dispose',()=>drops++);
    near.geometry.addEventListener('dispose',()=>units++);
    layer.update({x:-24,z:34},true);
    const far=layer.group.getObjectByName('Oborret:gates:far');
    assert.equal(drops,1);
    assert.equal(units,0);
    assert.equal(far.count,2);
    assert.deepEqual(far.instanceMatrix.array,near.instanceMatrix.array);
    assertOpening(layer.group,row);
    layer.dispose();layer.dispose();
    assert.equal(units,1);
  }
});

test('one gate batch per cell retains paired paint, trims and buffers across camera movement',async()=>{
  const {ResidentialYards}=await bundle;
  const layer=new ResidentialYards(undefined,[],[],[front(1,4,1,12),front(2,4,0,33),front(3,4,3,56)]);
  layer.update({x:-135,z:34});
  const {group}=layer;
  const batch=group.getObjectByName('Oborret:gates:near');
  assert.equal(batch.count,6);
  assert.equal(group.children.length,1);
  assert.equal(group.children[0].children.length,1);
  const triplets=new Set();
  for(let i=0;i<18;i+=6){
    const tint=batch.instanceColor.array;
    assert.deepEqual(tint.slice(i,i+3),tint.slice(i+3,i+6));
    triplets.add(tint.slice(i,i+3).join());
  }
  assert.equal(triplets.size,3);
  const shader={vertexShader:'#include <color_vertex>'};
  batch.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/mix\(color.xyz,vColor.xyz,enamel\)/);
  assert.ok(batch.geometry.getAttribute('enamel').normalized);
  const disposed=[];
  for(const resource of [batch.geometry,batch.material,batch])resource.addEventListener('dispose',()=>disposed.push(resource));
  layer.update({x:400,z:400});
  assert.deepEqual(disposed,[batch]);
  layer.update({x:-135,z:34});
  assert.equal(group.getObjectByName('Oborret:gates:near').geometry,batch.geometry);
  layer.dispose();
  assert.equal(disposed.length,3);
  assert.ok(disposed.includes(batch.geometry)&&disposed.includes(batch.material));
});

test('a custom track through a new return wall omits its whole yard, including a pre-existing frontage',async()=>{
  const {ResidentialYards}=await bundle;
  const existing=[2,0,16,0,1.2,0,3.2,98,0,0];
  const side=[16,0,16,9,1.2,0,0,98,0,0,1];
  const hit=(x,z,pad)=>Math.hypot(x-16,z-8)<pad;
  const layer=new ResidentialYards(hit,[existing],[],[side]);
  layer.update({x:8,z:0});
  assert.equal(layer.group.children.length,0);
  layer.dispose();
});

test('extra edges follow short ground spans and never add houses, plants or entrances to an existing garden',async()=>{
  const {ResidentialYards}=await bundle;
  const {RESIDENTIAL_YARD_ROWS}=await import('../webapp/src/games/tirana-environment/residentialYardData.mjs');
  const old=RESIDENTIAL_YARD_ROWS.find(r=>r[7]===682371989&&r[6]);
  const x0=Math.floor((old[0]+old[2])/144)*72,z0=Math.floor((old[1]+old[3])/144)*72;
  const house={id:'405907470',p:[],tags:{building:'yes'},h:6};
  const edge=[x0+11,z0+8,x0+44,z0+8,1.48,1,0,20,0,0,1];
  const gate=[x0+11,z0+45,x0+23,z0+45,1.52,3,2.64,2,0,0,1];
  const plain=new ResidentialYards(undefined,[],[],[edge]);
  const original=new ResidentialYards(undefined,[old],[house]);
  const mixed=new ResidentialYards(undefined,[old],[house],[edge,gate]);
  try{
    for(const layer of [original,mixed,plain])layer.update({x:x0+32,z:z0+36});
    const matrix=plain.group.children[0].instanceMatrix.array;
    for(let i=0;i<matrix.length;i+=16)assert.ok(Math.hypot(matrix[i],matrix[i+2])<=3.0001);
    const garden=layer=>layer.group.getObjectByName('Tirana:yard-garden').geometry.attributes.position.array;
    assert.deepEqual(garden(mixed),garden(original));
    assert.equal(mixed.group.getObjectByName('Oborret:gates:near').count,2);
  }finally{
    for(const layer of [original,mixed,plain])layer.dispose();
  }
});

test('mapped gate pairs keep their source centre open at both detail levels and yield to custom courses',async()=>{
  const {ResidentialYards}=await bundle;
  const {MAPPED_YARD_GATES}=await import('../webapp/src/games/tirana-environment/mappedYardGates.mjs');
  for(const row of MAPPED_YARD_GATES){
    const x=(row[0]+row[2])/2,z=(row[1]+row[3])/2;
    const yards=new ResidentialYards(undefined,[],[],[],[row]);
    const track=new ResidentialYards((u,v,pad)=>Math.hypot(x-u,z-v)<pad,[],[],[],[row]);
    track.update({x,z});
    assert.equal(track.group.children.length,0);
    yards.update({x,z});
    assert.equal(yards.group.children[0].name,'Oborret:gates:near');
    assertOpening(yards.group,row);
    yards.update({x:Math.floor(x/72)*72-55,z},true);
    assert.equal(yards.group.children[0].name,'Oborret:gates:far');
    assertOpening(yards.group,row);
    track.dispose();
    yards.dispose();
  }
});
