import {expect, test} from 'vitest';
import * as T from 'three';
import {facadeFinish, installUpperGlass, paneCode, upperPaneGLSL} from './upperFacade';
import {upperWallReliefGLSL} from './upperWallRelief';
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
    expect(shader.fragmentShader).toContain('tiranaSight(vViewPosition, vNormal, mat3(viewMatrix), TIRANA_SKY_KEY)');
    expect(shader.fragmentShader).toContain('vec2 room = inset - slope');
    // The light array only exists after Three's light declarations. In
    // particular, injecting an early global reference breaks both games.
    const lights=shader.fragmentShader.indexOf('#include <lights_pars_begin>');
    expect(lights).toBeGreaterThan(0);
    expect(shader.fragmentShader.indexOf(',TIRANA_SIGHT);')).toBeGreaterThan(lights);
    expect(shader.fragmentShader).toContain('openGlass*exposed');
    expect(shader.fragmentShader).toContain('#ifdef FLAT_SHADED');
  }
  atlas.dispose();
  glass.dispose(); wall.dispose();
});

test('glass uses the existing key light with unlit and flat-shaded fallbacks',()=>{
  expect(upperPaneGLSL).toMatch(/#if NUM_DIR_LIGHTS > 0\s+#define TIRANA_SKY_KEY .*directionalLights\[0\]\.direction/);
  expect(upperPaneGLSL).toMatch(/#else\s+#define TIRANA_SKY_KEY vec3\(0\.\)/);
  expect(upperPaneGLSL).toMatch(/#ifdef FLAT_SHADED\s+#define TIRANA_SIGHT vec4\(0\.,0\.,1\.,0\.\)/);
  expect(upperPaneGLSL).toContain('dot(reflected,skyKey)');
  expect(upperPaneGLSL).toContain('dot(eye,up)');
  expect(upperPaneGLSL+upperWallReliefGLSL).not.toMatch(/\b(?:uniform|varying|attribute|sampler\w*|texture\w*)\b/);
});

test('the shared sill shadow fades before distant bays and only the street tier has a footing',()=>{
  const [contact,street,upper]=upperWallReliefGLSL.split(/vec3 (?:streetWallRelief|upperWallRelief)\(/);
  expect(contact).toContain('1.-smoothstep(.018,.06,pixel)');
  expect(street).toContain('footing=base*');
  expect(upper).not.toContain('footing');
  for(const tier of [street,upper])expect(tier).toContain('tiranaSillContact(-cell.y-pane.y,span,');
});
