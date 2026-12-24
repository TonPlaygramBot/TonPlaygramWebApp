// @vitest-environment node
import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {expect,it,vi} from 'vitest';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {mappedApartmentWindowRows} from '../tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import {facadeFinish,paneCode} from '../tirana-neighbourhood/upperFacade';
import {applyWindowLighting} from '../tirana-environment/windowLighting';
import {eastOwnsWall} from '../tirana-tabakeve/eastAnchors.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';
import {COMPLETION_MESHES} from './meshData.mjs';
import {facadeModules} from './facadeCore.mjs';
import {HomeWindows,kitPaneCode,roomCode,roomGlass} from './homeWindows';

it.each(['kit','housing'] as const)('defines the room light before the atmosphere uses it in %s glazing',layout=>{
  const material=roomGlass(new T.MeshStandardMaterial(),layout);
  try {
    applyWindowLighting(material);
    const shader={...T.ShaderLib.standard};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    const fragment=shader.fragmentShader;
    expect(fragment.match(/vec3 tiranaRoomLight\(float bay\)/g)).toHaveLength(1);
    expect(fragment.indexOf('tiranaRoomLight(bay)')).toBeGreaterThan(fragment.indexOf('vec3 tiranaRoomLight('));
  } finally {
    material.dispose();
  }
});

const b={id:'block',h:16,tags:{building:'apartments','building:levels':'5'},p:[[1020,142],[1040,142],[1040,131],[1020,131]]};
const windows=facadeModules(b).filter(m=>m.flat);
const view={x:1030,z:149};
type Bay=typeof windows[number];
type Glass=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;

it('keeps upper room codes in sync across detail levels and leaves other glazing alone',()=>{
  const rows=mappedApartmentWindowRows(b)!;
  const finish=facadeFinish(b,cityFacadeCharacter(b),rows[0]);
  const panes=windows.filter(w=>w.z>142);
  expect(panes.length).toBe(20);
  for(let j=0;j<panes.length;j++){
    const p=panes[j],row=Math.floor(j/5)+1;
    expect(p.y).toBeCloseTo(rows[row].y);
    expect(roomCode(p)).toBe(paneCode(finish,j%5,row));
  }
  for(const patch of [{part:true},{sourceBuildingId:'other'},{name:'Landmark'},
    ...[{building:'yes'},{building:'office'},{shop:'hardware'},{historic:'yes'},
      {'building:colour':'#333333'},{'building:levels':'?'}].map(tags=>({tags:{...b.tags,...tags}}))]){
    expect(facadeModules({...b,...patch}).some(p=>roomCode(p)>0)).toBe(false);
  }
});

it('retains the exposed row and the full pane code on generic walls without furnishing them',()=>{
  const host={...b,id:'kit-test',neighbourhood:true,tags:{...b.tags,building:'yes'}};
  const partyWalls=new WeakMap([[host.p[0],{p:host.p,h:5.5}]]);
  const panes=facadeModules(host,{partyWalls}).filter(p=>p.glazing&&p.z>142);
  const finish=facadeFinish(host,cityFacadeCharacter(host),{y:1.664});
  expect(panes).toHaveLength(15);
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),panes.length);
  const original=mesh.material;
  const root=new T.Group(),windows=new HomeWindows(root);
  try {
    windows.bind(mesh);
    for(const [i,pane] of panes.entries()){
      const code=paneCode(finish,i%5,2+Math.floor(i/5));
      expect(pane.flat).toBeUndefined();
      expect(roomCode(pane)).toBe(0);
      expect(kitPaneCode(pane)).toBe(256+code);
      windows.include(i,pane,view,true);
      expect(mesh.geometry.getAttribute('cityBay').getX(i)).toBe(256+code);
    }
    windows.flush();
    expect(root.children).toHaveLength(0);
    for(const change of [{name:'Named'},{part:true},{tags:{...host.tags,shop:'bakery'}}]){
      expect(facadeModules({...host,...change}).some(p=>kitPaneCode(p)>0)).toBe(false);
    }
  }finally{windows.dispose();mesh.dispose();mesh.geometry.dispose();original.dispose();}
});

it('keeps dedicated walls free and never mounts extra planters on balcony bays',()=>{
  let protectedBays=0,regular=0,sills=0;
  for(const b of NEIGHBOURHOOD.buildings){
    if(!['residential','apartments'].includes(b.tags?.building))continue;
    const walls=facadeEdges(b.p).filter(e=>eastOwnsWall(b,e));
    const modules=facadeModules(b,{allowEstimatedHeight:true});
    const key=(p:Bay)=>[p.x,p.y,p.z].join(',');
    const balconies=new Set(modules.filter(m=>m.model==='balcony_bay').map(key));
    for(const p of modules){
      if(p.model!=='window_bay')continue;
      const dedicated=walls.some(e=>Math.abs((p.x-e.x)*e.nx+(p.z-e.z)*e.nz)<.08&&
        Math.abs((p.x-e.x)*e.ux+(p.z-e.z)*e.uz)<e.length/2);
      if(dedicated){protectedBays++;expect(roomCode(p)).toBe(0);}
      if(!p.flat)continue;
      regular++;
      if(!p.flat.sill||roomCode(p)%4!==1)continue;
      if(balconies.has(key(p)))throw Error('occupied sill '+p.buildingId);
      sills++;
    }
  }
  expect(protectedBays).toBeGreaterThan(0);
  expect(regular).toBeGreaterThan(100000);
  expect(sills).toBeGreaterThan(20000);
});

it('reuses one near batch, mounts on the original stone ledge and clears it when facing away',()=>{
  const root=new T.Group(),windowsLayer=new HomeWindows(root);
  const p=windows.find(w=>w.z>142&&w.flat?.sill&&roomCode(w)%4===1)!;
  expect(p).toBeDefined();
  const refresh=(battery=false,z=149)=>{
    for(let i=0;i<90;i++)windowsLayer.include(i,p,{x:1030,z},battery);
    windowsLayer.flush();
  };
  refresh(false,130);
  expect(root.children).toHaveLength(0);
  refresh();
  const mesh=root.getObjectByName('Tirana:geranium-sills') as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>;
  expect(mesh.count).toBe(64);
  const slab=COMPLETION_MESHES.models.window_bay.find(part=>part.material==='stone')!;
  const slabY=slab.position.filter((_,i)=>i%3===1).filter(y=>y<0);
  const matrix=new T.Matrix4();
  mesh.getMatrixAt(0,matrix);
  expect(matrix.elements[13]).toBeCloseTo(p.y+Math.max(...slabY)*p.scaleY!);
  expect(Math.abs(matrix.elements[12]-p.x)+matrix.elements[0]*.51).toBeLessThan(.88*p.scaleX!);
  expect(mesh.geometry.getAttribute('position').count/3).toBeLessThan(100);
  refresh(true,p.z);
  expect(mesh.count).toBe(18);
  refresh(true,170);
  expect(mesh.visible).toBe(false);
  expect(mesh.count).toBe(0);
  let releases=0;
  const onRelease=()=>releases++;
  mesh.geometry.addEventListener('dispose',onRelease);
  mesh.material.addEventListener('dispose',onRelease);
  mesh.addEventListener('dispose',onRelease);
  windowsLayer.dispose();windowsLayer.dispose();
  expect(releases).toBe(3);
  expect(root.children).toHaveLength(0);
});

it('streams the original Blender kit with the same glass, day/night hooks and sorted codes',async()=>{
  const raw=await readFile(new URL('../../../public/assets/tirana-streets/completion/city-completion-kit.glb',import.meta.url));
  const loader=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(function(this:GLTFLoader){
    return this.parseAsync(new Uint8Array(raw).buffer,'');
  });
  const layer=new FacadeCompletionLayer([b]);
  const glass=()=>layer.group.children.find(o=>o instanceof T.InstancedMesh&&o.material.name==='Tirana:apartment-panes') as Glass;
  const codes=(mesh:Glass)=>Array.from(mesh.geometry.getAttribute('cityBay').array.slice(0,mesh.count));
  try{
    layer.update(0,view);
    const a=glass(),expected=codes(a);
    expect(new Set(expected).size).toBeGreaterThan(10);
    expect(expected).not.toContain(0);
    expect(a.material.userData.environmentWindow).toBe(true);
    // Racing lights the cached material before the async GLB replaces its instances.
    expect(a.material.emissive.getHex()).toBe(0);
    layer.setNightWindows();
    layer.setNightWindows();
    expect(a.material.emissive.getHex()).toBe(0xffe3b0);
    expect(a.material.emissiveIntensity).toBe(1.15);
    const shader={...T.ShaderLib.standard};
    a.material.onBeforeCompile(shader as Parameters<typeof a.material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain('attribute float cityBay');
    expect(shader.fragmentShader).toContain('vec4 apartmentInterior');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=paneLight');
    expect(shader.fragmentShader).toContain('#ifdef TIRANA_UPPER_PANES');
    expect(shader.fragmentShader).toContain('bay=mod(bay,256.)');
    expect(shader.fragmentShader.match(/tiranaRoomLight\(bay\)/g)).toHaveLength(1);
    await vi.waitFor(()=>{
      expect(layer.group.userData.assetError).toBeUndefined();
      expect(layer.group.userData.source).toBe('Blender glTF kit');
    });
    layer.update(.1,view,true);
    const loaded=glass();
    expect(loaded.geometry).not.toBe(a.geometry);
    expect(loaded.material).toBe(a.material);
    expect(codes(loaded)).toEqual(expected);
    layer.update(1,{x:1e5,z:1e5});
    expect(loaded.count).toBe(0);
    expect(loaded.visible).toBe(false);
    layer.update(2,view);
    expect(codes(loaded)).toEqual(expected);
    let released=0;
    a.material.addEventListener('dispose',()=>released++);
    layer.dispose();layer.dispose();
    expect(released).toBe(1);
  }finally{layer.dispose();loader.mockRestore();}
});

it('keeps the ordinary weather bit separate from stable room and planter codes',()=>{
  const group=new T.Group(),weather={value:new T.Vector2(.96,1)};
  const layer=new HomeWindows(group,weather);
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),4),original=mesh.material;
  const pane=windows.find(p=>p.flat&&!p.flat.sill)!;
  try{
    layer.bind(mesh);
    const code=kitPaneCode(pane);
    expect(code).toBeGreaterThan(0);
    layer.include(0,pane,view,false,true);
    layer.include(1,pane,view,false,false);
    const generic={...pane,flat:undefined,glazing:{style:pane.flat.style,column:pane.flat.column,row:pane.flat.row}};
    layer.include(2,generic,view,false,true);
    layer.include(3,{...pane,flat:undefined},view,false,true);
    const marks=mesh.geometry.getAttribute('cityBay');
    expect([0,1,2,3].map(i=>marks.getX(i))).toEqual([code+512,code,kitPaneCode(generic),0]);
    const material=mesh.material;
    const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.uniforms.tiranaGlassWeather).toBe(weather);
    expect(shader.fragmentShader).toContain('code=mod(code,512.)');
    expect(shader.fragmentShader).toContain('metalnessFactor*=smoothstep(38.,82.,length(vViewPosition))');
    expect(shader.fragmentShader.match(/vec3 tiranaWindowReflection\(/g)).toHaveLength(1);
    expect(material.customProgramCacheKey()).toBe('tirana-apartment-weather-panes-v2');
    const aged=roomGlass(new T.MeshStandardMaterial(),'housing',weather);
    try{
      const legacy={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}};
      aged.onBeforeCompile(legacy as Parameters<typeof aged.onBeforeCompile>[0],{} as T.WebGLRenderer);
      expect(legacy.uniforms.tiranaGlassWeather).toBeUndefined();
      expect(aged.customProgramCacheKey()).toBe('tirana-aged-apartment-panes-v2');
    }finally{aged.dispose();}
  }finally{layer.dispose();mesh.dispose();mesh.geometry.dispose();original.dispose();}
});
