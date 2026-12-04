import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Group,Mesh,Vector3,Matrix4,Box3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
globalThis.FileReader??=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend();});}
};
const [input,output,kind]=process.argv.slice(2);
if(!input||!output||!['bicycle','motorcycle'].includes(kind))throw Error('usage: build SOURCE OUTPUT bicycle|motorcycle');
const bytes=await readFile(input);
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
scene.updateMatrixWorld(true);
const srcName=(name)=>name.replaceAll('_',' ');
const front=scene.getObjectByName('Front_hub').getWorldPosition(new Vector3());
const rear=scene.getObjectByName('Rear_hub').getWorldPosition(new Vector3());
const box=new Box3().setFromObject(scene);
const scale=kind==='motorcycle'?1.98/(box.max.z-box.min.z):1;
const origin=new Vector3(0,box.min.y,(box.min.z+box.max.z)/2);
const model=new Group();model.name='Tirana_Mobility_CC0';
const wheels=new Map([['Front',new Group()],['Rear',new Group()]]);
for(const [end,pivot] of wheels){
  const hub=end==='Front'?front:rear;
  const tire=new Box3().setFromObject(scene.getObjectByName(end+'_tire'));
  pivot.position.copy(hub).sub(origin).multiplyScalar(scale);
  pivot.name=end+'WheelPivot';
  pivot.userData.rollingWheel={axis:[1,0,0],radius:(tire.max.y-tire.min.y)*scale/2,front:false};
  model.add(pivot);
}
model.userData.source='Innerscene Corp, CC0 1.0 Universal';
const batches=new Map();
scene.traverse(o=>{
  if(!o.isMesh)return;
  const name=srcName(o.name);
  const end=/^(Front|Rear) (?:hub|rim|tire|spoke|brake disc)(?:[.0-9]*)$/.exec(name)?.[1]||(/^Cassette sprocket/.test(name)?'Rear':null);
  const parent=wheels.get(end)||model;
  const center=end==='Front'?front:end==='Rear'?rear:origin;
  const local=new Matrix4().makeScale(scale,scale,scale).multiply(new Matrix4().makeTranslation(-center.x,-center.y,-center.z)).multiply(o.matrixWorld);
  const g=o.geometry.clone().applyMatrix4(local);
  if(Object.entries(o.material).some(([key,value])=>/map$/i.test(key)&&value?.isTexture))throw Error('Expected a material-only asset');
  for(const attribute of Object.keys(g.attributes))if(!['position','normal'].includes(attribute))g.deleteAttribute(attribute);
  const key=parent.name+':'+o.material.name;
  if(!batches.has(key))batches.set(key,{parent,material:o.material,geometries:[]});
  batches.get(key).geometries.push(g);
});
for(const [name,{parent,material,geometries}] of batches){
  const geometry=mergeGeometries(geometries);
  if(!geometry)throw Error('merge failed '+name);
  const mesh=new Mesh(geometry,material);
  mesh.name=name.replace(':','_');parent.add(mesh);
}
const result=await new GLTFExporter().parseAsync(model,{binary:true});
await writeFile(resolve(output),new Uint8Array(result));
