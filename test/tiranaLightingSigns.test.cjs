const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {createRequire}=require('node:module');
const web=createRequire(path.resolve(__dirname,'../webapp/package.json'));
const ts=web('typescript'),T=web('three');
function load(file,deps,extra={}){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:k=>deps[k]||{},console,...extra});return module.exports;
}
async function lightingAt(LAMPS,groundHeight){
 const base='webapp/src/games/tirana-environment/';
 const core=await import('../webapp/src/games/tirana-environment/urbanLightingCore.mjs');
 const {nearbyIndex}=await import('../webapp/src/games/tirana-street-life/streetModels.mjs');
 const scan=load(base+'streetLampPaintScan.ts',{three:T},{atob});
 const road=load(base+'AerialRoadLightmap.ts',{three:T});
 const aerial=load(base+'AerialStreetLights.ts',{three:T,'./AerialRoadLightmap':road});
 const {UrbanLighting}=load(base+'UrbanLighting.ts',{
  three:T,'./streetLampPaintScan':scan,'./AerialStreetLights':aerial,
  '../tirana-neighbourhood/data.mjs':{NEIGHBOURHOOD:{storefronts:[]}},
  '../tirana-city-source/businessSignRegistry.mjs':{BUSINESS_SIGNS:[]},
  '../tirana-street-life/streetModels.mjs':{nearbyIndex},
  '../tirana-street-life/registry.mjs':{STREET_LIFE:{storefronts:[]}},
  './urbanLampRegistry.mjs':{LAMPS},'../tirana-east/terrainCore.mjs':{groundHeight},
  './urbanLightingCore.mjs':core
 });
 return new UrbanLighting();
}
test('lamp range fades continuously and daylight disables street illumination',async()=>{
 const {localLampStrength,urbanLightLevel}=await import('../webapp/src/games/tirana-environment/urbanLightingCore.mjs');
 assert.equal(localLampStrength(0),1);assert.equal(localLampStrength(24),1);assert.equal(localLampStrength(36),.5);assert.equal(localLampStrength(48),0);assert.equal(localLampStrength(Infinity),0);
 assert.equal(urbanLightLevel({daylight:1,night:0}),0);assert.equal(urbanLightLevel({daylight:0,night:1}),1);
});
test('lamp poles and emitters remain above elevated streets and stale emitters switch off',async()=>{
 const lamps=await lightingAt([{x:0,z:0,yaw:0}],()=>90);lamps.update({x:0,z:0},0);const matrix=new T.Matrix4();lamps.shafts.getMatrixAt(0,matrix);assert.ok(Math.abs(matrix.elements[13]-93.23)<.001);assert.equal(lamps.lights[0].position.y,96.05);assert.equal(lamps.lights[0].userData.lightAvailable,true);
 lamps.lights[0].intensity=120;lamps.update({x:1000,z:1000},1);assert.equal(lamps.lights[0].intensity,0);assert.equal(lamps.lights[0].userData.lightAvailable,false);lamps.dispose();
});
test('road names share a bounded atlas, read from both sides, and cull far boards',async()=>{
 const {nearbyIndex}=await import('../webapp/src/games/tirana-street-life/streetModels.mjs');
 const labels=[];const ctx={clearRect(){},fillRect(){},strokeRect(){},beginPath(){},ellipse(){},fill(){},stroke(){},fillText(text){labels.push(text);}};
 const {StreetSignFaces}=load('webapp/src/games/tiranastreets/StreetSignFaces.ts',{three:T,'../tirana-street-life/streetModels.mjs':{nearbyIndex}},{document:{createElement:()=>({getContext:()=>ctx})}});
 const signs=new StreetSignFaces(Array.from({length:100},(_,i)=>({x:i,z:0,y:2.5,yaw:0,text:'Rr. Dëshmorët '+i,w:2.35,h:.46,bg:'#123',fg:'#fff'})));
 signs.update({x:0,z:0},0);assert.equal(signs.mesh.count,128);assert.equal(labels.length,64);assert.equal(signs.texture.image.width,2048);assert.equal(signs.texture.image.height,512);
 const front=new T.Matrix4(),back=new T.Matrix4();signs.mesh.getMatrixAt(0,front);signs.mesh.getMatrixAt(1,back);assert.ok(front.elements[0]>0&&back.elements[0]<0);assert.ok(front.elements[14]>0&&back.elements[14]<0);
 signs.update({x:0,z:0},1);assert.equal(labels.length,64,'stable boards do not repaint the canvas');signs.update({x:0,z:0},2,true);assert.equal(signs.mesh.count,64);signs.update({x:10000,z:0},3);assert.equal(signs.mesh.count,0);signs.dispose();
});

test('November drives its lamp directly from weather with no scene traversal',async()=>{
 const lamps=await lightingAt([{x:0,z:0,yaw:0,height:9.4,style:'lana-boulevard-crown'},{x:10,z:0,yaw:0,height:6.4,style:'street-arm'}],()=>0), night={night:1,daylight:0,hour:0};
 lamps.update({x:0,z:0},0,false,night);
 assert.equal(lamps.crownShafts.count,1);assert.equal(lamps.crownHeads.count,8);assert.equal(lamps.crownBulbs.count,8);
 assert.equal(lamps.shafts.count,1);assert.equal(lamps.bulbs.count,1);
 assert.equal(lamps.lights[0].position.y,9.4);
 assert.ok(lamps.lights[0].intensity>0&&lamps.bulb.emissiveIntensity>0);
 assert.equal(lamps.group.children.filter(o=>o.isPointLight).length,10);
 lamps.update({x:0,z:0},.05,false,{night:0,daylight:1,hour:12});
 assert.equal(lamps.lights[0].intensity,0);assert.equal(lamps.bulb.emissiveIntensity,0);
 lamps.update({x:10000,z:10000},1,true,night);
 assert.equal(lamps.crownShafts.count,0);assert.ok(lamps.lights.every(light=>light.intensity===0));
 lamps.dispose();lamps.dispose();
});
test('short documented lit roads receive sparse infill; private, unlit, bridge and unreviewed road pieces do not',async()=>{
 const {streetLampPlacements,tiranaLampStyle}=await import('../webapp/src/games/tirana-environment/urbanLightingCore.mjs');
 const road=(x,attrs)=>({a:[x,0],b:[x+12,0],w:6,...attrs});
 const result=streetLampPlacements({roads:[road(0,{name:'Rruga Bardhyl'}),road(70,{name:'Rruga Luigj Gurakuqi',lit:'no'}),
  road(140,{name:'Side St',lit:'yes',access:'private'}),road(210,{name:'Side St',lit:'yes',bridge:true}),
  road(280,{name:'Unreviewed'}),road(350,{name:'Source-tagged',lit:'yes'})]});
 assert.deepEqual(result.map(p=>p.road),['Rruga Bardhyl','Source-tagged']);
 const origin=[41.3275,19.8188],x=(19.819561-origin[1])*111320*Math.cos(origin[0]*Math.PI/180),z=(origin[0]-41.322815)*111320;
 assert.equal(tiranaLampStyle('Bulevardi Dëshmorët e Kombit',x,z,origin),'lana-boulevard-crown');
 assert.equal(tiranaLampStyle('Bulevardi Dëshmorët e Kombit',x,z+120,origin),'street-arm');
 assert.equal(tiranaLampStyle('Bulevardi Bajram Curri',x,z,origin),'street-arm');
});

test('only Career opts into asphalt light pools beneath street fixtures',async()=>{
 const lamps=[{x:60,z:0,yaw:0,height:6.4,style:'street-arm'}];
 const night={night:1,daylight:0,hour:23};
 for(const career of [undefined,true]){
  const lighting=await lightingAt(lamps,()=>0);
  const asphalt=new T.MeshStandardMaterial(),camera=new T.PerspectiveCamera();
  camera.position.y=2;
  lighting.enableAerialLampView(asphalt,career);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  asphalt.onBeforeCompile(shader,{});
  const map=shader.uniforms.aerialRoadMap.value;
  const version=map.version;
  lighting.update({x:0,z:0},0,false,night);
  lighting.updateAerialLampView(camera,0,false,night,1);
  assert.equal(shader.uniforms.streetGrid.value.z,career?1:0);
  assert.equal(map.version,career?version+1:version);
  assert.equal(lighting.group.children.filter(o=>o.isPointLight).length,10);
  lighting.dispose();asphalt.dispose();
 }
});
