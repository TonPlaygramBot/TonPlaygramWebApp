const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const yards=import('../webapp/src/games/tirana-environment/mappedYardEnclosures.mjs');
const pitches=import('../webapp/src/games/tirana-environment/mappedPitchFences.mjs');
const infill=import('../webapp/src/games/tirana-environment/mappedBoundaryInfill.mjs');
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
  const {RESIDENTIAL_FRONTAGE_PANELS}=await import('../webapp/src/games/tirana-environment/mappedResidentialFrontageData.mjs');
  const {RESIDENTIAL_RETURN_PANELS}=await import('../webapp/src/games/tirana-environment/mappedResidentialReturnData.mjs');
  const {BOUNDARY_EXTENSIONS}=await import('../webapp/src/games/tirana-environment/mappedBoundaryExtensions.mjs');
  assert.equal(RESIDENTIAL_FRONTAGE_PANELS.length,467);
  assert.equal(RESIDENTIAL_RETURN_PANELS.length,150);
  assert.equal(BOUNDARY_EXTENSIONS.length,190);
  const members=new Set([...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS].map(([id,edge,x,z,u,v])=>[id,edge,x,z,u,v].join(':')));
  const panels=[...layer.cells.values()].flat();
  const fresh=panels.filter(p=>members.has([p.id,p.edgeIndex,...p.a,...p.b].join(':')));
  const {BOUNDARY_INFILL}=await infill;
  const {PITCH_FENCES}=await pitches;
  assert.equal(PITCH_FENCES.length,34);
  assert.equal(BOUNDARY_INFILL.length,149);
  const {YARD_ENCLOSURES}=await yards;
  assert.equal(panels.length-YARD_ENCLOSURES.length-fresh.length-BOUNDARY_EXTENSIONS.length-BOUNDARY_INFILL.length-PITCH_FENCES.length,978,'pre-existing inventory');
  assert.equal(fresh.length,RESIDENTIAL_FRONTAGE_PANELS.length+RESIDENTIAL_RETURN_PANELS.length,'frontage supplement retained');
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


test('each new source panel has visible cell geometry in both maps',async()=>{
 const esbuild=web('esbuild');
 const fixture=await esbuild.build({entryPoints:[path.resolve(__dirname,'../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts')],
  platform:'node',format:'esm',bundle:true,write:false,logLevel:'silent'});
 const {MappedPerimeterWalls}=await import('data:text/javascript;base64,'+Buffer.from(fixture.outputFiles[0].text).toString('base64'));
 const [{WORLD:streets},{WORLD:racing},{TRACKS,makeTrack},{RESIDENTIAL_AREA_BOUNDARY_PANELS:additions}]=await Promise.all([
  import('../webapp/src/games/tiranastreets-november/shared/world.mjs'),
  import('../webapp/src/games/kartroyale/racingWorld.mjs'),import('../webapp/src/games/kartroyale/simulation.mjs'),
  import('../webapp/src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs')]);
 const edgeKey=(id,a,b)=>[id,...a,...b].join(':');
 const expected=new Set(additions.map(([id,_edge,ax,az,bx,bz])=>edgeKey(id,[ax,az],[bx,bz])));
 assert.equal(expected.size,74);
 const {RESIDENTIAL_FRONTAGE_PANELS}=await import('../webapp/src/games/tirana-environment/mappedResidentialFrontageData.mjs');
 for(const [id,_edge,ax,az,bx,bz] of RESIDENTIAL_FRONTAGE_PANELS)expected.add(edgeKey(id,[ax,az],[bx,bz]));
 assert.equal(expected.size,74+RESIDENTIAL_FRONTAGE_PANELS.length);
 const {RESIDENTIAL_RETURN_PANELS}=await import('../webapp/src/games/tirana-environment/mappedResidentialReturnData.mjs');
 for(const [id,_edge,ax,az,bx,bz] of RESIDENTIAL_RETURN_PANELS)expected.add(edgeKey(id,[ax,az],[bx,bz]));
 assert.equal(expected.size,74+RESIDENTIAL_FRONTAGE_PANELS.length+RESIDENTIAL_RETURN_PANELS.length);
 const {BOUNDARY_EXTENSIONS}=await import('../webapp/src/games/tirana-environment/mappedBoundaryExtensions.mjs');
 for(const [id,_edge,ax,az,bx,bz] of BOUNDARY_EXTENSIONS)expected.add(edgeKey(id,[ax,az],[bx,bz]));
 assert.equal(expected.size,74+RESIDENTIAL_FRONTAGE_PANELS.length+RESIDENTIAL_RETURN_PANELS.length+190);
 const {BOUNDARY_INFILL}=await infill;
 for(const [id,_edge,ax,az,bx,bz] of BOUNDARY_INFILL)expected.add(edgeKey(id,[ax,az],[bx,bz]));
 assert.equal(expected.size,74+RESIDENTIAL_FRONTAGE_PANELS.length+RESIDENTIAL_RETURN_PANELS.length+190+149);
 const {PITCH_FENCES}=await pitches;
 for(const [id,_edge,ax,az,bx,bz] of PITCH_FENCES)expected.add(edgeKey(id,[ax,az],[bx,bz]));
 assert.equal(expected.size,74+RESIDENTIAL_FRONTAGE_PANELS.length+RESIDENTIAL_RETURN_PANELS.length+190+149+34);
 const {YARD_ENCLOSURES}=await yards;
 const before=expected.size;
 for(const [id,_edge,ax,az,bx,bz] of YARD_ENCLOSURES)expected.add(edgeKey(id,[ax,az],[bx,bz]));
 assert.equal(expected.size,before+YARD_ENCLOSURES.length);
 for(const [name,world] of [['streets',streets],['racing',racing]]){
  const layer=new MappedPerimeterWalls(world,name==='racing'?{track:makeTrack(TRACKS[0].id)}:{});
  const seen=new Set();
  for(const [key,panels] of layer.cells){
   const supplement=panels.filter(p=>expected.has(edgeKey(p.id,p.a,p.b)));
   if(!supplement.length)continue;
   const pivot=supplement[0];
   for(let n=0;n<6;n++)layer.update({x:pivot.x,z:pivot.z},true);
   const cell=layer.group.getObjectByName(key);
   assert.ok(cell?.visible);
   for(const p of supplement){
    const fence=p.style==='wire-mesh'||p.style==='metal-rail'||p.style==='wood-rail';
    const review=p.id===1233009531?'qemal-stafa':p.id===1181516497?'zhan-dark':undefined;
    assert.ok(cell.children.some(mesh=>mesh.visible&&mesh.isInstancedMesh&&mesh.count>0&&
      (review?mesh.name.startsWith('Tirana:railed-wall:'+review+':'):fence?mesh.name.startsWith(p.style):mesh.name==='')));
    seen.add(edgeKey(p.id,p.a,p.b));
   }
  }
  assert.deepEqual(seen,expected);
  layer.dispose();
 }
});
