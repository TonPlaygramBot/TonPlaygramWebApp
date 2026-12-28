import * as T from 'three';
import {hotelRibbonFinish} from './SquareFinish';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {Exterior,face} from './CentralArchitecture';
import {facadeEdges} from './sourceCore.mjs';

import {INTERNATIONAL_HOTEL_ROOF,INTERNATIONAL_HOTEL_LANDING,INTERNATIONAL_HOTEL_PODIUM,INTERNATIONAL_HOTEL_ROOM_LEVELS,internationalHotelTower} from './internationalHotelVolumes.mjs';

const stone=0xece2cf, slab=0xd7cbbb, roof=0x9e9786, frame=0x314952, glass=0x42667c, glassSide=0x4c6f82, dark=0x263440, gold=0x886132;
type Add=(key:string,mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>)=>void;

export function internationalHotelExterior(p:number[][],add:Add,weather?:StreetGlassWeather){
  const plan=internationalHotelTower(p);if(!plan)return;
  const {ring,south,centre}=plan;
  // Keep the one existing footprint; only follow the two visible volumes above it.
  const streams=new Map<number,T.BufferGeometry[]>();
  const put=(color:number,input:T.BufferGeometry)=>{
    const g=input.index?input.toNonIndexed():input;
    if(g!==input)input.dispose();
    const stack=streams.get(color);if(stack)stack.push(g);else streams.set(color,[g]);
  };
  const solid=(poly:number[][],base:number,top:number,c:number)=>{
    const shape=new T.Shape(poly.map(q=>new T.Vector2(q[0],-q[1])));
    put(c,new T.ExtrudeGeometry(shape,{depth:top-base,steps:1,bevelEnabled:false})
      .rotateX(-Math.PI/2).translate(0,base,0));
  };
  solid(p,0,INTERNATIONAL_HOTEL_PODIUM,slab);
  solid(ring,INTERNATIONAL_HOTEL_PODIUM-.04,INTERNATIONAL_HOTEL_ROOF,stone);
  solid(ring,INTERNATIONAL_HOTEL_ROOF-.03,INTERNATIONAL_HOTEL_LANDING,roof);

  const o=new Exterior();
  for(const e of facadeEdges(ring)){
    const f=face(e),southSide=e.nz>.9,w=e.length;
    const first=12.45,last=54.22,pitch=(last-first)/INTERNATIONAL_HOTEL_ROOM_LEVELS;
    const panes=Math.round(w/(w>26?1.63:1.75));
    for(let i=0;i<INTERNATIONAL_HOTEL_ROOM_LEVELS;i++){
      const y=first+(i+.52)*pitch, h=1.95;
      o.pane(f,southSide?glass:glassSide,0,y,w-.18,h,.025);
      for(let j=1;j<panes;j++)o.pane(f,frame,(j/panes-.5)*(w-.18),y,.038,h,.032);
      o.ledge(f,stone,0,y-h*.53,w+.075,.12,.10,.008);
    }
    o.ledge(f,stone,0,55.82,w+.15,.43,.17,-.025);
    if(southSide){
      // The sign is backed by a pale panel, not a floating HUD label.
      o.ledge(f,stone,0,56.93,21.1,1.54,.36,.06);
      if(weather){
        // Four stars on the 2015 sign. Stay on the parapet, well clear of the landing.
        for(const centre of [-4.5,-1.5,1.5,4.5]){
          const at=(i:number)=>{
            const angle=i*Math.PI/5,r=i%2?.219:.53;
            return f(centre+Math.sin(angle)*r,58.21+Math.cos(angle)*r,.195);
          };
          for(let i=0;i<10;i++)o.triangle(gold,f(centre,58.21,.195),at(i+1),at(i));
          o.pane(f,frame,centre,57.94,.045,.49,.15);
        }
      }
      if(typeof document!=='undefined'){
        const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=82;
        const ctx=canvas.getContext('2d');
        if(ctx){
          ctx.font='bold 53px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillStyle='#65431f';ctx.fillText('TIRANA INTERNATIONAL HOTEL',512,44,998);
          const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
          const label=new T.Mesh(new T.PlaneGeometry(20.5,1.34),
            new T.MeshStandardMaterial({name:'Tirana 27: hotel lettering',map,transparent:true,depthWrite:false,roughness:1}));
          label.rotation.y=Math.atan2(e.nx,e.nz);
          label.position.set(e.x+e.nx*.368,56.93,e.z+e.nz*.368);
          label.name='tirana-international-lettering';add(label.name,label);
        }
      }
    }
  }
  for(const e of facadeEdges(p)){
    if(e.length<3)continue;
    const front=e.x===south.x&&e.z===south.z;
    const f=face(e),wide=front||e.nz>.9||e.nx<-.94;
    const w=e.length-.18,bays=Math.max(1,Math.round(w/3.0));
    for(const [y,h] of [[2.68,3.16],[7.0,2.62],[10.0,1.35]]){
      const lobby=front&&weather&&y===2.68;
      if(lobby){
        // Six bays match export_career_square.py. Cut the ribbon instead of
        // stacking a second face on it. All tiles share the 27 mm plane, behind
        // the near GLB's opaque backing (56 mm). Reuse existing colour batches.
        const half=4.425, jamb=4.026;
        for(const side of [-1,1]){
          const width=w/2-half;
          o.pane(f,glassSide,side*(half+width/2),y,width,h,.027);
          o.pane(f,slab,side*(half+jamb)/2,2.02,half-jamb,3.7,.027);
        }
        o.pane(f,slab,0,4.065,2*half,.39,.027);
        o.pane(f,stone,0,.2175,2*jamb,.095,.027);
        o.pane(f,stone,0,2.93,2*jamb,.08,.027);
        for(const [mid,height] of [[1.5775,2.625],[3.42,.9]]){
          for(let i=-3;i<=3;i++){
            o.pane(f,stone,i*1.33,mid,.072,height,.027);
            if(i<3)o.pane(f,dark,(i+.5)*1.33,mid,1.258,height,.027);
          }
        }
      }else o.pane(f,y>9?dark:glassSide,0,y,w,h,.027);
      for(let j=1;j<bays;j++){
        const u=(j/bays-.5)*w;
        if(!lobby||Math.abs(u)>4.485)o.pane(f,frame,u,y,.12,h,.043);
      }
    }
    o.ledge(f,stone,0,11.5,w+.14,.48,wide?.82:.19,.01);
    o.ledge(f,slab,0,8.72,w+.16,.39,wide?.61:.12,.01);
    if(front){
      o.ledge(f,stone,0,4.76,15.3,.48,2.24,.09);
      o.ledge(f,gold,0,4.8,13.9,.13,2.28,2.23);
      for(const u of [-6.4,6.4])o.ledge(f,slab,u,2.13,.65,4.26,1.65,.94);
    }
  }
  o.finish(put);
  for(const [color,parts] of streams){
    const floats=parts.reduce((sum,g)=>sum+g.getAttribute('position').count*3,0);
    const pos=new Float32Array(floats),normal=new Float32Array(floats);
    let i=0;
    for(const g of parts){
      const v=g.getAttribute('position').array;pos.set(v,i);normal.set(g.getAttribute('normal').array,i);
      i+=v.length;g.dispose();
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));
    const glazing=color===glass||color===glassSide;
    const m=new T.MeshStandardMaterial({color,roughness:glazing?.26:.82,metalness:glazing?.13:0});
    m.userData.internationalHotelGlazing=glazing;
    if(weather && glazing)hotelRibbonFinish(g,m,weather);
    if(weather && (color===frame||color===gold)){
      m.metalness=.57;m.roughness=.36;
      if(color===gold)m.color.setHex(0xd0a045);
    }
    const mesh=new T.Mesh(g,m);mesh.castShadow=!glazing;mesh.receiveShadow=true;
    mesh.name='tirana-international-'+color.toString(16);add(mesh.name,mesh);
  }
  return centre;
}
