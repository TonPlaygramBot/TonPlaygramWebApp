import * as T from 'three';
import {apartmentMounts,type Fitting,type Mount} from './apartmentMounts';
import type {facadeModules} from './facadeCore.mjs';
import type {Building} from '../tirana-neighbourhood/lowRiseFacade';

type V=[number,number,number];
type Bay=ReturnType<typeof facadeModules>[number];
const designs:Fitting[]=['iron','screen','guard','shutters'];
const full=[26,26,28,26],low=[7,7,8,7];

/** Local coordinates of the authored balcony and window kit. The colours
 * are modulated by the building tint. No layer covers the outer handrail. */
function fixture(design:Fitting){
  const vertices:number[]=[],colours:number[]=[];
  const colour=new T.Color();
  function quad(a:V,b:V,c:V,d:V,paint:number){
    vertices.push(...a,...b,...c,...c,...d,...a);
    colour.setHex(paint);
    for(let i=0;i<6;i++)colours.push(colour.r,colour.g,colour.b);
  }
  function front(x:number,y:number,z:number,w:number,h:number,paint:number){
    quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],paint);
  }
  // A folded lip catches the sky and a second plane gives thin bars depth
  // even when passing the facade at a grazing angle.
  function rail(x:number,y:number,z:number,w:number,h:number,paint:number){
    front(x,y,z,w,h,paint);
    const top=y+h/2;
    quad([x-w/2,top,z],[x+w/2,top,z],[x+w/2,top,z-h],[x-w/2,top,z-h],0xe5e5dc);
  }
  function post(x:number,z:number,a:number,b:number,w:number){
    front(x,(a+b)/2,z,w,b-a,0x545452);
    quad([x,a,z-w],[x,a,z],[x,b,z],[x,b,z-w],0x393a3a);
  }
  function diamond(x:number,y:number,z:number,w:number,h:number){
    for(const s of [-1,1])for(const t of [-1,1]){
      quad([x+w*s,y,z],[x+(w-.025)*s,y,z],[x,y+(h-.039)*t,z],[x,y+h*t,z],0x977a58);
    }
  }
  if(design==='iron'||design==='screen'){
    // Existing deck is at -.92. The two original handrail returns have
    // undersides at +.008. Stop below the moving laundry and the planters.
    for(const side of [-1,1]){
      const x=side*1.19;
      for(const z of [.08,.304,.528,.752])post(x,z,-.92,.008,.032);
      for(const y of [-.795,-.47]){
        quad([x,y,.05],[x,y,.97],[x,y+.034,.97],[x,y+.034,.05],0x505553);
      }
      if(design==='screen'){
        const u=side*1.163;
        quad([u,-.776,.062],[u,-.776,.9],[u,-.261,.9],[u,-.261,.062],0xb5b8b3);
      }
    }
    if(design==='screen'){
      // The original rail begins at Z=.972, and the planter troughs
      // reach down to Y=-.195. Recess the enamel inserts behind that rail.
      for(const side of [-1,1]){
        const x=.583*side;
        front(x,-.504,.936,1.142,.538,0x464942);
        for(let i=0;i<4;i++)rail(x,-.692+i*.126,.955,1.113,.111,i%2?0xe9e5dc:0xfbf8f2);
      }
    }else{
      // Narrow bronze fillets between the existing upright bars.
      for(let i=0;i<8;i++)diamond(-.875+i*.25,-.258,.956,.109,.197);
    }
  }else if(design==='guard'){
    // Shallow window guard. The front stays within the original stone sill.
    for(let i=-3;i<=3;i++)post(.237*i,.313,-.85,-.166,.023);
    for(const x of [-.71,.71]){
      quad([x,-.188,.176],[x,-.188,.313],[x,-.144,.313],[x,-.144,.176],0x5c635e);
    }
    rail(0,-.168,.323,1.462,.044,0x5f655d);
    rail(0,-.76,.312,1.424,.026,0x434743);
    for(const x of [-.474,0,.474])diamond(x,-.452,.297,.191,.236);
  }else{
    // Foreshortened louvres with exterior stiles, raised hinge straps and
    // an angled blade surface. The adjacent condenser bay stays untouched.
    for(const side of [-1,1]){
      const x=side*1.017;
      front(x,0,.034,.413,1.673,0x555955);
      for(const s of [-1,1]){
        post(x+s*.181,.15,-.837,.837,.048);
        rail(x,s*.794,.148,.35,.085,0xe4dfd6);
        front(x-side*.121,s*.592,.154,.146,.032,0x4c4a41);
      }
      for(let i=0;i<17;i++){
        const y=-.749+i*.088;
        quad([x-.158,y,.142],[x+.158,y,.142],[x+.158,y+.079,.062],[x-.158,y+.079,.062],0xfffcf2);
      }
    }
  }
  const g=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    .setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}

/** Follows the same distance-sorted admitted instances as the GLB and its
 * baked fallback. The weak keys follow eviction of the active building. */
export class ApartmentTrim {
  private mounts=new WeakMap<Bay,Mount>();
  private material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.63});
  private batches:T.InstancedMesh[];
  private tint=new T.Color();
  constructor(parent:T.Group){
    this.batches=designs.map((style,i)=>{
      const m=new T.InstancedMesh(fixture(style),this.material,full[i]);
      m.name='Tirana:flat-'+style;
      m.count=0;m.frustumCulled=false;m.visible=false;m.receiveShadow=true;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.setColorAt(0,this.tint);m.instanceColor?.setUsage(T.DynamicDrawUsage);
      parent.add(m);
      return m;
    });
  }
  register(b:Building,bays:Bay[],vacant?:(p:Bay)=>void){
    for(const p of apartmentMounts(b,bays,vacant))this.mounts.set(p.bay,p);
  }
  reset(){this.batches.forEach(m=>m.count=0);}
  include(p:Bay,matrix:T.Matrix4,viewer:{x:number;z:number},battery:boolean){
    const mount=this.mounts.get(p);
    if(!mount)return;
    const i=designs.indexOf(mount.fitting),mesh=this.batches[i];
    if(mesh.count>=(battery?low[i]:full[i]))return;
    const dx=viewer.x-p.x,dz=viewer.z-p.z;
    if(dx*dx+dz*dz+p.y*p.y>(battery?39**2:72**2)||dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)<-.5)return;
    mesh.setMatrixAt(mesh.count,matrix);
    mesh.setColorAt(mesh.count++,this.tint.setHex(mount.tint));
  }
  flush(){
    for(const m of this.batches){
      m.visible=m.count>0;
      if(m.visible)for(const a of [m.instanceMatrix,m.instanceColor])if(a){
        a.clearUpdateRanges();
        a.addUpdateRange(0,a.itemSize*m.count);
        a.needsUpdate=true;
      }
    }
  }
  dispose(){
    for(const m of this.batches){m.removeFromParent();m.dispose();m.geometry.dispose();}
    this.material.dispose();
  }
}
