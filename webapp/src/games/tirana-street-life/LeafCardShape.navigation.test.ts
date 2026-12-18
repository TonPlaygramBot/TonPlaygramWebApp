// @vitest-environment node
import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {canopyTint} from './CrownFoliage';
import {foldLeafCards,lightLeafCards,softenCanopySun} from './leafCardShape';
import {ImportedTreeLayer} from './ImportedTreeLayer';
import {DistantBroadleafLayer} from './DistantBroadleafLayer';

const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
const tree={x:14,y:.15,z:20,height:9,crown:6,seed:41,shape:'upright',zone:'myslym-shyri'};

test('street and profile palettes are stable for a tree across camera movement',()=>{
 const avenue=canopyTint(tree.shape,tree.zone,tree.seed);
 expect(avenue).toBe(canopyTint(tree.shape,tree.zone,tree.seed));
 expect(avenue.equals(canopyTint(tree.shape,'lana-verge',tree.seed))).toBe(false);
 expect(avenue.equals(canopyTint('column',tree.zone,tree.seed))).toBe(false);
 expect(avenue.equals(canopyTint(tree.shape,tree.zone,tree.seed+1))).toBe(false);
});

test('folded sprays retain UVs, indices, height limits and unit normals',()=>{
 const patch=new T.PlaneGeometry(.24,.12).translate(0,.8,.2);
 const uv=patch.attributes.uv.array.slice(),indices=patch.index!.array.slice();
 foldLeafCards(patch);
 expect(patch.attributes.uv.array).toEqual(uv);
 expect(patch.index!.array).toEqual(indices);
 const {position,normal}=patch.attributes;
 expect(position.getZ(0)).not.toEqual(position.getZ(1));
 for(let i=0;i<position.count;i++){
  expect(new T.Vector3().fromBufferAttribute(normal,i).length()).toBeCloseTo(1,5);
  expect(position.getY(i)).toBeGreaterThan(0);
  expect(position.getY(i)).toBeLessThanOrEqual(1);
 }
 patch.dispose();
});

test('source leaves and distant card carry the same tint and do not destroy borrowed maps',async()=>{
 const map=new T.Texture(),twig=new T.Texture(),grain=new T.Texture();
 const release=vi.fn(),releaseOriginal=vi.fn();
 map.addEventListener('dispose',releaseOriginal);
 for(const texture of [twig,grain])texture.addEventListener('dispose',release);
 const leaves=new T.MeshStandardMaterial({map,name:'Tree_Leaves'});
 const trunk=new T.MeshStandardMaterial({name:'Tree_Bark'});
 const source=new T.Group().add(
  new T.Mesh(new T.PlaneGeometry(1,1).translate(0,1.5,0),leaves),
  new T.Mesh(new T.CylinderGeometry(.1,.15,1),trunk)
 );
 const close=new ImportedTreeLayer(async()=>source,'/upright.glb',['upright'],{twig,grain});
 const far=new DistantBroadleafLayer(async()=>new T.Texture(),
  {id:'upright',file:'unused',shapes:['upright'],height:1,width:1,basePad:0,capacity:1,atlas:true},twig);
 close.request();far.request();await settle();
 const tint=canopyTint(tree.shape,tree.zone,tree.seed);
 close.begin();expect(close.add({...tree,tint})).toBe(true);close.end();
 far.begin();expect(far.add({...tree,tint},{x:12,z:-21})).toBe(true);far.end();
 expect(leaves.map).toBe(twig);
 const nearBatch=close.group.children[0] as T.InstancedMesh;
 const woodBatch=close.group.children[1] as T.InstancedMesh;
 expect(woodBatch.instanceColor).toBeNull();
 expect(nearBatch.instanceColor!.updateRanges).toEqual([{start:0,count:3}]);
 for(const batch of [nearBatch,far.mesh]){
  const color=new T.Color();batch.getColorAt(0,color);
  expect(color.r/color.g).toBeCloseTo(tint.r/tint.g,5);
  expect(color.b/color.g).toBeCloseTo(tint.b/tint.g,5);
 }
 close.dispose();far.dispose();close.dispose();
 expect(releaseOriginal).toHaveBeenCalledTimes(1);
 expect(release).not.toHaveBeenCalled();
 twig.dispose();grain.dispose();
});

const compile=(m:T.MeshStandardMaterial)=>{
 const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,{} as T.WebGLRenderer);
 return shader.fragmentShader;
};
test('leaf daylight response composes radial normals and adds no ambient emission or texture inputs',()=>{
 const m=new T.MeshStandardMaterial({side:T.DoubleSide});
 lightLeafCards(m);
 const base=m.customProgramCacheKey();
 softenCanopySun(m);
 const shader=compile(m);
 expect(m.customProgramCacheKey()).toBe(base+':tirana-masked-leaf-light-v1');
 expect(shader).toContain('normal *= faceDirection;');
 expect(shader).toContain('transmitted * directLight.color * leafLight');
 expect(shader).not.toContain('uniform sampler2D tirana');
 expect(m.emissive.getHex()).toBe(0);
 m.dispose();
});

test('shared imported foliage material is hooked once while trunk, alpha and mesh remain intact',async()=>{
 const m=new T.MeshStandardMaterial({name:'island_tree_02_leaves',alphaTest:.42});
 const bark=new T.MeshStandardMaterial({name:'island_tree_02'});
 const a=new T.PlaneGeometry(1,1).translate(0,2,0),b=a.clone();
 const source=new T.Group().add(new T.Mesh(a,m),new T.Mesh(b,m),new T.Mesh(new T.CylinderGeometry(.1,.15,1),bark));
 const layer=new ImportedTreeLayer(async()=>source,undefined,undefined,undefined,true);
 try {
  layer.request();await settle();expect(layer.ready).toBe(true);
  expect(m.customProgramCacheKey().split(':tirana-masked-leaf-light-v1').length).toBe(2);
  expect(compile(bark)).not.toContain('transmitted * directLight.color');
  expect(m.alphaTest).toBe(.42);
  expect((layer.group.children[0] as T.Mesh).geometry).toBe(a);
  expect((layer.group.children[1] as T.Mesh).geometry).toBe(b);
 }finally{layer.dispose();}
});
