import * as T from 'three';
import review from '../../../assets-source/tirana-urban/square-review.json';
import {internationalHotelExterior} from '../../src/games/tirana-city-source/InternationalHotelExterior';
import {CareerEntrance} from '../../src/games/tiranastreets-november/street-career/CareerEntrance';
import {CityAssetLoader} from '../../src/games/tiranastreets-november/CityAssetLoader';
import {mountS65Display} from '../../src/games/tiranastreets-november/street-career/S65Display';
import {HumanModelLoader} from '../../src/games/tiranastreets-november/HumanModelLoader';
import {loadPlayerModelBytes,playerModelBytes} from '../../src/games/tiranastreets-november/playerModelBytes.mjs';
import {loadCareerAppearanceWithin} from '../../src/games/tiranastreets-november/street-career/careerAppearanceGate.mjs';

declare global {
  interface Window {
    reviewDone:boolean;
    playerReport?:{bytes:number;meshes:number;clips:number};
    saveFrame(name:string,image:string,calls?:number,triangles?:number):Promise<void>;
  }
}

// Keep the production identity check and deadlines. Only the city is absent.
async function reviewPlayer(){
  const renderer=new T.WebGLRenderer(),loader=new HumanModelLoader();
  loader.configure(renderer);
  type Asset=Awaited<ReturnType<HumanModelLoader['parseAsync']>>;
  function release(model:Asset){
    model.scene.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh))return;
      if(mesh instanceof T.SkinnedMesh)mesh.skeleton.dispose();
      mesh.geometry.dispose();
      for(const material of [mesh.material].flat()){
        for(const slot of Object.values(material))if(slot instanceof T.Texture)slot.dispose();
        material.dispose();
      }
    });
  }
  try{
    const model:Asset=await loadCareerAppearanceWithin({
      read:(path:string,signal:AbortSignal)=>loadPlayerModelBytes(path,{signal}),
      parse:(bytes:ArrayBuffer,path:string)=>loader.parseAsync(bytes,new URL('.',new URL(path,location.href)).href),
      disposeLate:release
    });
    let meshes=0;
    model.scene.traverse(o=>{if(o instanceof T.SkinnedMesh&&o.skeleton.bones.length)meshes++});
    window.playerReport={meshes,clips:model.animations.length,bytes:playerModelBytes.byteLength};
    release(model);
  }finally{
    playerModelBytes.clear();
    loader.dispose();
    renderer.dispose();
  }
}

async function reviewAssets(){
  const loader=new CityAssetLoader();
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(72,.45,.05,300);
  scene.background=new T.Color(0xaccbde);
  const sun=new T.DirectionalLight(0xffefd7,2.45);
  sun.position.set(-.52,.72,.56);
  scene.add(sun,new T.HemisphereLight(0xdef3ff,0x989590,1.63));
  const archive=review.landmarks.find(p=>p.way==='236566876')!;
  const prep=await loader.loadAsync('/assets/tirana-streets/career-square/hotel-entrance.glb');
  const cameras=[['hotel',-5,-165,24,390,844],['lobby',-15.9,-225.5,3,360,800]] as const;
  for(const active of [false,true]){
    const hotel=new T.Group();
    hotel.userData.osmWay=archive.way;
    const weather={value:new T.Vector2(0,0)};
    internationalHotelExterior(archive.footprint,(_,m)=>hotel.add(m),active?weather:undefined);
    scene.add(hotel);
    const layer=active?new CareerEntrance(scene,async()=>prep.scene):null;
    for(const [name,x,z,ty,w,h] of cameras){
      cam.position.set(x,1.65,z);
      cam.lookAt(-18.285,ty,-236.75);
      cam.aspect=w/h;
      cam.updateProjectionMatrix();
      renderer.setSize(w,h);
      if(active&&name==='lobby'){
        if(prep.scene.visible&&prep.scene.parent)throw Error('Close model already visible');
        renderer.render(scene,cam);
        const {calls,triangles}=renderer.info.render;
        await window.saveFrame('lobby-wait',renderer.domElement.toDataURL('image/jpeg',.96),calls,triangles);
      }
      layer?.update(cam.position,true,0);
      await Promise.resolve();
      layer?.update(cam.position,true,0);
      if(active&&prep.scene.visible!==(name==='lobby'))throw Error('Unexpected near detail visibility');
      renderer.render(scene,cam);
      const {calls,triangles}=renderer.info.render;
      await window.saveFrame(name+'-'+(active?'new':'base'),renderer.domElement.toDataURL('image/jpeg',.96),calls,triangles);
    }
    layer?.dispose();
    scene.remove(hotel);
    hotel.traverse(o=>{
      if(o instanceof T.Mesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}
    });
  }

  // Inspect the instrument texture with fixed input. No audio or live destination lookup.
  const car=(await loader.loadAsync('/assets/tirana-streets/vehicle-collection/benz.glb')).scene;
  for(const i of [19,23])car.getObjectByName('Object_'+i)!.name='Cabin:Object_'+i;
  const unmount=mountS65Display(car,()=>({
    player:{x:0,z:0,heading:0,speed:10},route:[{x:0,z:0},{x:0,z:-50},{x:50,z:-50}],
    destination:{name:'Bulevardi',x:50,z:-50},night:0,
    radio:{station:'top-albania',enabled:false,status:'off',volume:.45},
    trip:{metres:200,seconds:20,average:36}
  }));
  if(!unmount)throw Error('The instrument panel did not mount');
  const screen=car.getObjectByName('Cabin:Object_19') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  screen.material.onBeforeRender(renderer,scene,cam,screen.geometry,screen,null!);
  await window.saveFrame('s65-texture',(screen.material.map!.image as HTMLCanvasElement).toDataURL('image/png'));
  unmount();
  loader.dispose();
  renderer.dispose();
}

const reviewJob=new URLSearchParams(location.search).has('player')?reviewPlayer:reviewAssets;
reviewJob().catch(error=>console.error(error.code||error.name,error.cause?.message||error.message))
  .finally(()=>window.reviewDone=true);
