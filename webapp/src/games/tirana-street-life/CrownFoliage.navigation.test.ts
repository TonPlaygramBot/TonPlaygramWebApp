// @vitest-environment node
import {afterEach,expect,test,vi} from 'vitest';
import * as T from 'three';
import {CrownFoliage,crownGeometry,crownSprays} from './CrownFoliage';
import {DistantBroadleafLayer,distanceTreeProfiles} from './DistantBroadleafLayer';

afterEach(()=>vi.unstubAllGlobals());

test('both crown profiles stay above the trunk and use a fixed leaf budget',()=>{
 for(const upright of [false,true]){
  const sprays=crownSprays(upright);
  expect(sprays).toEqual(crownSprays(upright));
  const geometry=crownGeometry(upright);
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox!;
  expect(bounds.min.y).toBeGreaterThan(upright?.34:.19);
  expect(bounds.max.y).toBeLessThanOrEqual(1);
  expect(bounds.max.x-bounds.min.x).toBeGreaterThan(.72);
  expect(bounds.max.z-bounds.min.z).toBeLessThanOrEqual(1);
  expect(geometry.index?.count).toBe(58*3*6);
  const {normal,position,color}=geometry.attributes;
  expect(color.count).toBe(position.count);
  for(let i=0;i<normal.count;i+=17){
   expect(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))).toBeCloseTo(1,5);
  }
  geometry.dispose();
 }
});

test('leaf batches retain the owner transform, reuse textures and clear active instances on the next selection',()=>{
 let canvases=0;
 const ctx={ellipse(){},beginPath(){},fill(){}};
 vi.stubGlobal('document',{createElement(){canvases++;return {getContext:()=>ctx};}});
 const a=new T.Group(),b=new T.Group();
 const owner=new CrownFoliage(a),other=new CrownFoliage(b);
 expect(owner.twig).toBe(other.twig);
 expect(owner.atlas).toBe(other.atlas);
 expect(canvases).toBe(2);
 const release=vi.fn();
 owner.atlas.addEventListener('dispose',release);owner.twig.addEventListener('dispose',release);
 const t={x:1,y:.15,z:9,height:7,crown:5.6,seed:13,shape:'garden'};
 owner.begin();owner.add({...t,shape:'column'});expect(a.children).toHaveLength(0);
 owner.add(t);owner.end();
 const mesh=a.children[0] as T.InstancedMesh;
 expect(mesh.count).toBe(1);
 expect(mesh.castShadow).toBe(false);
 expect(mesh.instanceMatrix.updateRanges).toEqual([{start:0,count:16}]);
 const m=new T.Matrix4();mesh.getMatrixAt(0,m);
 expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(new T.Vector3(t.x,t.y,t.z))).toBeLessThan(.00001);
 expect(new T.Vector3().setFromMatrixScale(m).distanceTo(new T.Vector3(t.crown,t.height,t.crown))).toBeLessThan(.00001);
 owner.begin();owner.end();expect(mesh.count).toBe(0);expect(mesh.visible).toBe(false);
 owner.dispose();owner.dispose();expect(a.children).toHaveLength(0);expect(release).not.toHaveBeenCalled();
 other.dispose();expect(release).toHaveBeenCalledTimes(2);
});

test('broadleaf and upright card shaders sample the crown atlas while cypress and legacy views remain independent',()=>{
 const texture=new T.Texture();
 const profiles=[...distanceTreeProfiles([{shape:'garden'},{shape:'upright'},{shape:'column'}],texture),new DistantBroadleafLayer()];
 for(const layer of profiles){
  const material=layer.mesh.material as T.MeshBasicMaterial;
  const program={...T.ShaderLib.basic,uniforms:{} as Record<string,T.IUniform>};
  material.onBeforeCompile(program as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
  const active=layer!==profiles.at(-1)&&layer.profileId!=='column';
  expect(program.uniforms.crownMap?.value).toBe(active?texture:undefined);
  expect(program.fragmentShader.includes('texture2D(crownMap')).toBe(active);
  expect(program.fragmentShader).toContain('texelsPerPixel');
  expect(program.vertexShader.includes('treeTile')).toBe(layer.profileId==='upright');
  if(layer.profileId==='upright'){
   // Top row projects +Z and +X. The corresponding negative views on
   // the lower row require flipping the horizontal crown coordinate.
   expect(program.vertexShader).toContain('mix(1.-uv.x,uv.x,treeTile.y*2.)');
   expect(program.vertexShader).toContain('vec2(treeTile.x,.5)');
   expect(program.vertexShader).not.toContain('instanceColor.r');
  }
  layer.dispose();
 }
 texture.dispose();
});
