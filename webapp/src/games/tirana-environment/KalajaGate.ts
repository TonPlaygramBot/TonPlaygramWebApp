import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {institutionLetters} from '../tirana-city-source/RaisedInstitutionName';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {wallWorldMask} from './perimeterWallCore.mjs';

// OSM node 6419688765 on way 1013420900, viewed from Murat Toptani.
// Model just the exposed portal between the two intersecting walks.
// Local +X points toward the inscription, +Z out onto the promenade.
const x=283.07,z=114.83,yaw=Math.atan2(-5.99,-16.31);
const left=-18.8,right=11.2,radius=3.05,spring=2.48,top=6.35,face=.32;
type MapData=Pick<typeof WORLD,'roads'|'buildings'|'water'>;
type Exclude=(x:number,z:number,pad:number)=>boolean;
type Point=[number,number,number];
const at=(u:number):[number,number]=>[x+Math.cos(yaw)*u,z-Math.sin(yaw)*u];

/** Use the same complete-span clearance checks as perimeter walls. The
 * mapped walking surface passes under the arch, never through a pier. */
function clearSite(world:MapData,excluded?:Exclude){
  if(!world.roads.some(r=>r.walk&&r.a[0]===x&&r.a[1]===z&&r.name==='Kalaja e Tiranës'))return false;
  const clear=wallWorldMask(world);
  if(!clear(at(left),at(-radius),1.08)||!clear(at(radius),at(right),1.08))return false;
  if(excluded)for(let i=0;i<=50;i++){
    if(excluded(...at(left+i*(right-left)/50),1.1))return false;
  }
  // The wall continues as a low exposed foundation to the east. Stop
  // before the round tower that overlaps a retained drive. Fit only
  // the unobstructed part of the mapped bicycle stand (node 10977923732).
  const footing=clear(at(-56),at(left),1.6)&&!excluded?.(...at(-37.4),19.8);
  const rack=clear([273.96,110.35],[277.72,108.97],.75)&&!excluded?.(275.84,109.66,2.6);
  const apron=!excluded?.(280.91,110.45,11.8);
  return {footing,rack,apron};
}

// Single vertex-coloured mesh. The reverse side and the arch soffit are
// visible while walking through the entrance. No new light or texture.
function castleEntrance(parts:{footing:boolean;rack:boolean;apron:boolean}){
  const position:number[]=[],colors:number[]=[];
  const tint=new T.Color();
  function tri(c:number,a:Point,b:Point,d:Point){
    position.push(...a,...b,...d);
    tint.set(c);
    for(let i=0;i<3;i++)colors.push(tint.r,tint.g,tint.b);
  }
  function quad(c:number,a:Point,b:Point,d:Point,e:Point){
    tri(c,a,b,d);tri(c,d,e,a);
  }
  function pane(c:number,a:number,b:number,low:number,high:number,depth:number){
    quad(c,[a,low,depth],[b,low,depth],[b,high,depth],[a,high,depth]);
  }
  function reveal(c:number,u:number,height:number){
    quad(c,[u,0,-face],[u,0,face],[u,height,face],[u,height,-face]);
  }
  const mortar=0x887967,soffit=0x897566;
  const stones=[0xc2ae92,0xd6c9b1,0xd3bfa2,0xbca987,0xbfac99,0xe2d0b1,0xb19e84];
  const pick=(i:number)=>stones[(i*13+Math.floor(i*i*.319))%stones.length];
  for(const depth of [face,-face]){
    pane(mortar,left,-radius,0,top,depth);
    pane(mortar,radius,right,0,top,depth);
  }
  reveal(soffit,left,top);reveal(soffit,right,top);
  reveal(soffit,-radius,spring);reveal(soffit,radius,spring);
  quad(0xd4c9b0,[left,top,face],[right,top,face],[right,top,-face],[left,top,-face]);

  // Individual tapered voussoirs follow the true opening around the
  // full thickness of the wall. The pedestrian clearance is 6.1 m.
  const arch=(a:number,r:number,d:number):Point=>[Math.cos(a)*r,spring+Math.sin(a)*r,d];
  const count=23;
  for(let i=0;i<count;i++){
    const a=i*Math.PI/count,b=(i+1)*Math.PI/count;
    for(const depth of [face,-face]){
      const u=arch(a,radius,depth),v=arch(b,radius,depth);
      quad(mortar,u,[u[0],top,depth],[v[0],top,depth],v);
      const outer=i===11?radius+.47:radius+.35,d=depth*1.21;
      quad(pick(i),arch(a+.003,radius,d),arch(a+.003,outer,d),
        arch(b-.003,outer,d),arch(b-.003,radius,d));
    }
    quad(soffit,arch(a,radius,-.39),arch(a,radius,.39),arch(b,radius,.39),arch(b,radius,-.39));
  }
  // Vary the joint offsets and relief within each limestone course. Keep
  // a full stone block away from the void when a row crosses the spring.
  for(let j=0;j<16;j++){
    const low=j*top/16,high=(j+1)*top/16;
    const inset=Math.sqrt(Math.max(0,(radius+.30)**2-Math.max(0,low-spring)**2));
    const spans=inset?[[left,-inset],[inset,right]]:[[left,right]];
    for(const [start,end] of spans){
      let l=start;
      for(let i=0;l<end;i++){
        const seed=j*91+i;
        let r=l+(i===0&&j%2?.32:.55)+(seed*23%13)*.018;
        if(r>end-.24)r=end;
        const d=face+.012+(seed*17%5)*.004;
        const c=pick(seed);
        pane(c,l+.009,r-.009,low+.009,high-.009,d);
        pane(c,l+.009,r-.009,low+.009,high-.009,-d);
        l=r;
      }
    }
    for(const side of [-1,1]){
      if(low>=spring)continue;
      for(const depth of [.39,-.39]){
        pane(pick(j),side*radius,side*(radius+.35),low+.01,Math.min(spring,high)-.01,depth);
      }
    }
  }

  // Recessed arched window and folded wooden shutters to the left of the gate.
  const windowX=-8.8,base=1.24;
  for(let i=0;i<26;i++){
    const u=i/13-1;
    const h=2.24+1.88*Math.sqrt(1-u*u);
    const l=windowX+u*2;
    pane(0x253338,l,l+.16,base,h,.363);
    pane(0x1d1915,l,l+.028,base,h,.38);
    if(i%4===0)pane(0x181713,l,l+.057,base,h,.39);
    const offset=2.09+i*.072;
    for(const sign of [-1,1]){
      pane(i%2?0x743a24:0x693321,windowX+sign*offset,windowX+sign*(offset+.068),base,
        2.24+1.89*Math.sqrt(1-(i/26)**2),.41);
    }
  }
  pane(0x2e251e,windowX-2,windowX+2,2.17,2.24,.399);
  pane(0xceb698,windowX-2.11,windowX+2.11,base-.13,base,.43);

  // Raised two-line weathered metal lettering using the existing local font.
  for(const [line,y] of [['KALAJA E TIRANËS',4.02],['FAMILJA TOPTANI',3.34]] as const){
    const g=institutionLetters(line,.079),size=g.boundingBox!.getSize(new T.Vector3());
    g.scale(6.05/size.x,.515/size.y,1).translate(7.8,y,.403);
    const p=g.getAttribute('position');
    for(let i=0;i<p.count;i++){
      position.push(p.getX(i),p.getY(i),p.getZ(i));
      tint.set(p.getZ(i)>.47?0x713622:0x4d291d);
      colors.push(tint.r,tint.g,tint.b);
    }
    g.dispose();
    pane(0x503121,4.69,10.91,y-.276,y-.242,.39);
  }
  // Slatted triangular crest next to the lettering.
  for(let i=0;i<6;i++){
    const half=.57-i*.092;
    pane(0x713622,4.04-half,4.04+half,4.15-i*.163,4.22-i*.163,.42);
  }
  if(parts.footing){
    // Keep the remnant below seat height as seen east of the shutters.
    const a=-56;
    for(const d of [-.68,.68])pane(mortar,a,left,0,.425,d);
    quad(mortar,[a,.425,.68],[left,.425,.68],[left,.425,-.68],[a,.425,-.68]);
    for(let i=0;i<62;i++){
      const l=a+i*.6,r=l+.587;
      const h=.44+(i*5%7)*.008;
      quad(pick(i),[l,h,.68],[r,h,.68],[r,h,-.68],[l,h,-.68]);
      for(const d of [-.68,.68]){
        pane(pick(i+2),l,r,0,h,d*1.018);
      }
    }
    quad(mortar,[a,0,-.68],[a,0,.68],[a,.425,.68],[a,.425,-.68]);
  }
  if(parts.apron){
    // A shallow paving bed below PATH_LEVEL. The real path always draws
    // on top and no height or navigation data changes.
    const flag=(c:number,u:number,v:number,w:number,d:number,y:number)=>{
      quad(c,[u,y,v+d],[u+w,y,v+d],[u+w,y,v],[u,y,v]);
    };
    flag(0x877e70,-9,0,19.6,10.5,.048);
    for(let i=0;i<28;i++){
      const u=-9+i*.7;
      for(let j=0;j<15;j++){
        const c=j%4===1?0x928b7d:0xa59b8b;
        flag(c,u+.009,j*.70,.681,.68,.063);
      }
    }
    for(let i=0;i<3;i++)flag(0xd2cab8,-9,1.12+.81*i,19.6,.098,.069);
  }
  if(parts.rack){
    // A representative set of five loops on the photographed rack line.
    const green=0x345648;
    const tube=(a:Point,b:Point)=>{
      for(const sign of [-1,1]){
        const end=(p:Point,side:number):Point=>[p[0]+side*.019,p[1],p[2]+sign*side*.018];
        quad(green,end(a,-1),end(b,-1),end(b,1),end(a,1));
      }
    };
    for(let i=0;i<5;i++){
      const u=3.1+i*.758,v=7.35;
      const loop=(a:number):Point=>[u+.315*Math.cos(a),.465+.315*Math.sin(a),v];
      for(let k=0;k<10;k++)tube(loop(Math.PI*k/10),loop(Math.PI*(k+1)/10));
      tube([u+.315,0,v],loop(0));
      tube([u-.315,0,v],loop(Math.PI));
    }
    pane(green,2.76,6.49,.12,.166,7.35);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86}));
  mesh.name='Kalaja e Tiranës · Murat Toptani';
  mesh.position.set(x,groundHeight(x,z),z);
  mesh.rotation.y=yaw;
  mesh.receiveShadow=true;
  return mesh;
}

export class KalajaGate {
  private model?:ReturnType<typeof castleEntrance>;
  private allowed?:ReturnType<typeof clearSite>;
  constructor(private world:MapData,private excluded?:Exclude){}
  update(group:T.Group,cx:number,cz:number,radius:number){
    const d2=(cx-x)**2+(cz-z)**2;
    if(d2>radius*radius){
      if(this.model)this.model.visible=false;
      return;
    }
    this.allowed??=clearSite(this.world,this.excluded);
    if(!this.allowed)return;
    if(!this.model){
      this.model=castleEntrance(this.allowed);
      group.add(this.model);
    }
    this.model.visible=true;
  }
  dispose(){
    this.model?.removeFromParent();
    this.model?.geometry.dispose();
    this.model?.material.dispose();
    this.model=undefined;
  }
}
