import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Source frame of the shared map. © OpenStreetMap contributors, ODbL.
// way 1227869701, approach 1227869702. The fittings are original scenery.
export const TOWN_HALL_2='node/10950616148';
export const entrance={x:957.85,z:187.93,yaw:.0207};
export const gate={x:958,z:192.85}; // 11386381421
export const atm={x:953.44,z:193.85}; // 11386381422
const rack={x:937.77,z:200.64}; // 12479397199
type Exclusion=(x:number,z:number,r:number)=>boolean;
export function districtTwoSites(blocked?:Exclusion|null){
  return {hall:!blocked?.(959.5,191.2,11.8),rack:!blocked?.(rack.x,rack.z,1.6)};
}

function signage(){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.fillStyle='#13324a';ctx.fillRect(0,0,1024,512);
  ctx.textAlign='center';
  const text=(s:string,x:number,y:number,h:number,w:number,fill='#fff')=>{
    ctx.fillStyle=fill;ctx.font='bold '+h+'px sans-serif';ctx.fillText(s,x,y,w);
  };
  ctx.fillStyle='#bc2630';ctx.fillRect(10,8,106,112);
  text('02',63,90,70,95);
  text('B A S H K I A    T I R A N Ë',569,43,29,844,'#e2c492');
  text('NJËSIA ADMINISTRATIVE NR. 2',569,100,54,870);
  text('NJOFTIME',256,182,44,450);
  ctx.fillStyle='#546677';ctx.fillRect(0,201,512,311);
  for(let i=0;i<4;i++){
    const x=i*121+20,y=217+(i%2)*45;
    ctx.fillStyle='#faf7e6';ctx.fillRect(x,y,107,199);
    ctx.fillStyle='#ac2f38';ctx.fillRect(x+18,y+16,70,8);
    ctx.fillStyle='#495e70';
    for(let j=0;j<11;j++)ctx.fillRect(x+11,y+42+j*11,j%5===4?39:83,4);
  }
  ctx.fillStyle='#147669';ctx.fillRect(514,130,510,170);
  text('ATM',765,259,122,453);
  text('HYRJE',766,437,93,450);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

/** One vertex-colour batch and one label atlas for the entire forecourt. */
export function buildDistrictTwo(sites:ReturnType<typeof districtTwoSites>){
  const root=new T.Group();root.name='Njësia 2 · Petro Nini Luarasi';
  root.userData.visualOnly=true;
  const solid:T.BufferGeometry[]=[],labels:T.BufferGeometry[]=[];
  const ink=0x283b47, trim=0xe8e5db, stone=0xbebbb1, metal=0x707e85;
  const m=new T.Matrix4(),p=new T.Vector3(),c=new T.Color();
  function frame(x:number,z:number,yaw:number){
    m.makeRotationY(yaw).setPosition(x,0,z);
  }
  function add(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    const geo=new T.BoxGeometry(w,h,d).translate(x,y,z).applyMatrix4(m);
    const a=new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    c.setHex(color);
    for(let i=0;i<a.count;i++)a.setXYZ(i,c.r,c.g,c.b);
    geo.setAttribute('color',a);solid.push(geo);
  }
  function sign(x:number,y:number,z:number,w:number,h:number,u:number,v:number,du:number,dv:number){
    const g=new T.PlaneGeometry(w,h).translate(x,y,z).applyMatrix4(m);
    const uv=g.attributes.uv;
    for(let i=0;i<4;i++)uv.setXY(i,(u+uv.getX(i)*du)/1024,1-(v+(1-uv.getY(i))*dv)/512);
    labels.push(g);
  }
  if(sites.hall){
    frame(entrance.x,entrance.z,entrance.yaw);
    // The GLB includes a barred window at this bay. Cover its sill and bars
    // with an opaque back, leaving the other original windows untouched.
    add(-.74,1.6,.21,4.43,3.04,.57,stone);
    add(-.74,1.48,.51,4.21,2.54,.06,ink);
    for(const [x,w] of [[-2.06,1.37],[-.968,.65],[-.292,.65],[.68,1.2]]){
      add(x,1.53,.55,w-.046,2.23,.05,0x30546b);
      add(x,2.375,.58,w-.046,.49,.015,0x5b7f8e);
      add(x,2.115,.59,w-.04,.046,.035,metal);
      add(x,.45,.59,w-.04,.141,.035,metal);
      add(x,1.42,.59,w-.04,.07,.015,trim);
    }
    for(const x of [-.51,-.75]){
      for(const y of [1,1.35])add(x,y,.65,.033,.03,.12,trim);
      add(x,1.175,.71,.034,.38,.035,trim);
    }
    add(-.63,.235,.74,1.64,.11,1.06,stone);
    add(-.63,.297,.88,1.29,.02,.55,ink);
    add(-2.06,1.59,.613,1.28,1,.091,trim);
    sign(-2.06,1.59,.661,1.19,.9,1,129,508,381);
    sign(.68,1.73,.582,.51,.21,516,309,505,200);
    add(-.74,2.79,.69,4.72,.12,1.46,ink);
    add(-.74,3.1,.645,4.62,.56,.21,trim);
    sign(-.74,3.1,.753,4.55,.5,1,1,1022,126);
    add(-.74,2.815,1.411,4.74,.072,.037,0xb32831);
    for(const x of [-2.86,1.38]){
      add(x,1.47,.599,.14,2.54,.23,trim);
      add(x,1.82,.75,.115,.31,.081,ink);
      add(x,1.82,.8,.097,.24,.034,0xffdfa6);
    }
    for(const x of [-7.88,12.85]){
      add(x,3.42,.14,.113,6.8,.11,metal);
      for(const y of [.59,3.28,6.64])add(x,y,.16,.149,.058,.14,ink);
    }
    // Aim along the mapped path towards the road, not across the existing bench.
    frame(gate.x,gate.z,-.031);
    for(let i=0;i<11;i++)for(let j=0;j<5;j++){
      add((j-2)*.394,.135,-4.33+i*.394,.387,.135,.386,[0xc8c2b7,0xbdb7ac,0xc4c1bc][(i+2*j)%3]);
    }
    frame(gate.x,gate.z,.304);
    for(const x of [-1.22,1.22]){
      add(x,.737,0,.29,1.25,.29,stone);
      add(x,1.398,0,.38,.09,.38,trim);
      add(x,1.524,0,.18,.16,.18,ink);
      add(x,1.52,.092,.144,.1,.01,0xffebbe);
    }
    add(4.15,.192,0,5.62,.27,.2,stone);
    for(const y of [.39,.99])add(4.15,y,0,5.62,.043,.065,ink);
    for(let i=0;i<36;i++)add(1.44+i*.155,.694,0,.026,.77,.026,ink);
    for(const x of [1.4,4.15,6.94])add(x,.687,0,.066,.938,.066,ink);
    for(const x of [2.53,4.53,6.53]){
      add(x,.273,-.566,1.39,.36,.545,0x9a5338);
      add(x,.433,-.566,1.49,.09,.62,0xd4a57f);
      for(let i=0;i<7;i++){
        const y=.515+.076*Math.sin(i*9+x);
        add(x-.568+i*.189,y,-.56,.248,.242,.396,i%2?0x406a3c:0x688948);
        add(x-.568+i*.189,y+.138,-.423,.111,.074,.105,i%3?0xcf3039:0xffe198);
      }
    }
    frame(atm.x,atm.z,.304);
    add(0,1,-.18,1.01,1.98,.61,ink);
    add(0,2.04,-.025,1.13,.105,.96,metal);
    add(0,1.841,.143,.97,.326,.042,ink);
    sign(0,1.841,.169,.93,.3,516,132,506,164);
    add(0,1.12,.15,.791,1.04,.069,metal);
    add(0,1.342,.19,.525,.351,.034,ink);
    add(0,1.342,.21,.424,.263,.012,0x8ebfce);
    add(0,.999,.25,.706,.061,.24,stone);
    add(0,.828,.202,.434,.071,.066,ink);
    for(const x of [-.45,.45])add(x,1.197,.234,.094,1.57,.254,0x147669);
  }
  if(sites.rack){
    frame(rack.x,rack.z,.31);
    for(let i=-1;i<=1;i++){
      for(const z of [-.35,.35]){
        add(.65*i,.54,z,.054,.799,.054,metal);
        add(.65*i,.17,z,.16,.04,.13,ink);
      }
      add(.65*i,.947,0,.054,.054,.749,metal);
    }
  }
  function batch(list:T.BufferGeometry[],mat:T.MeshStandardMaterial){
    const geo=mergeGeometries(list,false)!;
    list.forEach(g=>g.dispose());
    // Localise vertices for adapters that translate the shared city origin.
    geo.computeBoundingBox();geo.boundingBox!.getCenter(p);geo.translate(-p.x,-p.y,-p.z);
    const mesh=new T.Mesh(geo,mat);mesh.position.copy(p);root.add(mesh);
  }
  if(solid.length)batch(solid,new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
  if(labels.length)batch(labels,new T.MeshStandardMaterial({map:signage()??null,roughness:.64}));
  return root;
}
