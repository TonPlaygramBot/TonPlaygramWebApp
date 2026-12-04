const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const web=createRequire(path.resolve(__dirname,'../webapp/package.json'));

test('ordinary wall and fence cells stream both map variants with separate material and LOD',async()=>{
 const esbuild=web('esbuild');
 const fixture=await esbuild.build({entryPoints:[path.resolve(__dirname,'../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts')],
  platform:'node',format:'esm',bundle:true,write:false,logLevel:'silent'});
 const {MappedPerimeterWalls}=await import('data:text/javascript;base64,'+Buffer.from(fixture.outputFiles[0].text).toString('base64'));
 const [{WORLD:streets},{WORLD:racing},{TRACKS,makeTrack}]=await Promise.all([
  import('../webapp/src/games/tiranastreets-november/shared/world.mjs'),
  import('../webapp/src/games/kartroyale/racingWorld.mjs'),import('../webapp/src/games/kartroyale/simulation.mjs')]);
 for(const [name,world] of [['streets',streets],['racing',racing]]){
  const layer=new MappedPerimeterWalls(world,name==='racing'?{track:makeTrack(TRACKS[0].id)}:{});
  assert.equal([...layer.cells.values()].flat().length,904);
  const seen=new Set();
  for(const [key,panels] of layer.cells){
   const p=panels.find(r=>r.style==='metal-rail'||r.style==='wire-mesh'||r.style==='wood-rail');
   if(!p||seen.has(p.style))continue;
   seen.add(p.style);
   for(let i=0;i<5;i++)layer.update({x:p.x,z:p.z},true);
   const cell=layer.group.getObjectByName(key);
   assert.ok(cell?.visible);
   const pair=cell.children.filter(c=>c.name.startsWith(p.style));
   assert.equal(pair.length,2);
   assert.equal(pair.filter(x=>x.visible).length,1);
   assert.ok(pair[0].geometry.index.count>pair[1].geometry.index.count);
   assert.equal(pair[0].count,pair[1].count);
  }
  assert.ok(seen.size>=2);
  layer.update({x:50000,z:50000},true);assert.equal(layer.group.children.length,0);
  layer.dispose();layer.dispose();
 }
});
