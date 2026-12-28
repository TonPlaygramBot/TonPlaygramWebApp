import * as T from 'three';
import review from '../../../assets-source/tirana-urban/square-review.json';
import {internationalHotelExterior} from '../../src/games/tirana-city-source/InternationalHotelExterior';
import {CareerEntrance} from '../../src/games/tiranastreets-november/street-career/CareerEntrance';
import {CityAssetLoader} from '../../src/games/tiranastreets-november/CityAssetLoader';
import {mountS65Display} from '../../src/games/tiranastreets-november/street-career/S65Display';

declare global {
  interface Window {
    reviewDone:boolean;
    saveFrame(name:string,image:string,calls?:number,triangles?:number):Promise<void>;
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

reviewAssets().catch(error=>console.error(error)).finally(()=>window.reviewDone=true);
