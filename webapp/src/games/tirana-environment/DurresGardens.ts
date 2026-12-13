import * as T from 'three';
import { GardenJets, GardenSurface } from '../tirana-landmarks/UrbanJunctionDetails';
import { DURRES_GARDENS, JASHARI } from './durresGardens.mjs';

type Blocked = (x:number, z:number, radius:number) => boolean;
type Garden = typeof DURRES_GARDENS[number];

/** Mixed perennial clusters. The outline, blades and low flower heads use the
 * same static vertex-colour batch. No individual plants are scene objects. */
function scatter(batch:GardenSurface,x:number,z:number,r:number) {
  const phase=x*.51+z*.121;
  for(let i=0;i<14;i++) {
    const a=i*2*Math.PI/14, b=(i+1)*2*Math.PI/14;
    const u=r*(.89+.09*Math.sin(a*3+phase)), v=r*(.89+.09*Math.sin(b*3+phase));
    batch.triangle([x+u*Math.cos(a),.112,z+u*Math.sin(a)],
      [x+v*Math.cos(b),.112,z+v*Math.sin(b)],[x,.245,z],0x42602b,0x779145);
  }
  for(let i=0;i<14;i++) {
    const u=i*2.399963+phase,d=r*.71*Math.sqrt(i/14),px=x+d*Math.cos(u),pz=z+d*Math.sin(u);
    const scale=Math.min(1,r*.56), h=.23+.21*scale+.08*Math.sin(i*1.7+phase);
    for(let k=0;k<5;k++) {
      const angle=u+k*2.4,dx=Math.cos(angle)*scale,dz=Math.sin(angle)*scale;
      batch.triangle([px-.136*dz,.15,pz+.136*dx],[px+.136*dz,.15,pz-.136*dx],
        [px+.41*dx,h-.06*(k%2),pz+.41*dz],0x355432, k%2 ? 0xa9bf5a : 0x70a157);
    }
    if (i%3===0) batch.triangle([px-.121*scale,h,pz],[px+.111*scale,h,pz-.049],
      [px,h+.091*scale,pz+.073],i%2 ? 0xe49a56 : 0xeba995,0xffdda8);
  }
}

/** The survey shows a 14-sided basin in Sheshi Adem Jashari. Keep the
 * centre open around the recorded artwork. Jets are a visual estimate. */
function pond(zone:T.Group) {
  const {x,z,pond:ring,memorial} = JASHARI;
  const stone=new GardenSurface(),water=new GardenSurface();
  const at=(i:number,h:number,k=1):[number,number,number]=>{
    const p=ring[i%ring.length]; return [(p[0]-x)*k,h,(p[1]-z)*k];
  };
  for(let i=0;i<ring.length;i++) {
    stone.face(at(i,.015),at(i+1,.015),at(i+1,.55),at(i,.55),0x887a67);
    stone.face(at(i,.55),at(i+1,.55),at(i+1,.55,.928),at(i,.55,.928), i%2 ? 0xcebfaa : 0xbaae97);
    stone.face(at(i,.55,.928),at(i+1,.55,.928),at(i+1,.425,.928),at(i,.425,.928),0x807666);
    water.triangle(at(i,.426,.928),at(i+1,.426,.928),[0,.426,0],0x548e86,0x285f66);
  }
  // A low stone pad reserves the memorial point without copying the sculpture.
  const mx=memorial[0]-x,mz=memorial[1]-z;
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    const sx=mx+.48*Math.cos(a),sz=mz+.48*Math.sin(a),ex=mx+.48*Math.cos(b),ez=mz+.48*Math.sin(b);
    stone.face([sx,.415,sz],[ex,.415,ez],[ex,.62,ez],[sx,.62,sz],0x968b78);
    stone.triangle([sx,.62,sz],[ex,.62,ez],[mx,.62,mz],0xc3b797);
  }
  const jets=new GardenJets(10,4.55,.426,.045);
  zone.add(stone.build('Sheshi Adem Jashari:coping'),water.build('Sheshi Adem Jashari:water',.22),jets.mesh);
  return jets;
}

export class DurresGardens {
  readonly group=new T.Group();
  private sites=new Map<Garden,T.Group>();
  private jets?:GardenJets;
  private water?:T.Group;
  private dead=false;

  constructor(private blocked?:Blocked) {
    this.group.name='Tirana:Rruga e Durrësit gardens';
    if (!blocked?.(JASHARI.x,JASHARI.z,5.2)) {
      this.water=new T.Group();
      this.water.name='Sheshi Adem Jashari · mapped basin';
      this.water.position.set(JASHARI.x,0,JASHARI.z);
      this.water.userData={source:JASHARI.id,design:'estimated materials and jets'};
      this.group.add(this.water);
    }
  }

  private build(site:Garden) {
    const mesh=new GardenSurface(), [cx,cz]=site.center;
    const group=new T.Group();
    group.name='Durrësit:low planting';
    group.position.set(cx,0,cz);
    let count=0;
    for (const [,rows] of site.plots) for (const [x,z,r] of rows) {
      if (this.blocked?.(x,z,r+.1)) continue;
      scatter(mesh,x-cx,z-cz,r);
      count++;
    }
    if (count) group.add(mesh.build('Durrësit:perennials'));
    this.group.add(group);
    this.sites.set(site,group);
    return group;
  }

  update(seconds:number,viewer:{x:number;z:number},battery=false) {
    if(this.dead)return;
    if(this.water) {
      const d=Math.hypot(viewer.x-JASHARI.x,viewer.z-JASHARI.z);
      this.water.visible=d<(battery?132:256);
      if (this.water.visible && !this.jets) this.jets=pond(this.water);
      this.jets?.update(seconds,d,battery);
    }
    for (const site of DURRES_GARDENS) {
      const [x,z]=site.center;
      const near=Math.hypot(viewer.x-x,viewer.z-z)<(battery?137:222);
      const zone=this.sites.get(site)??(near?this.build(site):undefined);
      if(zone)zone.visible=near;
    }
  }

  dispose() {
    if(this.dead)return;
    this.dead=true;
    this.group.traverse(o=>{
      if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose();}
    });
    this.sites.clear();
    this.group.clear();
    this.group.removeFromParent();
    this.jets=undefined;this.water=undefined;
  }
}
