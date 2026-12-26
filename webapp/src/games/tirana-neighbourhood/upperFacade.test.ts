import {expect, test} from 'vitest';
import * as T from 'three';
import {facadeFinish, installUpperGlass, paneCode} from './upperFacade';
import {appendBuildingShell} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';
import {applyWindowLighting} from '../tirana-environment/windowLighting';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';

const block = {id:'example',p:[[1020,142],[1040,142],[1040,131],[1020,131]],h:16,
  tags:{building:'apartments','building:levels':'5'}};

test('upper panes on the streamed shell match the six-vertex near bays, preserving the ground floor and roof', () => {
  const wall = new T.MeshStandardMaterial(), glass = new T.MeshStandardMaterial();
  const cells = new MappedBuildingCells([block],wall,glass,false,false,true);
  const packed:number[] = [];
  appendBuildingShell(block,[],[],[],packed);
  const finish = facadeFinish(block,cityFacadeCharacter(block),{y:1.6});
  expect(finish >> 5).toBe(1); // Ali Demi
  expect(packed.slice(0,24)).toEqual(Array(24).fill(0));
  expect(packed[26] >> 9).toBe(5);
  expect(packed[26] & 511).toBe(finish);
  const near = cells.build([block],true);
  const panes = near.children.filter(o => o instanceof T.Mesh && o.material===glass) as T.Mesh[];
  expect(panes.length).toBe(1);
  const g = panes[0].geometry;
  const codes = g.getAttribute('cityBay').array;
  expect(codes).toBeInstanceOf(Uint8Array);
  expect(codes.length).toBe(g.getAttribute('position').count);
  expect(g.getAttribute('uv').array.byteLength+codes.byteLength).toBe(codes.length*3);
  const firstEdge = Array.from(codes.slice(0,5*5*6));
  for(let row=0;row<5;row++) for(let column=0;column<5;column++){
    const i = (row*5+column)*6;
    const projected = row===0 ? 0 : 32+(finish*13+row*17+column*23)%32;
    expect(firstEdge.slice(i,i+6)).toEqual(Array(6).fill(projected));
  }
  near.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
  cells.dispose();glass.dispose();wall.dispose();
});

test('district profiles vary while preserving protected glass, authored upper parts and the first full-height bay',()=>{
  const styles=['ali-demi','myslym-shyri','blloku','city-apartment','city-retail','city-low-rise','city-neutral'];
  const codes=styles.map(id=>paneCode(facadeFinish(block,{id}),0,0));
  expect(codes.map(i=>i>>5)).toEqual([1,2,3,4,5,6,7]);
  expect(paneCode(facadeFinish(block,null),1,1)).toBe(0);
  expect(facadeFinish({...block,sourceBuildingId:'owner'},{id:'ali-demi'})).toBe(0);
  const custom={...block,tags:{...block.tags,'building:material':'stone'}};
  expect(facadeFinish(custom,cityFacadeCharacter(custom))).toBe(0);
});

test('instanced and static materials chain with the room-lighting hook exactly once',()=>{
  const glass = new T.MeshStandardMaterial();
  installUpperGlass(glass,true);
  expect(glass.userData.environmentWindow).toBe(true);
  applyWindowLighting(glass);
  installUpperGlass(glass);
  const shader = {...T.ShaderLib.standard};
  glass.onBeforeCompile(shader as Parameters<typeof glass.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('attribute float cityBay');
  expect(shader.fragmentShader.match(/vec4 tiranaPane\(/g)).toHaveLength(1);
  expect(shader.fragmentShader).toContain('#define TIRANA_UPPER_PANES');
  expect(shader.fragmentShader).toContain('#ifdef TIRANA_UPPER_PANES');
  expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=paneMask');
  expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=step(.5,vTiranaPane.z)');
  glass.dispose();
});

test('view-dependent reveals use the same sight convention on city quads and streamed shells', async () => {
  const {installFacadePhotomaterials} = await import('./facadePhotomaterials');
  const wall = new T.MeshStandardMaterial(), glass = new T.MeshStandardMaterial();
  const atlas = installFacadePhotomaterials(wall, undefined, false);
  installUpperGlass(glass);
  for (const material of [wall,glass]) {
    const shader = {...T.ShaderLib.standard, uniforms:{}};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.fragmentShader).toContain('tiranaSight(vViewPosition, vNormal, mat3(viewMatrix))');
    expect(shader.fragmentShader).toContain('vec2 room = inset - slope');
    expect(shader.fragmentShader).toContain(',TIRANA_SIGHT TIRANA_STREET_ARGS);');
    expect(shader.fragmentShader).toContain('openGlass*exposed');
    expect(shader.fragmentShader).toContain('#ifdef FLAT_SHADED');
  }
  atlas.dispose();
  glass.dispose(); wall.dispose();
});

test('street optics opt in on both glazing tiers without changing the shutter or night occupancy masks', async () => {
  const {installFacadePhotomaterials}=await import('./facadePhotomaterials');
  const shaders=[];
  const keys=[];
  for (const optedIn of [false,true]) {
    const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
    wall.userData.tiranaStreetGlass=optedIn;
    glass.userData.tiranaStreetGlass=optedIn;
    const atlas=installFacadePhotomaterials(wall,undefined,false);
    installUpperGlass(glass,true);
    applyWindowLighting(glass);
    const compiled=[wall,glass].map(material=>{
      const shader={...T.ShaderLib.standard, uniforms:{}};
      material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
      return shader.fragmentShader;
    });
    shaders.push(compiled);
    keys.push([wall.customProgramCacheKey(),glass.customProgramCacheKey()]);
    for (const shader of compiled) {
      expect(shader.includes('#define TIRANA_STREET_GLASS')).toBe(optedIn);
      expect(shader).toContain('openGlass*exposed*(1.-shade)*(1.-.46*curtain)');
      expect(shader).toContain('tiranaRoomLight');
    }
    expect(compiled[1].includes('roughnessFactor,.22')).toBe(optedIn);
    atlas.dispose();wall.dispose();glass.dispose();
  }
  expect(keys[0]).not.toEqual(keys[1]);
  expect(shaders[1][0]).toContain('reflect(-normalize(vViewPosition), normalize(vNormal)) * mat3(viewMatrix)');
});

test('opted-in close and projected panes share one live weather uniform, without touching occupied room emission', async () => {
  const {installFacadePhotomaterials}=await import('./facadePhotomaterials');
  const sky={value:new T.Vector2(.9,0)};
  const glass=new T.MeshStandardMaterial(),wall=new T.MeshStandardMaterial(),legacy=new T.MeshStandardMaterial();
  for(const m of [glass,wall]){
    m.userData.tiranaStreetGlass=true;
    m.userData.streetGlassWeather=sky;
  }
  const atlas=installFacadePhotomaterials(wall,undefined,false);
  installUpperGlass(glass,true);installUpperGlass(legacy,true);
  const shaders=[glass,wall,legacy].map(material=>{
    const shader={...T.ShaderLib.standard,uniforms:{} as Record<string, T.IUniform>};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    return shader;
  });
  expect(shaders[0].uniforms.tiranaGlassWeather).toBe(sky);
  expect(shaders[1].uniforms.tiranaGlassWeather).toBe(sky);
  expect(shaders[2].uniforms.tiranaGlassWeather).toBeUndefined();
  expect(shaders[0].fragmentShader).toContain('totalEmissiveRadiance*=paneMask;');
  expect(shaders[1].fragmentShader).toContain('totalEmissiveRadiance *= projectedLight;');
  const oldProgram=glass.customProgramCacheKey();
  sky.value.set(.08,1);
  expect(shaders[0].uniforms.tiranaGlassWeather.value.y).toBe(1);
  expect(shaders[1].uniforms.tiranaGlassWeather.value.y).toBe(1);
  expect(glass.customProgramCacheKey()).toBe(oldProgram);
  atlas.dispose();glass.dispose();wall.dispose();legacy.dispose();
});

test('only modeled generic residential panes become dielectric, preserving legacy and upper-only glass',()=>{
  for(const [optedIn,upperOnly,expected] of [[true,false,true],[false,false,false],[true,true,false]] as const){
    const material=new T.MeshStandardMaterial({metalness:.3});material.userData.tiranaStreetGlass=optedIn;
    installUpperGlass(material,upperOnly);
    const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
    material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.fragmentShader.includes('if(residentialStyle==4. || residentialStyle==6.) metalnessFactor=0.;')).toBe(expected);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=paneMask;');
    expect(material.metalness).toBe(.3);material.dispose();
  }
});
