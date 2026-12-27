import * as T from 'three';
import type {FacadeBay} from './facadeCore.mjs';

// Four contact profiles in the Blender kit's coordinates, in metres.
// xy = half extents of the patch, z = vertical centre, w = shader profile.
const profiles:Record<string,readonly number[]>={
  window_bay:[1.04,1.22,-.10,0],
  balcony_bay:[1.49,.42,-1.18,1],
  air_conditioner:[.56,.47,-.06,2],
  entrance_bay:[1.56,1.39,.16,3]
};
const capacity=256;
type Contact={offset:number;width:number;height:number;centre:number;kind:number};

function createBatch(){
  const geometry=new T.PlaneGeometry(2,2);
  const bounds=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  geometry.setAttribute('wallExtent',bounds.setUsage(T.DynamicDrawUsage));
  // Depth-test against opaque frames, rails and shopfronts. Only the wall
  // directly behind the fitting receives the soft ambient contact shadow.
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec4 wallExtent;
      varying vec4 contact;
      void main(){
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        contact=vec4(position.xy*wallExtent.xy+vec2(0.,wallExtent.z),wallExtent.w,
          1.-smoothstep(16.,32.,length(view.xyz)));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec4 contact;
      float occlusion(vec2 point,vec2 extent,float blur){
        vec2 delta=abs(point)-extent;
        float distanceToEdge=length(max(delta,vec2(0.)))+min(0.,max(delta.x,delta.y));
        return 1.-smoothstep(-.012,blur,distanceToEdge);
      }
      void main(){
        vec2 p=contact.xy;
        float a;
        if(contact.z<.5){
          float jamb=occlusion(p,vec2(.795,.91),.093);
          float sill=occlusion(p+vec2(0.,.99),vec2(.852,.054),.221);
          float cap=occlusion(p-vec2(0.,.90),vec2(.863,.075),.123);
          a=max(.31*jamb,max(.43*sill,.27*cap));
        }else if(contact.z<1.5){
          float lip=occlusion(p+vec2(0.,1.066),vec2(1.27,.084),.16);
          float slab=occlusion(p+vec2(0.,1.16),vec2(1.19,.105),.31);
          a=.25*lip+.28*slab;
        }else if(contact.z<2.5){
          float fan=occlusion(p+vec2(0.,.058),vec2(.376,.245),.18);
          float bracket=occlusion(vec2(abs(p.x)-.29,p.y+.311),vec2(.026,.053),.053);
          a=.32*fan+.31*bracket;
        }else{
          float canopy=occlusion(p-vec2(0.,1.255),vec2(1.351,.078),.201);
          float jamb=occlusion(p,vec2(1.078,1.23),.125);
          a=max(.47*canopy,.31*jamb);
        }
        gl_FragColor=vec4(0.,0.,0.,a*contact.w);
      }`
  });
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.name='Tirana:facade-contact';
  mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.raycast=()=>{};
  return {mesh,bounds};
}

export class FacadeContacts {
  private readonly mounts=new WeakMap<FacadeBay,Contact>();
  private batch?:ReturnType<typeof createBatch>;
  private matrix=new T.Matrix4();
  private used=0;
  constructor(private parent:T.Group){}

  // Run only on creation of a cache entry, while the polygon end points,
  // shared roof height and true offset from the merged wall are known.
  mount=(bay:FacadeBay,offset:number,side:number,below:number,above:number)=>{
    const [x,y,centre,kind]=profiles[bay.model];
    const width=Math.min(x,(side-.012)/(bay.scaleX??1));
    const low=Math.max(centre-y,(.012-below)/(bay.scaleY??1));
    const high=Math.min(centre+y,(above-.012)/(bay.scaleY??1));
    if(width<=0||low>=high)return;
    this.mounts.set(bay,{offset,width,height:(high-low)/2,centre:(high+low)/2,kind});
  };

  include(p:FacadeBay,viewer:{x:number;z:number;y?:number}){
    if(this.used>=capacity)return;
    const dx=viewer.x-p.x,dz=viewer.z-p.z;
    const dy=viewer.y===undefined?0:viewer.y-p.y;
    if(dx*dx+dz*dz+dy*dy>36*36)return;
    const patch=this.mounts.get(p);
    if(!patch)return;
    const nx=Math.sin(p.yaw),nz=Math.cos(p.yaw);
    if(dx*nx+dz*nz<-.5)return;
    if(!this.batch){
      this.batch=createBatch();
      this.parent.add(this.batch.mesh);
    }
    const {offset,width,height,centre,kind}=patch;
    const w=width*(p.scaleX??1),sy=p.scaleY??1,depth=.004-offset;
    this.matrix.set(nz*w,0,nx,p.x+nx*depth,
                    0,sy*height,0,p.y+centre*sy,
                    -nx*w,0,nz,p.z+nz*depth,
                    0,0,0,1);
    this.batch.mesh.setMatrixAt(this.used,this.matrix);
    this.batch.bounds.setXYZW(this.used++,width,height,centre,kind);
  }
  flush(){
    if(!this.batch)return;
    const {mesh,bounds}=this.batch;
    mesh.count=this.used;mesh.visible=this.used>0;
    if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;bounds.needsUpdate=true;}
    this.used=0;
  }
  dispose(){
    if(!this.batch)return;
    const {mesh}=this.batch;
    mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    this.batch=undefined;
  }
}
