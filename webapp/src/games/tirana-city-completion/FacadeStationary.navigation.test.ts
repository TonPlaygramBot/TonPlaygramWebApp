// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {it,expect,vi,afterEach} from 'vitest';
import {InstancedMesh,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';
import {facadeModules} from './facadeCore.mjs';
import {FittingMap} from './FittingMap';

afterEach(()=>vi.restoreAllMocks());

const career=(buildings:any[])=>new FacadeCompletionLayer(buildings,undefined,undefined,undefined,undefined,undefined,true);
const instances=(layer:FacadeCompletionLayer)=>layer.group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh);
const windows=(layer:FacadeCompletionLayer)=>instances(layer).find(m=>m.instanceMatrix.count===900)!;
const versions=(layer:FacadeCompletionLayer)=>instances(layer).map(m=>[m.count,m.instanceMatrix.version,m.instanceColor?.version]);

it('holds stationary Career batches without uploads but still polls finishes and tracks a moving eye',()=>{
  vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(()=>new Promise(()=>{}));
  const polls=vi.spyOn(FittingMap.prototype,'update');
  const b=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='316664968')!;
  const w=facadeModules(b,{allowEstimatedHeight:true}).find(w=>w.model==='window_bay')!;
  const viewer={x:w.x+3*Math.sin(w.yaw),z:w.z+3*Math.cos(w.yaw)};
  const camera=new Vector3(viewer.x,w.y,viewer.z);
  const layer=career([b]);
  try{
    layer.update(0,viewer,false,camera);
    const contact=layer.group.getObjectByName('Tirana:facade-contact') as InstancedMesh;
    expect(contact.visible).toBe(true);
    expect(windows(layer).count).toBeGreaterThan(0);
    const before=versions(layer);
    polls.mockClear();
    for(let i=1;i<=150;i++)layer.update(i,viewer,false,camera);
    expect(versions(layer)).toEqual(before);
    expect(polls).toHaveBeenCalledTimes(300);
    camera.y+=100;
    layer.update(151,viewer,false,camera);
    expect(contact.visible).toBe(false);
    camera.y=w.y;
    layer.update(152,viewer,false,camera);
    expect(contact.visible).toBe(true);
    layer.update(153,viewer,true,camera);
    expect(contact.visible).toBe(false);
    layer.update(154,viewer,false,camera);
    expect(contact.visible).toBe(true);
    viewer.x+=500;
    layer.update(155,viewer,false,camera);
    expect(windows(layer).count).toBe(0);
  }finally{layer.dispose();}
});

it('invalidates a parked layout on a same-count wall swap, Blender completion or stream-out',async()=>{
  const bytes=await readFile('public/assets/tirana-streets/completion/city-completion-kit.glb');
  const kit=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(kit);
  const buildings=[0,24].map(x=>({id:'static-'+x,h:6.4,tags:{building:'house'},
    p:[[x,0],[x+12,0],[x+12,8],[x,8]]}));
  const layer=career(buildings),viewer={x:18,z:12};
  const draw=(time:number,id:string)=>layer.update(time,viewer,false,undefined,k=>k===id);
  try{
    draw(0,'static-0');
    const baked=windows(layer);
    expect(baked.count).toBeGreaterThan(0);
    const first=baked.instanceMatrix.array[12];
    draw(1,'static-24');
    expect(baked.instanceMatrix.array[12]-first).toBeGreaterThan(10);
    await vi.waitFor(()=>expect(layer.group.userData.source).toBe('Blender glTF kit'));
    draw(1.05,'static-24');
    expect(windows(layer)).not.toBe(baked);
    expect(windows(layer).count).toBeGreaterThan(0);
    draw(2,'');
    expect(windows(layer).count).toBe(0);
  }finally{layer.dispose();}
});
