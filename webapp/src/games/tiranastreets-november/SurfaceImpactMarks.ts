import * as T from 'three';
import {PanelDents} from './street-career/PanelDents';
import {GlassBreaks} from './GlassBreaks';
import type {Effect} from './shared/engine.mjs';

type Surface='wall'|'ground'|'car'|'glass'|'scuff';
type Contact=Effect & {incident?:{x:number;y:number;z:number}};
type Mark={scrape?:number;strikes?:number;pane?:number;scorch?:boolean;position:T.Vector3;normal:T.Vector3;anchor?:T.Object3D;vehicleId?:string;at:number;size:number;surface:Surface;rotation:number};
type Feedback=(point:T.Vector3,normal:T.Vector3,surface:Surface,floor:number)=>void;
/** Surface-aligned chips, metallic scuffs and fractured glazing. All marks share
 * one draw call; moving panels retain local coordinates instead of floating in air. */
export class SurfaceImpactMarks {
  readonly mesh:T.InstancedMesh;
  private marks:Mark[]=[];
  private lastEvent=0;
  private transform=new T.Object3D();
  private normal=new T.Vector3();
  private forward=new T.Vector3(0,0,1);
  private scuffUp=new T.Vector3(0,1,0);
  private scuffTangent=new T.Vector3();
  private scuffBasis=new T.Matrix4();
  private point=new T.Vector3();
  private normalMatrix=new T.Matrix3();
  private ray=new T.Raycaster();
  private alpha:T.InstancedBufferAttribute;
  private style:T.InstancedBufferAttribute;
  private environment?:T.Object3D;
  private feedback?:Feedback;
  private dents=new PanelDents();
  private clearCrease=(panel:T.Mesh)=>{
    // A streamed mesh may be reused before being removed from the scene.
    this.marks=this.marks.filter(m=>m.surface!=='scuff'||m.anchor!==panel);
  };
  private breaks=new GlassBreaks();
  private glass:T.Mesh[]=[];
  private glassAt=-Infinity;
  private bounds=new T.Box3();
  private intersection=new T.Vector3();
  constructor(private capacity=96){
    const material=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.82,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:T.DoubleSide});
    material.defines={USE_UV:''};
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float markAlpha; attribute float markStyle; varying float vMarkAlpha; varying float vMarkStyle;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMarkAlpha=markAlpha;vMarkStyle=markStyle;');
      shader.fragmentShader='varying float vMarkAlpha; varying float vMarkStyle;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 p=vUv*2.-1.;float radius=length(p),angle=atan(p.y,p.x);
        float edge=.84+.09*sin(angle*7.);
        float chip=(1.-smoothstep(edge-.2,edge,radius));
        vec3 paint=mix(vec3(.045),vec3(.42,.4,.36),smoothstep(.15,.72,radius));
        if(vMarkStyle>4.5){
          float burn=radius+.04*sin(angle*13.)+.05*cos(angle*7.);
          chip=(1.-smoothstep(.2,.93,burn))*.93;
          paint=mix(vec3(.008,.005,.003),vec3(.12,.051,.019),smoothstep(.36,.82,burn));
        }else if(vMarkStyle>3.5){
          // Parallel chalk and clearcoat scratches, without a bullet-hole centre.
          float grain=fract(sin(dot(floor(p*vec2(71.,45.)),vec2(123.7,71.3)))*43758.5);
          float lane1=(1.-smoothstep(.018,.051,abs(p.y+.15+.016*sin(p.x*26.)+.009*sin(p.x*83.))));
          float lane2=(1.-smoothstep(.012,.036,abs(p.y-.065+p.x*.07-.022*sin(p.x*17.))));
          float lane3=(1.-smoothstep(.008,.02,abs(p.y-.21+.008*sin(p.x*49.))));
          float rub=(1.-smoothstep(.045,.135,abs(p.y+.075+p.x*.08)))*.18;
          chip=max(rub,max(lane1,max(lane2*.72,lane3*.37)))*(.42+.58*grain)*(1.-smoothstep(.28,.99,abs(p.x)));
          paint=mix(vec3(.36,.32,.28),vec3(.74,.73,.69),grain);
        }else if(vMarkStyle>2.5){
          // Thin radial cracks, concentric fractures and a chipped dark centre.
          float spokes=pow(max(0.,1.-abs(sin(angle*5.+sin(radius*17.)*.18))),22.);
          float ring=1.-smoothstep(.014,.043,abs(radius-(.37+.035*sin(angle*8.))));
          float centre=1.-smoothstep(.035,.115,radius);
          chip=max(centre,max(spokes*.8,ring*.5)*smoothstep(.06,.2,radius))*(1.-smoothstep(.7,.98,radius));
          paint=mix(vec3(.77,.9,.94),vec3(.07,.13,.16),centre);
        }else if(vMarkStyle>1.5){
          // Exposed metal around the actual strike; streaks are confined to its panel.
          float scuff=(1.-smoothstep(.03,.16,abs(p.y+.055*sin(p.x*21.))))*(1.-smoothstep(.25,.96,abs(p.x)));
          float hole=1.-smoothstep(.06,.23,length(vec2(p.x*1.65,p.y)));
          chip=max(hole,scuff*.82);paint=mix(vec3(.62,.66,.69),vec3(.035),hole);
        }
        diffuseColor.a*=vMarkAlpha*chip;diffuseColor.rgb*=paint;
        if(diffuseColor.a<.015)discard;`);
    };
    material.customProgramCacheKey=()=> 'tirana-surface-impact-v5';
    this.mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,capacity);
    this.alpha=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
    this.style=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
    this.mesh.geometry.setAttribute('markAlpha',this.alpha);this.mesh.geometry.setAttribute('markStyle',this.style);
    this.mesh.name='Tirana:surface-impact-marks';this.mesh.count=0;this.mesh.frustumCulled=false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.renderOrder=2;
  }
  /** Optional real-mesh glazing projection. Only confirmed nearby impacts query
   * the bounded window list; collision/damage stays owned by the simulation. */
  bindEnvironment(root:T.Object3D,feedback?:Feedback){this.environment=root;this.feedback=feedback;this.glassAt=-Infinity;}
  private glassMaterial(mesh:T.Mesh,index=0):boolean{
    const material=Array.isArray(mesh.material)?mesh.material[index]:mesh.material;
    if(!material)return false;
    return !!(mesh.userData.windows||mesh.userData.surfaceMaterial==='glass'||material.userData.environmentWindow||material.userData.tiranaStreetGlass||
      /glass|glaz|windscreen|windshield|window|xhami/i.test(mesh.name+' '+material.name)||
      material instanceof T.MeshPhysicalMaterial&&material.transmission>.1);
  }
  private environmentSurface(mesh:T.Mesh):boolean{
    for(let o:T.Object3D|null=mesh;o;o=o.parent){
      if(o.userData.surfaceImpactExclude||o.userData.rigPoseOwner||o.userData.collectionVehicle||
        /combat-effects|blood-traces|surface-impact-marks|shared-npc|human-NPC|Albanian-Forces|first-person|held-weapon|aircraft|original-ten-car|skybox|skydome/i.test(o.name))return false;
    }
    return true;
  }
  private windowHit(now:number,battery:boolean):T.Intersection|undefined{
    if(!this.environment)return;
    if(now<this.glassAt||now-this.glassAt>.75){
      this.glass=[];this.glassAt=now;
      this.environment.traverseVisible(o=>{
        if(o instanceof T.Mesh&&!(o instanceof T.SkinnedMesh)&&o!==this.mesh&&
          (Array.isArray(o.material)?o.material.some((_,i)=>this.glassMaterial(o,i)):this.glassMaterial(o))&&this.environmentSurface(o))this.glass.push(o);
      });
    }
    // A short segment around the physics hit cannot select a window across the
    // street. Broad-phase bounds avoid raycasting every facade triangle.
    const candidates:{mesh:T.Mesh;distance:number}[]=[];
    for(const mesh of this.glass){
      if(!mesh.parent||!this.attached(mesh)||!this.visible(mesh))continue;
      mesh.updateWorldMatrix(true,false);
      // Instanced kiosks share a unit box around the origin. Their live
      // transforms, including yaw, are part of both bounds and hit normals.
      if(mesh instanceof T.InstancedMesh){
        if(!mesh.count)continue;
        mesh.computeBoundingBox();mesh.computeBoundingSphere();
        this.bounds.copy(mesh.boundingBox!).applyMatrix4(mesh.matrixWorld);
      }else{
        if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
        if(!mesh.geometry.boundingBox)continue;
        this.bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      }
      if(this.bounds.containsPoint(this.ray.ray.origin)){candidates.push({mesh,distance:0});continue;}
      const at=this.ray.ray.intersectBox(this.bounds,this.intersection);
      if(!at)continue;const distance=at.distanceTo(this.ray.ray.origin);
      if(distance<=this.ray.far+.01)candidates.push({mesh,distance});
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    let closest:T.Intersection|undefined;
    for(const {mesh} of candidates.slice(0,battery?8:20)){
      const hit=this.ray.intersectObject(mesh,false).find(h=>h.face&&this.glassMaterial(mesh,h.face.materialIndex));
      if(hit&&(!closest||hit.distance<closest.distance))closest=hit;
    }
    return closest;
  }
  update(events:Contact[],now:number,vehicle:(id:string)=>T.Object3D|undefined,hiddenVehicleId?:string,viewer?:{x:number;y?:number;z:number},battery=false){
    this.dents.clean(vehicle,this.clearCrease);
    let emitted=0,projected=0,scuffs=0;
    for(const event of events){
      if(event.id<=this.lastEvent)continue;this.lastEvent=event.id;
      if(event.kind==='crash'){
        for(const cue of event.panelScuffs?.slice(0,2)||[]){
          if(scuffs>=(battery?2:4)||viewer&&(cue.x-viewer.x)**2+(cue.z-viewer.z)**2>(battery?30:55)**2)continue;
          if((cue.objectId===hiddenVehicleId&&!cue.dent&&!cue.scrape)||![cue.x,cue.y,cue.z,cue.nx,cue.ny,cue.nz,cue.size].every(Number.isFinite))continue;
          const anchor=vehicle(cue.objectId);
          if(!anchor||!this.visible(anchor))continue;
          scuffs++;
          this.crashScuff(cue,anchor,now);
        }
        continue;
      }
      if(event.kind!=='hit'||!['wall','ground','car','glass'].includes(event.hitKind||''))continue;
      if(![event.x,event.y,event.z,event.nx,event.ny,event.nz].every(Number.isFinite))continue;
      if(viewer&&(event.x-viewer.x)**2+(event.z-viewer.z)**2>(battery?60:110)**2)continue;
      const position=new T.Vector3(event.x,event.y!,event.z),normal=new T.Vector3(event.nx,event.ny,event.nz);
      if(normal.lengthSq()<.1)continue;normal.normalize();
      let anchor:T.Object3D|undefined,surface=event.hitKind as Surface,pane:number|undefined;
      if(surface!=='ground'&&(surface==='car'||this.environment)&&projected++>=(battery?12:24))continue;
      const incoming=event.incident;
      const direction=incoming?new T.Vector3(incoming.x,incoming.y,incoming.z).normalize():normal.clone().negate();
      let hit:T.Intersection|undefined;
      if(surface==='car'){
        anchor=vehicle(event.objectId||'');if(!anchor)continue;
        anchor.updateWorldMatrix(true,true);
        this.ray.set(position.clone().addScaledVector(direction,-.6),direction);this.ray.far=2;
        hit=this.ray.intersectObject(anchor,true).find(h=>h.face&&h.object instanceof T.Mesh&&!(h.object instanceof T.SkinnedMesh)&&this.visible(h.object));
        if(!hit?.face)continue;
      }else if(surface==='wall'&&this.environment&&!/^(bin|trunk|signal):/.test(event.objectId||'')){
        // Check the outer facing only. Allow the 1.5 mm setback of the
        // kiosk glazing but never project through cladding to another room.
        this.ray.set(position.clone().addScaledVector(direction,-.35),direction);
        this.ray.far=event.objectId?.startsWith('kiosk:')?.36:.351;
        hit=this.windowHit(now,battery);
      }
      if(hit?.face&&hit.object instanceof T.Mesh){
        const mesh=hit.object,slot=hit.face.materialIndex;
        let matrix=mesh.matrixWorld;
        if(mesh instanceof T.InstancedMesh&&hit.instanceId!==undefined){
          const local=new T.Matrix4();
          mesh.getMatrixAt(hit.instanceId,local);
          matrix=new T.Matrix4().multiplyMatrices(matrix,local);
        }
        position.copy(hit.point);normal.copy(hit.face.normal).applyMatrix3(this.normalMatrix.getNormalMatrix(matrix)).normalize();
        if(normal.dot(direction)>0)normal.negate();
        if(this.glassMaterial(mesh,slot)){
          anchor=mesh;surface='glass';
          if(incoming)pane=slot;
        }
      }
      // Feedback is emitted at most once per confirmed event, at the same visual
      // contact as the decal. Distant fire cannot exhaust a phone's shard budget.
      if(this.feedback&&emitted++<(battery?8:16))this.feedback(position,normal,surface,position.y-1.2);
      position.addScaledVector(normal,anchor?.012:.014);
      if(anchor){anchor.worldToLocal(position);normal.applyMatrix3(this.normalMatrix.setFromMatrix4(anchor.matrixWorld).transpose()).normalize();}
      const scorch=event.weapon==='flare'&&surface!=='glass'&&surface!=='ground';
      const size=scorch?(event.objectId?.startsWith('trunk:')?.28:.52):surface==='glass'?.65:surface==='ground'?.09:surface==='car'?.13:.075;
      const nearby=surface==='glass'&&this.marks.find(m=>m.surface===surface&&m.anchor===anchor&&m.position.distanceToSquared(position)<(surface==='glass'?.08:.012)**2&&m.normal.dot(normal)>.96);
      if(nearby){
        nearby.pane??=pane;nearby.at=now;
        nearby.size=Math.min(size*1.3,nearby.size*1.08);
        if(nearby.vehicleId)nearby.strikes=Math.min(4,(nearby.strikes??1)+1);
        continue;
      }
      if(this.marks.length===this.capacity)this.marks.shift();
      this.marks.push({position,normal,anchor,pane,scorch,vehicleId:event.hitKind==='car'?event.objectId:undefined,at:now,size,surface,rotation:(event.id*2.399963)%Math.PI});
    }
    this.marks=this.marks.filter(m=>now-m.at<90&&(!m.anchor||!!m.anchor.parent&&(!this.environment||this.attached(m.anchor))));
    let count=0;
    this.breaks.begin();
    for(const mark of this.marks){
      if(mark.anchor&&(mark.vehicleId&&mark.vehicleId===hiddenVehicleId||!this.visible(mark.anchor)))continue;
      this.point.copy(mark.position);this.normal.copy(mark.normal);
      if(mark.anchor){mark.anchor.updateWorldMatrix(true,false);this.point.applyMatrix4(mark.anchor.matrixWorld);this.normal.applyMatrix3(this.normalMatrix.getNormalMatrix(mark.anchor.matrixWorld)).normalize();}
      const range=battery?50:90;
      if(count>=(battery?Math.ceil(this.capacity*.6):this.capacity)||viewer&&(this.point.x-viewer.x)**2+(this.point.z-viewer.z)**2>range*range)continue;
      if(mark.pane!==undefined && mark.anchor instanceof T.Mesh){
        if(mark.vehicleId){
          // Reverse the decal depth bias so the aperture starts on the
          // pane. Repeated nearby hits widen it instead of stacking sprites.
          const hits=mark.strikes??1;
          this.point.addScaledVector(this.normal,-.012);
          if(this.breaks.add(mark.anchor,mark.pane,this.point,.024+.021*(hits-1),this.normal,.19+.039*(hits-1)))continue;
          this.point.addScaledVector(this.normal,.012);
        }else this.breaks.add(mark.anchor,mark.pane,this.point,mark.size*.125);
      }
      this.transform.position.copy(this.point);
      if(mark.surface==='scuff'){
        // Resolve the streak along the moving panel instead of rolling it
        // upright on an oblique fender or keeping it in camera space.
        this.scuffTangent.crossVectors(this.scuffUp.set(0,1,0),this.normal).normalize();
        this.scuffUp.crossVectors(this.normal,this.scuffTangent);
        this.transform.quaternion.setFromRotationMatrix(this.scuffBasis.makeBasis(this.scuffTangent,this.scuffUp,this.normal));
        const slide=mark.scrape??0;
        const width=mark.size*(2.8+2.7*slide);
        this.transform.scale.set(Math.min(1.35,width),mark.size*(1-.45*slide),mark.size);
      }else{
        this.transform.quaternion.setFromUnitVectors(this.forward,this.normal);this.transform.rotateZ(mark.rotation);
        this.transform.scale.set(mark.size*(mark.surface==='car'?1.65:1),mark.size,mark.size);
      }
      this.transform.updateMatrix();this.mesh.setMatrixAt(count,this.transform.matrix);
      this.alpha.setX(count,Math.max(0,Math.min(1,(90-(now-mark.at))/15)));
      this.style.setX(count++,mark.scorch?5:mark.surface==='scuff'?4:mark.surface==='glass'?3:mark.surface==='car'?2:mark.surface==='ground'?1:0);
    }
    this.breaks.end();
    this.mesh.count=count;this.mesh.instanceMatrix.needsUpdate=true;this.alpha.needsUpdate=true;this.style.needsUpdate=true;
  }
  private crashScuff(cue:NonNullable<Effect['panelScuffs']>[number],anchor:T.Object3D,now:number){
    const position=new T.Vector3(cue.x,cue.y,cue.z),normal=new T.Vector3(cue.nx,cue.ny,cue.nz);
    if(normal.lengthSq()<.1)return;
    normal.normalize();anchor.updateWorldMatrix(true,true);
    this.ray.set(position.addScaledVector(normal,.42),normal.clone().negate());this.ray.far=1.45;
    // Reject a missed hit or non-body surface rather than painting floating marks.
    const hit=this.ray.intersectObject(anchor,true).find(h=>h.face&&h.object instanceof T.Mesh&&
      !(h.object instanceof T.SkinnedMesh)&&this.visible(h.object));
    if(!hit?.face||!(hit.object instanceof T.Mesh))return;
    const material=Array.isArray(hit.object.material)?hit.object.material[hit.face.materialIndex]:hit.object.material;
    if(this.glassMaterial(hit.object,hit.face.materialIndex)||!material||material.transparent||
      /tyre|tire|wheel|rubber|rim|headlight|taillight|tail.light/i.test(hit.object.name+' '+material.name))return;
    const mesh=hit.object;
    position.copy(hit.point);
    normal.copy(hit.face.normal).applyMatrix3(this.normalMatrix.getNormalMatrix(mesh.matrixWorld)).normalize();
    if(normal.dot(this.ray.ray.direction)>0)normal.negate();
    if(Math.abs(normal.y)>.6)return;
    if(cue.dent && this.dents.dent(mesh,cue.objectId,position,normal,cue.dent)){
      // Re-project the scuff onto the folded panel rather than leaving it
      // floating at the original point of impact.
      const crease=this.ray.intersectObject(mesh,false)[0];
      if(!crease?.face)return;
      position.copy(crease.point);
      normal.copy(crease.face.normal).applyMatrix3(this.normalMatrix.getNormalMatrix(mesh.matrixWorld)).normalize();
      if(normal.dot(this.ray.ray.direction)>0)normal.negate();
    }
    position.addScaledVector(normal,.012);mesh.worldToLocal(position);
    normal.applyMatrix3(this.normalMatrix.setFromMatrix4(mesh.matrixWorld).transpose()).normalize();
    // Compare in metres, not GLB units. An earlier cosmetic rub at this
    // point needs to move onto the fresh crease instead of floating above it.
    this.point.copy(position).applyMatrix4(mesh.matrixWorld);
    const nearby=this.marks.find(mark=>mark.surface==='scuff' && mark.anchor===mesh &&
      this.intersection.copy(mark.position).applyMatrix4(mesh.matrixWorld).distanceToSquared(this.point)<(.14+(cue.dent||0))**2);
    const size=Math.min(.48,Math.max(.15,cue.size));
    const scrape=T.MathUtils.clamp(cue.scrape||0,0,1);
    if(nearby){
      nearby.position.copy(position);nearby.normal.copy(normal);
      nearby.at=now;nearby.size=Math.max(nearby.size,size);
      nearby.scrape=Math.max(nearby.scrape??0,scrape);
      return;
    }
    if(this.marks.length===this.capacity)this.marks.shift();
    this.marks.push({position,normal,anchor:mesh,vehicleId:cue.objectId,at:now,size,scrape,surface:'scuff',rotation:0});
  }
  private attached(object:T.Object3D):boolean{for(let o:T.Object3D|null=object;o;o=o.parent)if(o===this.environment)return true;return false;}
  private visible(object:T.Object3D):boolean{for(let o:T.Object3D|null=object;o;o=o.parent)if(!o.visible)return false;return true;}
  reset(){this.dents.clear();this.breaks.reset();this.marks=[];this.lastEvent=0;this.mesh.count=0;this.glass=[];this.glassAt=-Infinity;}
  dispose(){this.reset();this.environment=undefined;this.feedback=undefined;this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.mesh.removeFromParent();}
}
