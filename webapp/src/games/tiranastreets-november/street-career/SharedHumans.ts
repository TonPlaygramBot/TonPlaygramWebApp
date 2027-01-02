import {PedestrianUmbrellas,type StreetPrecipitation} from './PedestrianUmbrellas';
import {finishCitizenSurfaces} from '../../shared/tableHumanSurfaces.mjs';
import {correctCasualWomanDepth} from '../../shared/casualWomanMaterialDepth.mjs';
import {fitRoyaleWardrobe} from '../battle-royale/royaleWardrobe.mjs';
import {HumanModelLoader} from '../HumanModelLoader';
import {watchPackTransferStart,forgetPackTransferStart} from '../../../pwa/packTransferStart.mjs';
import {topAt,type PavingSource} from '../../tirana-neighbourhood/raisedPaving';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import * as T from 'three';
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {LivingVisuals} from '../livingVisuals';
import type {NPC, Point} from '../shared/engine.mjs';
import {ROYALE_CROUCH_DEPTH,stepRoyaleGroundMotion,stepRoyaleWeightTransfer} from '../battle-royale/royaleGroundMotion.mjs';
import {ROYALE_CATALOGUE,ROYALE_HUMANS,royaleAppearance} from '../battle-royale/royaleHumanRoster.mjs';
import {nearbyHumans, actorRole, stableActorHash, type HumanAsset} from './humanRoster.mjs';

import {chooseSharedHuman, type SharedAsset} from './sharedCastCore.mjs';
import {SHARED_GAME_CAST} from './SharedGameCast';
import {royaleOpponentPose,type HeldDisplayPose} from './royaleHeldMotion.mjs';
import {HumanoidAnimation} from './humanoidAnimation.mjs';
import {humanoidBones} from './humanoidRig.mjs';
import {VERIFIED_AUTO_IDENTITY,type AutoNeutralState} from './autoNeutralHostPolicy.mjs';
import {NeutralDetailReservation,selectVisitingCivilian,rememberMountedCivilian,neutralDetailProfileForUrl,neutralCivilianPose,verifyNeutralDetailBytes,verifyNeutralDetailRig} from './neutralDetailRoster.mjs';
import {PedestrianGlance} from './pedestrianGlance';
import {NeutralDetailPose,neutralDetailTravel,shareNeutralSkeletonPalettes} from './neutralDetailPose.mjs';
import {prepareHumanMaterials} from './humanMaterials.mjs';
import {createOrdinaryCitizenTextureSources} from './ordinaryCitizenTextureSources.mjs';
import {reserveNamedNeutralBody,isNorestCitizenBody,withoutNorestCitizenBody} from './neutralNamedBodyReservation.mjs';
import {createNeutralPairTextureSources} from './neutralPairTextureSources.mjs';
import {neutralDetailPairPartner,browserNeutralDetailPairAllowed} from './neutralDetailPairPolicy.mjs';

type Actor={quietSeconds?:number;glance?:PedestrianGlance;neutralDetail?:NeutralDetailPose;releaseKit?:()=>void;root:T.Group;model:T.Object3D;asset:string;role:string;animation:HumanoidAnimation;gaitSpeed:number;royaleCrouch:number;royaleStanceOffset:number;weightTransfer:{pitch:number;roll:number};poseTime:number;holderKey?:string;heldAim?:number;heldId?:string;placed:boolean;shadow:boolean;deathAt?:number;label:T.Sprite};
function disposeResources(root:T.Object3D) {
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>(),skeletons=new Set<T.Skeleton>();
  root.traverse(o=>{if(o instanceof T.SkinnedMesh)skeletons.add(o.skeleton);if(o instanceof T.Mesh||o instanceof T.Sprite){if(o instanceof T.Mesh)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const t of Object.values(m))if(t instanceof T.Texture)textures.add(t);}}});
  skeletons.forEach(s=>s.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
}
// Sample against simulation time so a delayed model never replays the exit.
// The existing foot phase follows the visible displacement from the door.
export function doorStepWeight(start:number, time:number) {
  const t=Math.max(0,Math.min(1,(time-start)/.28));
  return 1-t*t*(3-2*t);
}

/** Reuses the actual Chess catalog plus the already bundled game humans.
 * Skeletons are private; original PBR geometry/textures are shared per source. */
export class SharedHumans {
  readonly group=new T.Group(); readonly errors:string[]=[];
  private readonly umbrellas=new PedestrianUmbrellas(this.group);
  private sources=new Map<string,GLTF>(); private requested=new Set<string>();
  private ordinaryTextureSources=createOrdinaryCitizenTextureSources();
  private ordinaryTextureTokens=new WeakMap<GLTF,object>();
  private detailTextureSources=createNeutralPairTextureSources();
  private detailTextureTokens=new WeakMap<GLTF,object>();
  get neutralPairTextureMatches(){return this.detailTextureSources.matches;}
  private neutralDetailReservation=new NeutralDetailReservation(); private neutralSoloScope:boolean|undefined;
  private secondNeutralDetailReservation:NeutralDetailReservation|undefined;
  private neutralPairBudget=true;
  private secondNeutralDetailClosed=false;
  private neutralDetailOwner=new Map<string,NeutralDetailReservation>();
  private readonly neutralReservations=[this.neutralDetailReservation];
  private autoPrimary=false;
  private autoPrimaryRetiring=false;
  private autoPrimaryPreference:string|null=null;
  private neutralSourceEpoch=new Map<string,number>();
  private neutralQueueEpoch=new WeakMap<SharedAsset,number>();
  private neutralInFlight=new Set<string>();
  private neutralSourceAbort=new Map<string,AbortController>();
  private invalidateNeutralSource(url:string){
    this.neutralSourceEpoch.set(url,(this.neutralSourceEpoch.get(url)??0)+1);
    this.queue=this.queue.filter(asset=>asset.url!==url);
    this.requested.delete(url);this.neutralSourceAbort.get(url)?.abort();
  }
  private syncAutoPrimary(state:AutoNeutralState,manualHigh:boolean){
    if(this.secondNeutralDetailReservation)return;
    const r=this.neutralDetailReservation;
    if(state==='off'&&manualHigh&&this.autoPrimary&&!this.autoPrimaryRetiring){this.autoPrimary=false;return;}
    if(this.autoPrimaryRetiring)return;
    if(state==='admitted'&&!this.autoPrimary&&!r.selectedProfile()&&!r.isClosed()){
      this.autoPrimaryPreference=r.preferredIdentity();
      if(r.setPreferred(r.automaticIdentity(VERIFIED_AUTO_IDENTITY)))this.autoPrimary=true;
    }
    const hasManualOwner=!this.autoPrimary&&!!r.selectedProfile();
    if((this.autoPrimary&&(state==='retired'||state==='off'))||(hasManualOwner&&state!=='off'&&state!=='suspended')){
      this.autoPrimaryRetiring=true;if(!this.autoPrimary)this.autoPrimaryPreference=r.preferredIdentity();
      const url=r.selectedProfile()?.asset.url;if(url)this.invalidateNeutralSource(url);
    }
  }
  private finishAutoPrimaryRetirement(){
    if(!this.autoPrimaryRetiring)return;
    const r=this.neutralDetailReservation;
    if([...this.neutralDetailOwner].some(([id,owner])=>owner===r&&!!this.actors.get(id)?.neutralDetail))return;
    r.endScope();for(const [id,owner] of this.neutralDetailOwner)if(owner===r)this.neutralDetailOwner.delete(id);
    const url=r.selectedProfile()?.asset.url;
    if(url){const source=this.sources.get(url);if(source){this.sourceMaterials.get(url)?.();this.sourceMaterials.delete(url);disposeResources(source.scene);this.sources.delete(url);}this.failed.delete(url);}
    this.neutralDetailReservation=new NeutralDetailReservation();
    this.neutralDetailReservation.setPreferred(this.autoPrimaryPreference);
    this.neutralReservations[0]=this.neutralDetailReservation;
    this.autoPrimary=false;this.autoPrimaryRetiring=false;
  }
  /** The user explicitly opted into both lowest-memory profiles for this visit.
   * No asset or actor is requested here and the default remains a single slot. */
  setNeutralDetailPair(first:string,second:string){
    if(this.dead||this.autoPrimary||this.autoPrimaryRetiring||this.neutralSoloScope===false||this.secondNeutralDetailReservation||!browserNeutralDetailPairAllowed()||neutralDetailPairPartner(first)!==second||!this.neutralDetailReservation.setPreferred(first))return false;
    const reservation=new NeutralDetailReservation();if(!reservation.setPreferred(second))return false;
    this.secondNeutralDetailReservation=reservation;this.neutralReservations.push(reservation);return true;
  }
  get neutralDetailPairStatus(){
    if(!this.secondNeutralDetailReservation)return null;
    return this.neutralReservations.map(r=>{
      const p=r.selectedProfile(),url=p?.asset.url;
      const mounted=[...this.neutralDetailOwner].some(([id,owner])=>owner===r&&!!this.actors.get(id)?.neutralDetail);
      const stage=mounted?'mounted':r.isClosed()?'closed':!url?'unpinned':this.failed.has(url)?'failed':this.sources.has(url)?'waiting':'loading';
      return {profile:p?.identity??r.preferredIdentity(),stage,loaded:!!url&&this.sources.has(url),mounted};
    });
  }
  private closeSecondNeutralDetail(){
    const second=this.secondNeutralDetailReservation;
    if(!second||this.secondNeutralDetailClosed)return;
    // Do not replace a retained/visible person. This is called only after
    // natural removal (or before that slot ever mounted).
    if([...this.neutralDetailOwner].some(([id,owner])=>owner===second&&!!this.actors.get(id)?.neutralDetail))return;
    second.endScope();this.secondNeutralDetailClosed=true;
    const url=second.selectedProfile()?.asset.url;
    if(url){
      this.queue=this.queue.filter(asset=>asset.url!==url);
      const g=this.sources.get(url);
      if(g){this.sourceMaterials.get(url)?.();this.sourceMaterials.delete(url);disposeResources(g.scene);this.sources.delete(url);}
    }
    this.detailTextureSources.clear();
  }
  private sourceMaterials=new Map<string,()=>void>();
  private failed=new Set<string>();
  private readonly citizenRetryAt=new Map<string,number>();
  private actors=new Map<string,Actor>(); private queue:SharedAsset[]=[];private loading=0;
  private aborts=new Set<AbortController>();
  private dead=false;private started=false;private held=new LivingVisuals();
  private signs=new Map<string,T.SpriteMaterial>();
  private loader=new HumanModelLoader();
  private maxAnisotropy=4;
  configure(renderer:T.WebGLRenderer){this.loader.configure(renderer);this.maxAnisotropy=renderer.capabilities.getMaxAnisotropy();}
  private citizenSlots?:readonly (SharedAsset|undefined)[];
  private frustum=new T.Frustum();
  private projection=new T.Matrix4();
  private bounds=new T.Sphere(new T.Vector3(),2.4);
  private calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  constructor(private cast:readonly SharedAsset[]=SHARED_GAME_CAST){
    this.group.name='Tirana:shared-games-human-NPCs';
    // The selected player and starting weapon own the entry bandwidth. NPCs
    // request their original models on the first playable frame below.
  }
  private primeLocalHumans(){
    const priority=['tirana-citizen-0','tirana-citizen-1','rpm-current','chess-human','athlete-male','athlete-female','mixamo-soldier'];
    for(const id of priority){const asset=this.cast.find(a=>a.id===id&&a.url.startsWith('/'));if(asset)this.request(asset);}
  }
  retryFailed(){
    if(this.dead)return;
    // Only failed requests may lose their deduplication entry. Queued and
    // in-flight models remain owned by the existing request.
    for(const url of this.failed){
      if(this.citizenRetryAt.get(url)===Infinity)continue; // A retry already owns this URL.
      this.requested.delete(url);
      this.citizenRetryAt.delete(url);
      this.failed.delete(url);
    }
    this.primeLocalHumans();
  }
  has(id:string){return this.actors.has(id);}
  get loadedCount(){return this.actors.size;}
  setNeutralDetailPreference(identity:string|null){return !this.dead&&!this.secondNeutralDetailReservation&&this.neutralSoloScope!==false&&this.neutralDetailReservation.setPreferred(identity);}
  get neutralAutoIdentity(){return this.autoPrimary ? this.autoPrimaryPreference : this.neutralDetailReservation.selectedProfile()?.identity??this.neutralDetailReservation.preferredIdentity();}
  get neutralAutoHasPair(){return !!this.secondNeutralDetailReservation;}
  // Borrow ordinary city assets via the same decode queue. Callers clone
  // the skeleton only and never dispose the shared buffers or maps.
  venueCitizen(index:number) {
    const asset=this.cast.find(a=>a.id==='tirana-citizen-'+index);
    if(!asset || this.dead || !asset.url.startsWith('/'))return;
    this.requestInRange(asset);
    return this.sources.get(asset.url)?.scene;
  }
  private requestInRange(asset:SharedAsset){
    // Prefetch cannot spend the retry. Wait for a free lane and renewed
    // demand instead of scheduling stale work on a timer.
    if(this.neutralSoloScope && this.citizenRetryAt.size && this.loading<2){
      const due=this.citizenRetryAt.get(asset.url);
      if(due!==undefined && due<=performance.now()){
        this.citizenRetryAt.set(asset.url,Infinity);
        this.requested.delete(asset.url);
      }
    }
    this.request(asset);
  }
  get neutralDetailStatus(){
    const reservation=this.neutralDetailReservation;
    const profile=reservation.selectedProfile();
    const url=profile?.asset.url;
    const locked=this.dead||this.neutralSoloScope===false||reservation.isClosed()||!!profile;
    const mounted=this.secondNeutralDetailReservation?[...this.neutralDetailOwner].some(([id,owner])=>owner===reservation&&!!this.actors.get(id)?.neutralDetail):Array.from(this.actors.values()).some(a=>!!a.neutralDetail);
    const stage=this.dead||this.neutralSoloScope===false?'unavailable':mounted?'mounted':reservation.isClosed()?'closed':!url?'unpinned':this.failed.has(url)?'failed':this.sources.has(url)?'waiting':'loading';
    return {identity:profile?.identity??reservation.preferredIdentity(),locked,stage};
  }
  private request(asset:SharedAsset){
    if(this.requested.has(asset.url)||this.dead||this.neutralInFlight.has(asset.url))return;
    if(neutralDetailProfileForUrl(asset.url)){
      asset={...asset};const generation=(this.neutralSourceEpoch.get(asset.url)??0)+1;
      this.neutralSourceEpoch.set(asset.url,generation);this.neutralQueueEpoch.set(asset,generation);
    }
    this.requested.add(asset.url);this.queue.push(asset);this.pump();
  }
  private pump(){
    while(!this.dead&&this.loading<2&&this.queue.length){
      const asset=this.queue.shift()!;
      const generation=this.neutralQueueEpoch.get(asset);
      const current=()=>generation===undefined||this.neutralSourceEpoch.get(asset.url)===generation;
      if(!current())continue;
      if(generation!==undefined)this.neutralInFlight.add(asset.url);
      this.loading++;
      this.loadCatalogAsset(asset).then(g=>{
        const detailProfile=neutralDetailProfileForUrl(asset.url);
        if(this.dead||!current()||detailProfile&&(this.neutralSoloScope===false||!this.neutralReservations.some(r=>r.selectedProfile()===detailProfile&&!r.isClosed()))){disposeResources(g.scene);return;}
        const box=new T.Box3().setFromObject(g.scene),height=box.max.y-box.min.y;
        let skinned=false;g.scene.traverse(o=>{if(o instanceof T.SkinnedMesh)skinned=true;});
        if(!skinned||!Number.isFinite(height)||height<.01){disposeResources(g.scene);throw Error('Not a usable rigged full-body human');}
        if(detailProfile&&!verifyNeutralDetailRig(g.scene,detailProfile)){disposeResources(g.scene);throw Error('Pinned neutral civilian rig mismatch');}
        if(this.neutralSoloScope===true)this.ordinaryTextureSources.share(g,this.ordinaryTextureTokens.get(g)??null);
        if(detailProfile&&this.secondNeutralDetailReservation)this.detailTextureSources.share(g,this.detailTextureTokens.get(g)??null);
        this.sourceMaterials.set(asset.url,prepareHumanMaterials(g.scene,{maxAnisotropy:this.maxAnisotropy}));
        // Work on prepared material copies, before cloning the verified
        // citizen. Keep uniform, player and fallback atlases unchanged.
        if(detailProfile){
          if(detailProfile.asset.id==='neutral-detail-female-v1')correctCasualWomanDepth(g.scene);
          finishCitizenSurfaces(g.scene);
        }
        this.failed.delete(asset.url);this.sources.set(asset.url,g);
      }).catch(e=>{if(!this.dead&&current()){this.failed.add(asset.url);this.errors.push(`${asset.label}: ${String(e)}. Compatible loaded human or existing actor is retained.`);}}).finally(()=>{if(generation!==undefined)this.neutralInFlight.delete(asset.url);this.loading--;this.pump();});
    }
  }
  private async loadCatalogAsset(asset:SharedAsset):Promise<GLTF>{
    const urls=asset.urls||[asset.url];let last:unknown;
    for(const url of urls){
      if(this.dead)throw Error('Disposed');
      const abort=new AbortController();this.aborts.add(abort);if(neutralDetailProfileForUrl(asset.url))this.neutralSourceAbort.set(asset.url,abort);
      const localCitizen=this.neutralSoloScope===true && urls.length===1 && /^\/assets\/tirana-streets\/population\/citizen-[0-7]\.glb$/.test(url);
      // Keep a single watchdog per transfer. For ordinary Career citizens,
      // progress extends the idle window but can never pin a lane forever.
      const started=performance.now(),deadline=started+45000;
      let progress:number|undefined=started,timedOut=false;
      const expire=()=>{
        const remaining=Math.min(deadline,progress===undefined?deadline:progress+10000)-performance.now();
        if(localCitizen && remaining>0){timer=setTimeout(expire,remaining);return;}
        timedOut=true;
        abort.abort();
      };
      let timer=setTimeout(expire,10000);
      // An installed offline-pack cache can defer the actual response/native
      // dispatch. Give lookup only the existing absolute budget, not the
      // in-flight idle budget. No interceptor means the original 10s timer.
      if(localCitizen && watchPackTransferStart(abort.signal,()=>{
        progress=performance.now();
        clearTimeout(timer);
        if(progress>=deadline){timedOut=true;abort.abort();return;}
        timer=setTimeout(expire,Math.min(deadline-progress,10000));
      })){
        progress=undefined;
        clearTimeout(timer);
        timer=setTimeout(expire,45000);
      }
      try{
        const absolute=new URL(url,window.location.href);
        const response=await fetch(absolute,{signal:abort.signal,credentials:'omit'});
        if(!response.ok)throw Error(`HTTP ${response.status}`);
        if(localCitizen)progress=performance.now();
        if(Number(response.headers.get('content-length')||0)>16*1024*1024)throw Error('Avatar exceeds 16 MB budget');
        const limit=16*1024*1024,reader=response.body?.getReader();
        let bytes:ArrayBuffer;
        if(reader){
          const chunks:Uint8Array[]= [];let size=0;
          try{
            for(;;){
              const part=await reader.read();
              if(part.done)break;
              if(localCitizen&&part.value.byteLength)progress=performance.now();
              size+=part.value.byteLength;
              if(size>limit){await reader.cancel();throw Error('Avatar exceeds 16 MB budget');}
              chunks.push(part.value);
            }
          }finally{reader.releaseLock();}
          const combined=new Uint8Array(size);let offset=0;for(const chunk of chunks){combined.set(chunk,offset);offset+=chunk.byteLength;}bytes=combined.buffer;
        }else bytes=await response.arrayBuffer();
        clearTimeout(timer);
        if(bytes.byteLength>16*1024*1024||bytes.byteLength<12||new DataView(bytes).getUint32(0,true)!==0x46546c67)throw Error('Invalid/budget-exceeding GLB');
        const detailProfile=neutralDetailProfileForUrl(asset.url);
        if(detailProfile&&!await verifyNeutralDetailBytes(bytes,detailProfile))throw Error('Pinned neutral civilian bytes mismatch');
        const token=this.neutralSoloScope===true?await this.ordinaryTextureSources.verify(asset.id,url,bytes):null;
        const detailToken=detailProfile&&this.secondNeutralDetailReservation?await this.detailTextureSources.token(detailProfile,bytes):null;
        const g=await this.loader.parseAsync(bytes,new URL('.',absolute).href);
        if(token)this.ordinaryTextureTokens.set(g,token);
        if(detailToken)this.detailTextureTokens.set(g,detailToken);
        return g;
      }catch(e){
        if(localCitizen && timedOut && !this.dead && !this.failed.has(asset.url)){
          this.citizenRetryAt.set(asset.url,performance.now()+2000);
        }
        last=e;
      }finally{
        clearTimeout(timer);
        forgetPackTransferStart(abort.signal);
        this.aborts.delete(abort);
        if(this.citizenRetryAt.get(asset.url)===Infinity)this.citizenRetryAt.delete(asset.url);
        if(this.neutralSourceAbort.get(asset.url)===abort)this.neutralSourceAbort.delete(asset.url);
      }
    }
    throw last||Error('No catalog source');
  }
  private sign(text:string){
    let material=this.signs.get(text);if(material)return material;
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Character label canvas unavailable');
    ctx.fillStyle='#142830';ctx.fillRect(0,0,256,64);ctx.fillStyle='#f3e8c7';
    ctx.font='bold 28px sans-serif';ctx.textAlign='center';ctx.fillText(text,128,43);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    material=new T.SpriteMaterial({map:texture,depthTest:true,transparent:true});this.signs.set(text,material);return material;
  }
  private create(n:NPC,asset:HumanAsset,g:GLTF){
    const model=clone(g.scene),root=new T.Group(),role=actorRole(n.kind);
    const facing=new T.Group();facing.add(model);facing.updateMatrixWorld(true);
    const bones=humanoidBones(model),left=bones.get('leftarm'),right=bones.get('rightarm');
    // Mixamo's bundled soldier faces the opposite way from the RPM citizens.
    // Align anatomical left/right once; preserve the source rig and its clips.
    if(left&&right&&left.getWorldPosition(new T.Vector3()).x<right.getWorldPosition(new T.Vector3()).x)facing.rotation.y=Math.PI;
    const box=new T.Box3().setFromObject(facing),center=box.getCenter(new T.Vector3()),scale=1.76/(box.max.y-box.min.y);
    // Keep the imported scene transform intact; animation may target it.
    const normalizer=new T.Group();normalizer.add(facing);normalizer.scale.setScalar(scale);
    normalizer.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
    root.name=`shared-npc:${n.id}`;root.userData={sourceId:asset.sourceId,modelURL:asset.url,role,rigPoseOwner:'shared-human'};root.add(normalizer);
    if(asset.id.startsWith('tirana-citizen-')){const h=stableActorHash(n.id);root.scale.setScalar(.94+(h%7)*.019);}
    model.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});
    const label=new T.Sprite(this.sign(n.role==='visitor'?'LIVE':role==='police'?'POLICE':role==='soldier'?'MILITARY':role==='dealer'?'ARBEN':asset.label.toUpperCase()));
    label.position.y=2.05;label.scale.set(.95,.238,1);root.add(label);
    // Role markings are separate authored accessories; never recolour skin/PBR maps.
    if(role==='police'||asset.id.endsWith('gold')||asset.id.endsWith('violet')){
      const color=role==='police'?0x142b4b:asset.id.endsWith('gold')?0xf6bc54:0xb195ff;
      const band=new T.Mesh(new T.BoxGeometry(.12,.11,.04),new T.MeshStandardMaterial({color,roughness:.8}));
      band.name='role-armband';band.position.set(.28,1.24,.03);root.add(band);
    }
    const detailProfile=neutralDetailProfileForUrl(asset.url);
    const neutralDetail=detailProfile?new NeutralDetailPose(root,normalizer,model,bones,detailProfile):undefined;
    // SkeletonUtils clones a separate palette for each piece of an outfit.
    // Share only identical bindings within this clone, before its first draw.
    if(neutralDetail || (this.neutralSoloScope && /^tirana-citizen-[0-7]$/.test(asset.id))){
      shareNeutralSkeletonPalettes(model,g.scene);
    }
    const actor:Actor={neutralDetail,root,model,asset:asset.id,role,animation:new HumanoidAnimation(root,model,g.animations,detailProfile?.visualSeed??stableActorHash(n.id)),gaitSpeed:0,royaleCrouch:0,royaleStanceOffset:.06,weightTransfer:{pitch:0,roll:0},poseTime:0,placed:false,shadow:true,label};
    const head=bones.get('head');
    if(head&&n.kind==='civilian')actor.glance=new PedestrianGlance(head,stableActorHash(n.id));
    if(n.kind==='royale-opponent'){
      const seed=stableActorHash(n.id);
      actor.releaseKit=fitRoyaleWardrobe(root,model,asset.id,seed,n.role==='duo-ally');
      actor.animation.royaleTravel(0,0,0,0,true);
    }
    this.actors.set(n.id,actor);this.group.add(root);return actor;
  }
  // Reuse the renderer’s streamed triangle index. Poses are evaluated
  // synchronously, so one sampler covers the near civilian budget.
  private paving?:PavingSource;
  private pavingFloor=0;
  private pavingWeight=0;
  private readonly measurePaving=(x:number,z:number)=>{
    const geometry=this.paving?.raisedPavingAt(x,z);
    if(!geometry)return 0;
    const height=topAt(geometry,x,z)-this.pavingFloor;
    return height>0&&height<=.24?height*this.pavingWeight:0;
  };
  private poseHeld(a:Actor,n:NPC,time:number,held?:HeldDisplayPose){
    // Without a prop LivingVisuals would still create an empty group and
    // search both arm chains on every step. Spray can be animation-only.
    if(this.neutralSoloScope && n.kind==='civilian' && !n.weapon && n.anim!=='spray'){
      if(a.holderKey){
        this.held.forget(a.holderKey);
        a.holderKey=undefined;
      }
      return;
    }
    a.holderKey??=`shared-${n.id}`;
    this.held.pose(a.holderKey,a.root,n,time,held);
  }
  private pose(a:Actor,n:NPC,time:number,dt:number,held?:HeldDisplayPose,pavingWeight=0,detailStep=dt){
    a.neutralDetail?.begin(dt);
    this.pavingWeight=pavingWeight;
    if(pavingWeight)this.pavingFloor=a.root.position.y-.009;
    a.animation.update(n,time,dt,a.gaitSpeed,n.kind==='royale-opponent'?a.royaleCrouch:undefined,held,
      pavingWeight?this.measurePaving:undefined);
    // Stride consumes all accumulated travel. On return to view, the
    // detailed shoe/contact pass needs the current display step.
    a.neutralDetail?.apply(n,a.gaitSpeed,detailStep,a.animation);
  }
  update(npcs:readonly NPC[],viewer:Point,time:number,dt:number,battery=false,camera?:T.Camera,neutralManualHigh=false,neutralSoloScope=true,neutralPairQuality=true,neutralAuto:AutoNeutralState='off',paving?:PavingSource,reserved?:ReadonlySet<string>,weather?:StreetPrecipitation){
    if(this.dead)return;
    this.paving=neutralSoloScope?paving:undefined;
    this.umbrellas.begin(neutralSoloScope?weather:undefined,battery);
    // Pausing at High is not a quality downgrade. The explicit renderer
    // budget is independent of the active-frame admission gate.
    this.syncAutoPrimary(neutralAuto,neutralPairQuality&&!battery);
    const autoAllowed=neutralAuto==='admitted'&&this.autoPrimary&&!this.autoPrimaryRetiring&&!this.secondNeutralDetailReservation;
    const detailAllowed=neutralManualHigh||autoAllowed;
    this.neutralPairBudget=neutralPairQuality&&!battery&&(!this.secondNeutralDetailReservation||browserNeutralDetailPairAllowed());
    if(!this.neutralPairBudget)this.closeSecondNeutralDetail();
    if(neutralSoloScope===false&&this.neutralSoloScope!==false){
      // A deliberate game-mode/session boundary is not a quality downgrade.
      // Keep all non-solo modes on their original visuals and reject late loads.
      this.ordinaryTextureSources.clear();this.detailTextureSources.clear();
      for(const reservation of this.neutralReservations){
        const id=reservation.endScope();
        if(id!==null&&this.actors.get(id)?.neutralDetail)this.remove(id);
        const url=reservation.selectedProfile()?.asset.url;
        const g=url?this.sources.get(url):undefined;
        if(url&&g){this.sourceMaterials.get(url)?.();this.sourceMaterials.delete(url);disposeResources(g.scene);this.sources.delete(url);}
      }
      this.neutralDetailOwner.clear();this.secondNeutralDetailClosed=true;
    }
    this.neutralSoloScope=neutralSoloScope;const selected=nearbyHumans(npcs,viewer,battery),available=typeof navigator!=='undefined'&&navigator.onLine===false?this.cast.filter(a=>a.url.startsWith('/')):this.cast,keep=new Set(selected.map(n=>n.id));
    if(camera){camera.updateMatrixWorld();this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.projection);}
    // If the optional neutral source finished after initial citizens mounted,
    // permit one normal, already-offscreen eviction to try it on a later mount.
    // No actor is removed early or swapped while retained by the render budget.
    const readyForReturn=neutralSoloScope&&detailAllowed&&!this.autoPrimaryRetiring&&!battery&&!!camera?this.neutralReservations.filter(r=>{const p=r.selectedProfile();return (r===this.neutralDetailReservation||this.neutralPairBudget)&&r.wantsSource(true)&&!!p&&this.sources.has(p.asset.url)}):[];
    for(const [id,a] of this.actors)if(!keep.has(id)){
      if(readyForReturn.length&&!this.neutralDetailOwner.has(id)&&a.placed&&!a.neutralDetail&&a.role==='civilian'&&/^tirana-citizen-[0-7]$/.test(a.asset)&&
        [1,5].includes(stableActorHash(id)%7)&&Math.hypot(a.root.position.x-viewer.x,a.root.position.z-viewer.z)>4){
        this.bounds.center.copy(a.root.position);this.bounds.center.y+=1;
        if(!this.frustum.intersectsSphere(this.bounds)){
          const n=npcs.find(candidate=>candidate.id===id);
          if(n&&neutralCivilianPose(n,Math.abs(n.speed||0)))for(const reservation of readyForReturn)reservation.reopenAfterOffscreenCull(id);
        }
      }
      this.remove(id);
    }
    if(!this.neutralPairBudget)this.closeSecondNeutralDetail();
    // Keep the original sources available for the styled march companions.
    // An ordinary local pedestrian must borrow a different face, including
    // during the first frame of a district handoff or a failed asset load.
    const poolForCity=reserved?.size?this.cast.filter(a=>!reserved.has(a.id)):this.cast;
    const neutralNamedScope=neutralSoloScope&&!!this.paving;
    const neutralBodyPool=neutralNamedScope?withoutNorestCitizenBody(poolForCity):poolForCity;
    // Only active Career supplies the paving source. Resolve its eight base
    // slots once; reservations, source readiness and fallback still run live.
    const citizenSlots=this.paving ? (this.citizenSlots??=Array.from({length:8},(_,i)=>
      this.cast.find(a=>a.id==='tirana-citizen-'+i))) : undefined;
    for(const actor of selected){
      const n=royaleAppearance(actor);
      const role=actorRole(n.kind);
      const royale=n.kind==='royale-opponent';
      let asset=royale?(ROYALE_CATALOGUE.find(a=>a.id===n.avatarId)??ROYALE_HUMANS[stableActorHash(n.id)%ROYALE_HUMANS.length]):n.kind==='civilian'||n.kind==='dealer'||n.kind==='gang'
        ? (citizenSlots?citizenSlots[stableActorHash(n.id)%8]:
          this.cast.find(a=>a.id===`tirana-citizen-${stableActorHash(n.id)%8}`))||chooseSharedHuman(n,available)
        : chooseSharedHuman(n,available);
      // Reserve the exact Norest base face only from anonymous neutral
      // Career pedestrians, even when his named visual is not streamed in.
      // Do not remove source GLB or alter actors, collision or simulation.
      const dedicatedNeutral=reserveNamedNeutralBody(neutralNamedScope,n);
      const visualPool=dedicatedNeutral?neutralBodyPool:poolForCity;
      const previous=this.actors.get(n.id);
      const mountedURL=previous?.root.userData.modelURL;
      const mountedNorest=dedicatedNeutral&&!!previous&&isNorestCitizenBody(
        mountedURL?{url:mountedURL}:{id:previous.asset});
      // A previously admitted detailed civilian may retain a base slot ID
      // but render a different, verified human. Do not evict that real face
      // merely because the underlying generic slot would have been Norest.
      const alreadyDistinct=previous?.neutralDetail&&!mountedNorest&&previous.role===role&&!!mountedURL;
      const changedNeutral=dedicatedNeutral&&isNorestCitizenBody(asset)&&!alreadyDistinct;
      if(!royale&&(reserved?.size||dedicatedNeutral)){
        if(previous&&(reserved?.has(previous.asset)||mountedNorest))this.remove(n.id);
        if(reserved?.has(asset.id)||changedNeutral){
          const id='tirana-citizen-'+(4+stableActorHash(n.id)%4);
          if(changedNeutral){
            const fallback=visualPool.find(a=>a.id===id)??visualPool.find(a=>a.url.startsWith('/')&&a.roles.includes(role));
            if(!fallback)continue;
            asset=fallback;
          }else asset=visualPool.find(a=>a.id===id)??chooseSharedHuman(n,visualPool);
        }
      }
      const requestedVisualAssetId=asset.id;
      if(royale)this.request(asset);else this.requestInRange(asset);
      const shown=this.actors.get(n.id);
      // Keep a loaded actor during a slow request, but allow the requested
      // original to replace a temporary fallback as soon as it is available.
      if(!this.sources.has(asset.url)){
        const pool=royale?ROYALE_CATALOGUE:visualPool;
        const fallback=shown&&shown.role===role?pool.find(a=>a.id===shown.asset):undefined;
        if(fallback)asset=fallback;
        else if(changedNeutral||mountedNorest||this.failed.has(asset.url))asset=pool.find(a=>a.url.startsWith('/')&&a.roles.includes(role)&&this.sources.has(a.url))||asset;
      }
      const source=this.sources.get(asset.url);if(!source)continue;
      let a=this.actors.get(n.id);if(a&&(a.asset!==asset.id||a.role!==actorRole(n.kind))){this.remove(n.id);a=undefined;}
      if(!a){
        const owner=this.neutralDetailOwner.get(n.id);
        const candidates=owner?[owner]:this.neutralReservations;
        let chosen:NeutralDetailReservation|undefined,detailedSource:GLTF|undefined;
        if(asset.id===requestedVisualAssetId)for(const reservation of candidates){
          if(reservation===this.secondNeutralDetailReservation&&!this.neutralPairBudget)continue;
          const profile=reservation.selectedProfile(),source=profile?this.sources.get(profile.asset.url):undefined;
          if(source&&reservation.choose(n,asset,neutralSoloScope&&detailAllowed&&!battery,true,stableActorHash(n.id),reservation!==this.neutralDetailReservation||!this.autoPrimaryRetiring&&(neutralAuto==='off'||autoAllowed))){chosen=reservation;detailedSource=source;break;}
        }
        if(chosen&&detailedSource){
          this.neutralDetailOwner.set(n.id,chosen);
          try{a=this.create(n,chosen.asset(asset),detailedSource);if(a.neutralDetail)rememberMountedCivilian(chosen,this.autoPrimary&&this.autoPrimaryPreference===null);}
          catch(e){chosen.fail(n.id);this.errors.push('Neutral visual candidate: '+String(e));a=this.create(n,asset,source);this.closeSecondNeutralDetail();}
        }else{a=this.create(n,asset,source);if(n.kind==='civilian')for(const reservation of this.neutralReservations)reservation.markOriginal(n.id);}
      }
      const first=!a.placed,distance=Math.hypot(n.x-viewer.x,n.z-viewer.z);
      const shadow=distance<(battery?24:48);
      if(a.shadow!==shadow){a.shadow=shadow;a.model.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=shadow;});}
      const elapsed=Number.isFinite(dt)?Math.max(0,dt):0;
      const previousX=a.root.position.x,previousZ=a.root.position.z;
      const discontinuity=first||elapsed>.25||Math.hypot(n.x-previousX,n.z-previousZ)>12;
      const alpha=discontinuity||elapsed<=0?1:1-Math.exp(-elapsed*18);
      let targetX=n.x,targetZ=n.z;
      if(n.exitStep && n.health>0 && !this.calm?.matches){
        const weight=doorStepWeight(n.exitStep.at,time);
        targetX+=n.exitStep.x*weight;targetZ+=n.exitStep.z*weight;
      }
      a.root.position.x+=(targetX-a.root.position.x)*alpha;a.root.position.z+=(targetZ-a.root.position.z)*alpha;
      // Animate the displacement actually shown, including stops at obstacles.
      // A teleport/resume is placement, never a half-second sprint animation.
      const travelled=Math.hypot(a.root.position.x-previousX,a.root.position.z-previousZ);
      const measured=n.health<=0?0:discontinuity?Math.min(10,Math.abs(n.speed||0)):elapsed>0?Math.min(10,travelled/elapsed):a.gaitSpeed;
      const nextGaitSpeed=a.gaitSpeed+(measured-a.gaitSpeed)*(discontinuity?1:1-Math.exp(-elapsed*18));
      if(n.kind==='civilian'){const visualTravel=elapsed>0?travelled:0;a.animation.pedestrianTravel(a.neutralDetail?neutralDetailTravel(a.animation,n,nextGaitSpeed,visualTravel,elapsed,discontinuity):visualTravel,discontinuity,this.calm?.matches);}
      a.gaitSpeed=nextGaitSpeed;a.placed=true;
      if(royale)a.royaleCrouch=stepRoyaleGroundMotion(a.royaleCrouch,n.anim,elapsed,discontinuity);
      const floor=n.y??groundHeight(a.root.position.x,a.root.position.z);
      const oldOffset=royale?a.royaleStanceOffset:0;
      const citizen=n.kind==='civilian'&&a.asset.startsWith('tirana-citizen-');
      const offset=royale ? .009-ROYALE_CROUCH_DEPTH*a.royaleCrouch : n.motion==='cycle'?-.18:n.anim==='cover'||n.anim==='crouch'?-.24:citizen?.009:.06;
      // Smooth terrain/position independently: the stance offset and skeletal
      // foot compensation must use the same blend weight on this frame.
      const floorStart=a.root.position.y-oldOffset;
      const floorTarget=floor+(royale?0:offset);
      a.root.position.y=floorStart+(floorTarget-floorStart)*(discontinuity?1:1-Math.exp(-elapsed*18))+(royale?offset:0);
      if(royale)a.royaleStanceOffset=offset;
      if(n.health<=0){
        a.glance?.restore();
        if(this.paving&&citizen&&a.deathAt===undefined)a.animation.pedestrianTravel(0,true);
      }
      if(!royale&&n.health<=0)a.deathAt??=time;else a.deathAt=undefined;
      const fall=a.deathAt===undefined?0:Math.min(1,(time-a.deathAt)/.6);
      // The Royale simulation uses atan2(dx, dz) and the normalized models
      // face +Z. Other city actors retain their original heading convention.
      const facing=royale?n.heading:n.heading+Math.PI;
      const yaw=first||(royale&&discontinuity)?facing:a.root.rotation.y+
        Math.atan2(Math.sin(facing-a.root.rotation.y),Math.cos(facing-a.root.rotation.y))*alpha;
      if(royale)a.animation.royaleTravel(a.root.position.x-previousX,a.root.position.z-previousZ,yaw,elapsed,discontinuity);
      const reacting=royale&&a.animation.royaleResponse(n,time,discontinuity,this.calm?.matches);
      const movingPose=royale&&n.health>0;
      if(royale)stepRoyaleWeightTransfer(a.weightTransfer,
        elapsed>0?(a.root.position.x-previousX)/elapsed:0,
        elapsed>0?(a.root.position.z-previousZ)/elapsed:0,
        yaw,elapsed,discontinuity||!movingPose);
      // Royale falls belong to the skeleton. Preserve the original root
      // rotation for the rest of the city's actors.
      const strength=movingPose?1-.68*a.royaleCrouch:0;
      a.root.rotation.set(-Math.PI/2*fall*fall*(3-2*fall)+strength*a.weightTransfer.pitch,
        yaw,strength*a.weightTransfer.roll,movingPose?'YXZ':'XYZ');
      a.label.visible=(n.kind==='dealer'||n.role==='visitor')&&n.health>0&&distance<18;
      this.bounds.center.copy(a.root.position);this.bounds.center.y+=1;
      // The host updates the eye camera later in this frame. Use its previous
      // frustum only to budget animation, never to hide a newly revealed person.
      const onScreen=!camera||distance<4||this.frustum.intersectsSphere(this.bounds);
      a.poseTime=discontinuity?Math.min(elapsed,1/30):Math.min(.5,a.poseTime+elapsed);
      // Keep motion and interactions immediate near the player; sample distant
      // skeletons less often while preserving every original mesh and texture.
      if(!royale&&n.anim==='hit')a.root.rotation.z=Math.sin((time-(n.hitUntil||time)+.38)*18)*.13;
      const responseFrame=reacting&&(first||onScreen);
      if(responseFrame&&n.health<=0){
        this.pose(a,n,time,a.poseTime);
        a.poseTime=0;
      }
      const detailed=!!a.neutralDetail&&neutralCivilianPose(n,a.gaitSpeed);
      // Detailed actors otherwise pay for two full hierarchy updates, shoe
      // skinning and fingers every frame even far behind the camera. Wait
      // through the walk blend before sampling a steady stride at 10 Hz.
      // Keep roots and travelled metres live. Never cull a model or shadow.
      let deferDetail=false,detailStep=a.poseTime;
      if(a.neutralDetail){
        const quiet=detailed && this.paving && !onScreen && !shadow && distance>52 &&
          !discontinuity && elapsed>0 && !n.exitStep && !n.role &&
          (n.motion==='walk'||n.motion==='idle') &&
          (!n.behavior || n.behavior==='walk' || n.behavior==='rest') &&
          (measured<.01 || measured>.9) && Math.abs(measured-a.gaitSpeed)<.01;
        if(!quiet && !discontinuity && (a.quietSeconds??0)>.6)detailStep=elapsed;
        a.quietSeconds=quiet ? Math.min(1,(a.quietSeconds??0)+elapsed) : 0;
        deferDetail=a.quietSeconds>.6 && a.poseTime<.1-1e-7;
      }
      const shouldPose=n.health>0&&(first||detailed&&!deferDetail||onScreen&&(reacting||distance<35||royale&&a.royaleCrouch>0&&a.royaleCrouch<1||a.poseTime>=(distance<90?.05:.1)));
      if(shouldPose){
        let held:HeldDisplayPose|undefined;
        if(royale&&n.weapon){
          held=royaleOpponentPose(n,time,a.heldAim??0,a.poseTime,discontinuity||a.heldId!==n.weapon,
            a.gaitSpeed,a.royaleCrouch,a.animation.royaleStridePhase,this.calm?.matches);
          a.heldAim=held.opponent?.aim;a.heldId=n.weapon;
        }else if(royale){
          a.heldAim=undefined;a.heldId=undefined;
        }
        a.glance?.restore();
        const radius=battery?12:28;
        const fitPaving=!!this.paving&&citizen&&n.role!=='visitor'&&!a.neutralDetail&&
          distance<radius&&onScreen&&
          (n.y===undefined||Math.abs(n.y-groundHeight(n.x,n.z))<=.12);
        const weight=fitPaving?1-T.MathUtils.smoothstep(distance,radius-4,radius):0;
        this.pose(a,n,time,a.poseTime,held,weight,detailStep);
        if(weather&&onScreen&&distance<(battery?20:34))
          this.umbrellas.carry(a.root,a.animation.rigs,n,time,!!this.calm?.matches);
        a.glance?.sample(viewer.x-a.root.position.x,viewer.z-a.root.position.z,yaw,a.poseTime,
          discontinuity,!battery&&!this.calm?.matches&&onScreen&&neutralCivilianPose(n,a.gaitSpeed),
          n.behavior==='yield'||(this.paving&&n.behavior==='wait'&&n.lookYaw) ? n.lookYaw??0 : undefined);
        a.poseTime=0;
        this.poseHeld(a,n,time,held);
      }else if(first||onScreen&&(!royale||n.health<=0))this.poseHeld(a,n,time);

    }
    this.umbrellas.finish();
    // Queue fallback sources after the visible cast, never during construction
    // while the player's own model and city are still loading.
    if(!this.started){this.started=true;this.primeLocalHumans();}
    // Optional source is last in the existing queue; never blocks ordinary actors.
    this.finishAutoPrimaryRetirement();
    const manualDetail=neutralSoloScope&&detailAllowed&&!this.autoPrimaryRetiring&&!battery&&(neutralAuto==='off'||autoAllowed);
    const firstEligible=manualDetail?selected.find(n=>neutralCivilianPose(n,Math.abs(n.speed||0))&&[1,5].includes(stableActorHash(n.id)%7)):undefined;
    const detailProfile=selectVisitingCivilian(this.neutralDetailReservation,manualDetail,firstEligible?stableActorHash(firstEligible.id):undefined);
    if(detailProfile)this.request(detailProfile.asset);
    // Only after first natural admission succeeded, consider one other ordinary identity.
    const second=this.secondNeutralDetailReservation;
    if(second&&this.neutralPairBudget&&manualDetail&&!this.neutralDetailReservation.isClosed()&&[...this.neutralDetailOwner].some(([id,owner])=>owner===this.neutralDetailReservation&&!!this.actors.get(id)?.neutralDetail)){
      const next=selected.find(n=>!this.neutralDetailOwner.has(n.id)&&neutralCivilianPose(n,Math.abs(n.speed||0))&&[1,5].includes(stableActorHash(n.id)%7));
      const profile=second.selectProfile(true,next?stableActorHash(next.id):undefined);
      if(profile)this.request(profile.asset);
    }
  }
  private remove(id:string){
    const a=this.actors.get(id);if(!a)return;
    if(a.holderKey)this.held.forget(a.holderKey);
    a.animation.dispose();a.releaseKit?.();
    const skeletons=new Set<T.Skeleton>();a.model.traverse(o=>{if(o instanceof T.SkinnedMesh)skeletons.add(o.skeleton);});skeletons.forEach(s=>s.dispose());
    const band=a.root.getObjectByName('role-armband');if(band)disposeResources(band);
    a.root.removeFromParent();this.actors.delete(id);
  }
  dispose(){
    if(this.dead)return;this.dead=true;this.paving=undefined;this.queue=[];for(const abort of this.aborts)abort.abort();this.aborts.clear();
    for(const id of [...this.actors.keys()])this.remove(id);
    this.neutralDetailOwner.clear();this.neutralSourceEpoch.clear();this.neutralSourceAbort.clear();
    this.umbrellas.dispose();
    this.held.dispose();this.sourceMaterials.forEach(release=>release());this.sourceMaterials.clear();
    for(const g of this.sources.values())disposeResources(g.scene);this.sources.clear();this.ordinaryTextureSources.clear();this.detailTextureSources.clear();
    for(const m of this.signs.values()){m.map?.dispose();m.dispose();}this.signs.clear();this.failed.clear();this.citizenRetryAt.clear();this.requested.clear();this.loader.dispose();this.group.removeFromParent();
  }
}
