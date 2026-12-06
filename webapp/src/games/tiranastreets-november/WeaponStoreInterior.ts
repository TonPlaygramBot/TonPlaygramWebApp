import * as T from 'three';
import {fitShopShowcase,SHOP_SHOWCASE_DETAIL,SHOP_SHOWCASE_FALLBACK_PREFIX,SHOP_SHOWCASE_URL} from './shopShowcase';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPAWN } from './shared/engine.mjs';
import { WEAPON_STORE_CATALOG } from './weaponStoreCatalog.mjs';
import {UPLOADED_WEAPONS} from './shared/uploadedWeapons.mjs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {prepareWeaponScene,releaseBatchedSourceGeometry,disposeWeaponResources} from './weaponModelResources';

/** Open-front, walk-in original interior. Shared geometry/materials keep the
 * entire room inexpensive on mobile. Uploaded models load once near a shop,
 * and all fifteen interiors share their geometry, PBR maps and materials. */
export class WeaponStoreInterior {
  readonly group = new T.Group();
  private readonly geometries: T.BufferGeometry[] = [];
  private readonly materials: T.Material[] = [];
  private displayModels = new Map<string,T.Group>();
  private requested = false;
  private caseSource?:T.Group;
  private caseDetail?:T.Group;
  private readonly caseWood = new T.MeshStandardMaterial({color:0xb9a28a,roughness:.73});
  private readonly caseTextures = new Set<T.Texture>();
  private dead = false;
  constructor(private readonly cartoon=false) {
    if(cartoon){this.caseWood.color.setHex(0xdf9c78);this.caseWood.roughness=.87;}
    this.materials.push(this.caseWood);
    this.group.name = 'TonPlaygramWeaponStore';
    this.group.position.set(SPAWN.x + 12, 0, SPAWN.z + 2);
    const dark = this.material(0x172126);
    const lime = this.material(cartoon?0xffd66d:0xc8f25b, .45, .05), wall = this.material(cartoon?0xffdeb1:0xd6d0bf);
    const box = (w:number,h:number,d:number,x:number,y:number,z:number,m:T.Material) => {
      const geometry = new T.BoxGeometry(w,h,d); this.geometries.push(geometry);
      const mesh = new T.Mesh(geometry,m); mesh.position.set(x,y,z); mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh); return mesh;
    };
    // The street-facing side stays open: the player can physically cross the
    // threshold without a loading screen or expensive interior scene.
    box(13,.18,13,0,.09,-4, dark); box(13,4,.22,0,2,-10.4,wall);
    box(.22,4,13,-6.4,2,-4,wall); box(.22,4,13,6.4,2,-4,wall);
    this.addDisplayCounter();
    box(11,.12,2.1,0,2.35,-9.9,dark);
    WEAPON_STORE_CATALOG.filter(item=>item.category!=='equipment').slice(0, 12).forEach((item,index) => {
      const x = -4.7 + (index % 4) * 3.15, z = -9.25 + Math.floor(index/4)*2.35;
      box(2.35,.08,.75,x,1.7,z,dark);
      const weapon = box(item.category === 'sidearm' ? .75 : 1.65,.16,.18,x,2.05,z-.42,dark);
      weapon.rotation.z = index % 2 ? .08 : -.08;
      weapon.userData.weaponStoreItemId = item.id;
      const display=new T.Group();display.name=`display:${item.weaponId}`;
      display.position.copy(weapon.position);display.rotation.copy(weapon.rotation);
      weapon.position.set(0,0,0);weapon.rotation.set(0,0,0);display.add(weapon);this.group.add(display);
    });
    box(4.8,.16,.8,0,3.72,-10.15,lime);
    this.group.add(new T.HemisphereLight(0xfff1cf,0x26352f,1.1));
    const light = new T.PointLight(0xffd28a,14,16,2); light.position.set(0,3.2,-5); this.group.add(light);
  }
  /** Visual parts stay inside the shopLayout counter solid; no new collision.
   * One mesh per material and a single shared glazed surface batch per room. */
  private addDisplayCounter() {
    type Part = readonly [w:number,h:number,d:number,x:number,y:number,z:number];
    const batch = (name:string, parts:readonly Part[], material:T.Material, transparent=false) => {
      const inputs=parts.map(([w,h,d,x,y,z])=>new T.BoxGeometry(w,h,d).translate(x,y,z));
      const geometry=mergeGeometries(inputs);
      inputs.forEach(part=>part.dispose());
      if(!geometry)return;
      this.geometries.push(geometry);
      const mesh=new T.Mesh(geometry,material);
      mesh.name=SHOP_SHOWCASE_FALLBACK_PREFIX+name;mesh.castShadow=!transparent;mesh.receiveShadow=true;
      this.group.add(mesh);
    };
    const frame=this.material(this.cartoon?0x50668f:0x343b3c,this.cartoon?.78:.42,this.cartoon?0:.63);
    const felt=this.material(0x25312f,.97);
    const glaze=new T.MeshStandardMaterial({color:0xc0dde0,roughness:.18,
      metalness:.04,transparent:true,opacity:.24,depthWrite:false});
    this.materials.push(glaze);
    const frames:Part[]=[
      [7.97,.14,1.06,0,.25,-7.9],[7.97,.045,1.06,0,.655,-7.9],
      [7.97,.035,.045,0,1.054,-7.378],[7.97,.035,.045,0,1.054,-8.422],
    ];
    for(const x of [-3.96,-2,-.67,.67,2,3.96]){
      for(const z of [-7.378,-8.422])frames.push([.045,.42,.05,x,.85,z]);
      frames.push([.042,.035,1.07,x,1.054,-7.9]);
    }
    batch('brushed metal frame',frames,frame);
    batch('timber cabinet',[
      [7.92,.33,1.00,0,.48,-7.9],
      ...[-2.98,-.99,.99,2.98].map(x=>[1.90,.30,.028,x,.48,-7.393] as const)
    ],this.caseWood);
    batch('fabric inserts',
      [-1.34,0,1.34].map(x=>[1.25,.018,.88,x,.687,-7.9] as const),felt);
    // Single-sided shading on each pane avoids the costly double-sided
    // transparent pass; walls, floor and the open entrance are unchanged.
    batch('glass',[
      [7.88,.35,.008,0,.855,-7.367],[7.88,.35,.008,0,.855,-8.433],
      [.008,.35,1.00,-3.95,.855,-7.9],[.008,.35,1.00,3.95,.855,-7.9],
      [7.88,.008,1.00,0,1.037,-7.9],
    ],glaze,true);
  }
  private loadCaseMaterial() {
    // Existing, same-origin CC0 Poly Haven texture; no new asset payload.
    const texture=new T.TextureLoader().load(
      '/assets/tirana-streets/environment/weathered_brown_planks-diff.jpg',
      map=>{
        if(this.dead)return;
        map.colorSpace=T.SRGBColorSpace;
        this.caseWood.map=map;this.caseWood.needsUpdate=true;
      },
      undefined,()=>{} // Original material remains usable on blocked requests.
    );
    this.caseTextures.add(texture);
  }
  private material(color:number,roughness=.75,metalness=0) {
    const material = new T.MeshStandardMaterial({color,roughness,metalness});
    this.materials.push(material); return material;
  }
  setBatteryMode(enabled:boolean) { this.group.traverse(o => { if (o instanceof T.Light) o.visible = !enabled; }); }
  updateDisplays(room:T.Group=this.group) {
    if(this.dead)return;
    if(!this.requested){this.requested=true;if(!this.cartoon){this.loadCaseMaterial();void this.loadCaseModel();}void this.loadDisplays();}
    this.setShowcaseDetail(room,true);
    for(const [id,model] of this.displayModels){
      const display=room.getObjectByName(`display:${id}`);
      if(!display||display.userData.installed)continue;
      display.clear();display.add(model.clone(true));display.userData.installed=true;
    }
  }
  setShowcaseDetail(room:T.Group,near:boolean) {
    let model=room.getObjectByName(SHOP_SHOWCASE_DETAIL);
    if(near&&this.caseDetail&&!model){
      model=this.caseDetail.clone(true);
      room.add(model);
    }
    const active=near&&!!model;
    if(room.userData.shopShowcaseDetail===active)return;
    room.userData.shopShowcaseDetail=active;
    if(model)model.visible=active;
    for(const mesh of room.children)if(mesh.name.startsWith(SHOP_SHOWCASE_FALLBACK_PREFIX))mesh.visible=!active;
  }
  private async loadCaseModel() {
    try{
      const {scene}=await new GLTFLoader().loadAsync(SHOP_SHOWCASE_URL);
      if(this.dead){disposeWeaponResources([scene]);return;}
      const detailed=fitShopShowcase(scene);
      if(!detailed){disposeWeaponResources([scene]);return;}
      this.caseSource=scene;this.caseDetail=detailed;
    } catch {
      // The original fixture remains visible if a model asset cannot load.
    }
  }
  private async loadDisplays() {
    const loader=new GLTFLoader();
    for(const w of UPLOADED_WEAPONS){
      if(this.dead)return;
      try{
        const gltf=await loader.loadAsync(w.modelUrl);
        if(this.dead){disposeWeaponResources([gltf.scene]);return;}
        const prepared=prepareWeaponScene(gltf.scene),frame=new T.Group();frame.add(prepared);
        frame.rotation.y=Math.PI/2;frame.updateMatrixWorld(true);
        const box=new T.Box3().setFromObject(frame),size=box.getSize(new T.Vector3());
        const scale=(w.category==='sidearm'?.75:1.65)/Math.max(size.x,size.y,size.z);
        frame.scale.setScalar(scale);frame.position.copy(box.getCenter(new T.Vector3()).multiplyScalar(-scale));
        if(prepared!==gltf.scene)releaseBatchedSourceGeometry(gltf.scene);
        this.displayModels.set(w.id,frame);
      }catch(error){console.warn('Weapon store display unavailable',w.id,error);}
    }
  }
  dispose() { this.dead=true;this.group.removeFromParent();disposeWeaponResources([...this.displayModels.values()]);this.displayModels.clear();this.caseDetail?.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});if(this.caseSource)disposeWeaponResources([this.caseSource]);this.caseDetail=undefined;this.caseSource=undefined;this.caseTextures.forEach(t=>t.dispose());this.caseTextures.clear();this.geometries.forEach(g=>g.dispose()); this.materials.forEach(m=>m.dispose()); }
}
