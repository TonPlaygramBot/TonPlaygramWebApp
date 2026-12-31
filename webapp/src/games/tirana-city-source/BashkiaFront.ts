import * as T from 'three';
import {CLASSICAL_WINDOW_PANE} from './CivicBuildingDetails';
import {Exterior,face,type Face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';

// Sebleouf, 2018 (reference only): dark decorative iron with warm medallion rims.
export const BASHKIA_DECORATIVE_IRON = 0x25211d;
export const BASHKIA_BRASS = 0xb79043;

const glass=0x28434a, green=0x2d503e, louvre=0x536945, brick=0xa44a36, gold=BASHKIA_BRASS, shade=0x826555;

// West elevation, Sebleouf, 21 September 2018. Bake only the sheltered
// edges, leaving sun direction and cast shadows to the city lighting.
// Called on the finished, non-indexed Exterior batch after the UV merge.
export function bakeBashkiaRelief(g:T.BufferGeometry,color:number,trim:number){
  if(color!==louvre && color!==trim)return false;
  const {position,normal}=g.attributes;
  const tint=new Uint8Array(position.count*3).fill(255);
  // Exterior.quad emits A B C, C D A. The exposed edge is A-B on a
  // sloping blade or ledge top, C-D on the underside of the same ledge.
  for(let i=0;i<position.count;){
    const up=normal.getY(i);
    const blade=color===louvre && up>.2 && up<.8;
    if(blade || (color===trim && Math.abs(up)>.999)){
      for(let j=0;j<6;j++){
        const first=j<2||j===5;
        const exposed=up>0?first:!first;
        const light=exposed?255:blade?58:up>0?146:80;
        const k=(i+j)*3;
        tint[k]=blade?light*.78:light;
        tint[k+1]=light;
        tint[k+2]=blade?Math.min(255,light*1.16):light;
      }
      i+=6;
    }else{
      i+=3;
    }
  }
  // The trim and painted blades have no maps. Replace Exterior's unused
  // zero UV pairs with a smaller normalized RGB attribute.
  g.deleteAttribute('uv');
  g.setAttribute('color',new T.BufferAttribute(tint,3,true));
  return true;
}

// The archived 2018 exterior shows shuttered bays, gables at the lower
// windows, round ornaments at attic level and a separate curved brick bay.
// Heights below are proportions of the retained 9.6 m game shell.
export function bashkiaFront(p:ReferenceProfile,edges:FacadeEdge[],anchor:FacadeEdge,u:number,
    height:number,add:(color:number,geometry:T.BufferGeometry)=>void,shutterRelief=false){
  const o=new Exterior(),trim=p.trim;
  const local=(e:FacadeEdge):Face=>{
    const f=face(e);
    return (x,y,out)=>f(x,y*height/9.6,out);
  };
  const front=edges.reduce((a,b)=>a.length>b.length?a:b);
  const ax=anchor.a[0]+anchor.ux*u,az=anchor.a[1]+anchor.uz*u;
  function pediment(f:Face,x:number,y:number,r:number,d:number){
    for(const [scale,tone,dy] of [[1,trim,0],[.86,shade,.04],[.74,trim,.074]]){
      const w=scale*r,k=d+dy;
      o.triangle(tone,f(x-w,y,k),f(x+w,y,k),f(x,y+w*.54,k));
    }
    o.ledge(f,trim,x,y,r*2,.095,d+.08,d-.11);
  }
  function medallion(f:Face,x:number,y:number,r:number,depth:number,rim=trim,centre=gold){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=a+Math.PI/6;
      const at=(t:number,q:number,d:number)=>f(x+Math.cos(t)*q,y+Math.sin(t)*q,d);
      o.quad(rim,at(a,r,depth),at(b,r,depth),at(b,r*.76,depth+.04),at(a,r*.76,depth+.04));
      // Four diagonal brass spokes on the iron door rosettes. Reassign
      // existing fan sectors so nothing sits over the panel or z-fights.
      const spoke=shutterRelief && rim===gold && i%3===1;
      o.triangle(spoke?gold:centre,f(x,y,depth+.13),at(a,r*.76,depth+.04),at(b,r*.76,depth+.04));
    }
  }
  // Sebleouf's west elevation, 21 Sep 2018. The painted leaves have separate
  // fields of louvres and cross rails. Tilt each slat instead of adding a
  // solid box per blade. The opaque back stays visible from below the sill.
  function recessedWindow(f:Face,x:number,y:number,h:number,w:number,closed:boolean){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
    const glassDepth=.101,rim=.176;
    o.pane(f,glass,x,y,w,h,glassDepth);
    o.pane(f,louvre,x,y,.053,h,.124);
    o.pane(f,green,x,y+h*.16,w,.059,.133);
    // The glass fills just the back of the opening. Four reveals point
    // inward and meet the stone surround without a solid wall over the pane.
    o.quad(shade,f(l,t,glassDepth),f(r,t,glassDepth),f(r,t,rim),f(l,t,rim));
    // The ledge already supplies the fourth (bottom) reveal.
    o.quad(trim,f(l-.11,t+.125,rim),f(r+.11,t+.125,rim),
      f(r+.11,t+.125,.081),f(l-.11,t+.125,.081));
    o.pane(f,trim,x,t+.0625,w+.22,.125,rim);
    o.ledge(f,trim,x,b-.0625,w+.33,.125,.289,.081);
    for(const side of [-1,1]){
      const u=x+side*w/2;
      o.pane(f,trim,u+side*.055,y,.11,h,rim);
      const z0=side<0?rim:glassDepth,z1=side<0?glassDepth:rim;
      o.quad(trim,f(u,b,z0),f(u,b,z1),f(u,t,z1),f(u,t,z0));
      const outer=u+side*.11,a=side<0?.081:rim,c=side<0?rim:.081;
      o.quad(trim,f(outer,b,a),f(outer,b,c),f(outer,t+.125,c),f(outer,t+.125,a));
      const sw=closed?w*.49:.43,sx=x+side*(closed?w*.249:w/2+.26);
      o.ledge(f,green,sx,y,sw,h-.008,.204,closed?rim:.081);
      const fields=Math.max(1,Math.round(h/.72));
      const fieldH=(h-.062)/fields;
      const rows=Math.max(2,Math.round(fieldH/.099));
      const step=(fieldH-.052)/rows;
      for(let j=0;j<fields;j++){
        const mid=b+.031+(j+.5)*fieldH;
        const half=sw/2-.042;
        for(let k=0;k<rows;k++){
          const top=mid+(k+1-rows/2)*step,low=top-.82*step;
          o.quad(louvre,f(sx-half,low,.233),f(sx+half,low,.233),
            f(sx+half,top,.204),f(sx-half,top,.204));
        }
      }
    }
  }
  function window(f:Face,x:number,y:number,h:number,w:number,closed:boolean,detailed:boolean){
    if(shutterRelief&&detailed)return recessedWindow(f,x,y,h,w,closed);
    o.pane(f,trim,x,y,w+.22,h+.25,.127);
    o.pane(f,glass,x,y,w,h,.146);
    o.pane(f,louvre,x,y,.053,h,.172);
    o.pane(f,green,x,y+h*.16,w,.059,.167);
    if(detailed)o.ledge(f,trim,x,y-h/2-.082,w+.33,.109,.289,.086);
    for(const side of [-1,1]){
      const sw=closed ? w*.48 : .43;
      const sx=x+side*(closed ? w*.249 : w/2+.26);
      o.pane(f,green,sx,y,sw,h,.19);
      if(!detailed)continue;
      o.pane(f,louvre,sx,y,sw-.061,h-.08,.202);
      const rows=Math.floor(h/.103);
      for(let j=0;j<rows;j++)o.pane(f,green,sx,y+h*((j+.5)/rows-.5),sw-.093,.04,.215);
    }
  }
  for(const e of edges){
    const f=local(e),w=e.length;
    // Keep short returns in the footprint. The cornices continue across
    // the corner in small straight spans, never along a shortcut chord.
    o.pane(f,trim,0,.793,w+.012,1.51,.054);
    o.ledge(f,trim,0,1.58,w+.026,.129,.153);
    o.ledge(f,trim,0,9.38,w+.08,.31,.245);
    o.ledge(f,shade,0,9.566,w+.09,.065,.269);
    o.ledge(f,trim,0,9.132,w+.049,.087,.173);
    if(e!==front && Math.hypot(e.x-ax,e.z-az)<5.76 && w<2){
      o.pane(f,brick,0,5.02,w+.031,6.79,.033);
      // Career's fired brick already includes a filtered running bond at
      // 8 cm. Avoid a second, incompatible 13 cm mortar grid over its faces.
      if(!shutterRelief)for(let i=0;i<52;i++){
        const y=1.7+i*.13;
        o.pane(f,shade,0,y,w+.029,.014,.045);
        // Offset the visible head joints on alternating brick courses.
        o.pane(f,shade,(i%2-.5)*w*.48,y+.065,.013,.122,.046);
      }
      o.ledge(f,trim,0,8.73,w+.079,.646,.147);
      o.ledge(f,shade,0,8.456,w+.085,.052,.185);
      continue;
    }
    if(w<3.45)continue;
    const n=e===front?10:Math.max(1,Math.round(w/3.86)),pitch=w/n;
    for(let i=0;i<n;i++){
      const x=w*((i+.5)/n-.5);
      const end=e===front&&(i===0||i===n-1);
      o.pane(f,glass,x,.54,.852,.395,.083);
      if(shutterRelief&&e===front){
        for(let k=-3;k<=3;k++)o.pane(f,BASHKIA_DECORATIVE_IRON,x+k*.117,.54,.022,.394,.103);
        for(const dy of [-.077,.077])o.pane(f,BASHKIA_DECORATIVE_IRON,x,.54+dy,.852,.024,.114);
      }else for(const h of [-.216,0,.216])o.pane(f,shade,x+h,.54,.044,.394,.105);
      // Cream reveals surround an ochre recessed wall panel in each bay.
      o.pane(f,trim,x,4.59,pitch-.28,5.88,.067);
      o.pane(f,p.color,x,4.59,pitch-.82,5.65,.081);
      window(f,x,2.96,2.03,1.19,i%4===0,e===front);
      window(f,x,6.09,end ? .89 : 1.42,1.15,i%4===2,e===front);
      if(e===front&&!end)pediment(f,x,4.16,.96,.244);
      if(!end)window(f,x,8.34,.848,1.37,i%3===1,e===front);
      o.ledge(f,trim,x,7.681,pitch-.46,.222,.338,.064);
      if(i===0)continue;
      const joint=x-pitch/2;
      o.pane(f,brick,joint,4.67,.431,6.021,.102);
      if(e===front){
        if(!shutterRelief)for(let y=1.71;y<7.65;y+=.13)o.pane(f,shade,joint,y,.43,.015,.115);
        medallion(f,joint,8.39,.399,.101);
      }
    }
  }
  // Keep the existing photographic anchor for the portal. The curved
  // backdrop follows the map, while the door and landing are straight.
  // The anchor falls on a join between short arcs. Fit the portal plane
  // across its whole width, so the curved plinth clears both door jambs.
  let nx=0,nz=0;
  for(const e of edges){
    const weight=Math.max(0,2.25-Math.hypot(e.x-ax,e.z-az));
    nx+=e.nx*weight;nz+=e.nz*weight;
  }
  const length=Math.hypot(nx,nz);
  const f=local({...anchor,x:ax,z:az,nx:length?nx/length:anchor.nx,nz:length?nz/length:anchor.nz});
  o.ledge(f,trim,0,2.21,2.86,3.41,.484);
  o.pane(f,shade,0,2.2,1.95,3.24,.50);
  o.pane(f,BASHKIA_DECORATIVE_IRON,0,2.14,1.77,3.01,.512);
  for(const side of [-1,1]){
    const x=side*1.268;
    o.ledge(f,trim,x,2.24,.366,3.26,.624,.417);
    for(const y of [.698,3.791])o.ledge(f,trim,x,y,.521,.17,.746,.47);
    for(let j=0;j<5;j++){
      const y=1.03+j*.419;
      o.pane(f,shade,.396*side,y,.698,.39,.52);
      o.pane(f,BASHKIA_DECORATIVE_IRON,.396*side,y,.623,.344,.533);
      medallion(f,.396*side,y,.123,.547,gold,BASHKIA_DECORATIVE_IRON);
    }
  }
  for(let i=-3;i<=3;i++)o.pane(f,shade,i*.227,3.314,.023,.566,.528);
  for(let j=0;j<4;j++)o.pane(f,shade,0,3.05+j*.175,1.77,.024,.532);
  pediment(f,0,3.94,1.655,.705);
  o.ledge(f,trim,0,3.957,.349,1.07,.853,.461);
  for(let i=0;i<4;i++){
    const h=.15*(4-i);
    o.ledge(f,shade,0,h/2,3.56+i*.215,h,1.13+i*.337);
    o.ledge(f,trim,0,h-.038,3.59+i*.215,.067,1.151+i*.337,1.045+i*.337);
  }
  o.ledge(f,trim,0,6.32,2.18,1.42,.388);
  o.pane(f,p.color,0,6.32,1.58,1.17,.405);
  o.pane(f,glass,0,6.31,1.36,1.011,.426);
  o.pane(f,green,0,6.31,.057,1.011,.449);
  o.ledge(f,trim,0,5.758,2.39,.18,.662);
  o.ledge(f,shade,0,5.634,2.15,.075,.586);
  o.finish((color,g)=>{
    if(shutterRelief&&color===glass){
      // Every glass primitive in this builder is an Exterior.pane quad.
      // Share the city's existing weather, sky and per-window frame shadow.
      const uv=g.getAttribute('uv').array;
      const corners=[0,0,1,0,1,1,1,1,0,1,0,0];
      for(let i=0;i<uv.length;i+=corners.length)uv.set(corners,i);
      add(CLASSICAL_WINDOW_PANE,g);
    }else add(color,g);
  });
}
