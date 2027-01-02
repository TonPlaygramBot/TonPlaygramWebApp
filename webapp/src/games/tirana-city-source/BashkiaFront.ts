import * as T from 'three';
import {bashkiaSouthPortal} from './bashkiaSouth.mjs';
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
    if(color===trim && g.attributes.uv.getX(i)<0){
      for(let j=i;j<i+6;j++)tint.set([6,53,255],3*j);
      i+=6;
      continue;
    }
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

// Afrora M., 30 September 2014, "Hyrja per Administraten ne Bashkine e
// Tiranes" (Wikimedia Commons). The left plaque and ironwork distinguish
// this entrance from the north bay. The photograph shows a single open
// leaf. Mirror the four X roundels for the closed gate in Career.
function administrationDoor(o:Exterior,f:Face,trim:number,ochre:number){
  const iron=BASHKIA_DECORATIVE_IRON;
  // Project a straight stone frame beyond the returns of the concave wall.
  o.ledge(f,trim,0,2.13,2.89,3.74,.537);
  o.pane(f,shade,0,1.81,1.82,3.05,.552);
  o.pane(f,iron,0,1.80,1.674,3.012,.564);
  for(const s of [-1,1]){
    const x=1.30*s;
    o.ledge(f,trim,x,2.145,.423,3.72,.738,.511);
    o.ledge(f,trim,x,2.132,.502,.183,.792,.708);
    for(const offset of [-.16,0,.16])o.ledge(f,trim,x+offset,1.969,.13,.128,.768,.722);
    o.ledge(f,trim,x,3.87,.499,.159,.803,.704);
    o.ledge(f,trim,x,4.005,.588,.107,.856,.72);
    o.ledge(f,trim,.904*s,1.81,.124,3.04,.629,.511);
    o.pane(f,shade,s*.726,1.424,.034,2.23,.597);
    for(let row=0;row<4;row++){
      const cx=.361*s,y=.58+row*.555;
      const at=(a:number,r:number)=>f(cx+r*Math.cos(a),y+r*Math.sin(a),.619);
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5,b=(j+1)*Math.PI/5;
        o.quad(shade,at(a,.159),at(b,.159),at(b,.126),at(a,.126));
      }
      for(const k of [-1,1]){
        const a=k*.092,d=.623+k*.001;
        o.quad(shade,f(cx-a-.021,y-.093,d),f(cx-a+.021,y-.093,d),
          f(cx+a+.021,y+.093,d),f(cx+a-.021,y+.093,d));
      }
      o.pane(f,shade,cx,y+.217,.031,.135,.606);
      for(const k of [-1,1])o.pane(f,shade,cx+k*.257,y,.204,.028,.609);
    }
  }
  o.pane(f,shade,0,1.42,.056,2.245,.631);
  for(let j=-4;j<=4;j++)o.pane(f,shade,j*.176,2.927,.026,.762,.595);
  for(let j=0;j<=4;j++)o.pane(f,shade,0,2.543+j*.161,1.51,j?.025:.077,.604);
  o.ledge(f,trim,0,3.356,1.93,.119,.641,.527);
  o.ledge(f,trim,0,3.987,3.007,.114,.708,.533);
  // Nested gable, ochre field and tapering projecting key.
  for(const [c,r,d] of [[iron,1.681,.75],[trim,1.592,.786],[shade,1.382,.822],
    [trim,1.323,.84],[ochre,1.107,.864]]){
    o.triangle(c,f(-r,4.021,d),f(r,4.021,d),f(0,4.021+.593*r,d));
  }
  o.quad(trim,f(-.18,3.309,.885),f(.18,3.309,.885),f(.35,4.485,.942),f(-.35,4.485,.942));
  o.triangle(trim,f(-.35,4.485,.942),f(.35,4.485,.942),f(0,4.703,.942));
  o.pane(f,trim,.997,1.891,.147,.205,.644);
  o.pane(f,iron,.997,1.891,.021,.138,.649);
  // Shallow bowed steps, each tread stopping at the next riser.
  for(let j=0;j<4;j++){
    const edge=(i:number,y:number,step:number)=>f(-1.707+i*.42675,y,
      step===4?.442:1.512+.429*Math.sin(i*Math.PI/8)-.254*step);
    const b=j*.10,t=b+.10;
    for(let i=0;i<8;i++){
      o.quad(shade,edge(i,b,j),edge(i+1,b,j),edge(i+1,t,j),edge(i,t,j));
      o.quad(trim,edge(i,t,j),edge(i+1,t,j),edge(i+1,t,j+1),edge(i,t,j+1));
    }
  }
  // Eri85, Bashkia Tirane, 13 Oct 2014. Paired low rounded stone posts
  // and planted pots on the outer edges of the steps. Coarse radial
  // profiles reuse the existing iron, foliage and limestone batches.
  for(const side of [-1,1]){
    function ring(x:number,z:number,color:number,y0:number,y1:number,r0:number,r1:number){
      const at=(i:number,r:number,y:number)=>f(side*x+r*Math.sin(i*Math.PI/4),y,z+r*Math.cos(i*Math.PI/4));
      for(let i=0;i<8;i++){
        const a=at(i,r0,y0),b=at(i+1,r0,y0),c=at(i+1,r1,y1);
        if(r1===0)o.triangle(color,a,b,c);
        else o.quad(color,a,b,c,at(i,r1,y1));
      }
    }
    ring(1.95,1.412,trim,0,.53,.184,.235);
    ring(1.95,1.412,shade,.53,.565,.25,.25);
    ring(1.95,1.412,trim,.565,.716,.25,.166);
    ring(1.95,1.412,trim,.716,.78,.166,0);
    ring(2.79,1.553,trim,0,.328,.445,.484);
    ring(2.79,1.553,green,.328,.481,.484,.352);
    ring(2.79,1.553,louvre,.481,.747,.352,.234);
    ring(2.79,1.553,louvre,.747,.836,.234,0);
  }
  o.ledge(f,trim,0,5.817,2.27,.228,.626);
  o.pane(f,trim,0,6.371,2,1,.37);
  o.pane(f,ochre,0,6.313,1.508,.854,.389);
  o.pane(f,glass,0,6.301,1.298,.773,.404);
  o.pane(f,green,0,6.301,.041,.773,.426);
  // This untextured panel is the final trim primitive. Its six temporary UV
  // tags are consumed by bakeBashkiaRelief along with the other trim shading.
  o.ledge(f,iron,-1.30,2.535,.591,.58,.799,.731);
  o.pane(f,trim,-1.30,2.535,.565,.556,.805);
}

// The archived 2018 exterior shows shuttered bays, gables at the lower
// windows, round ornaments at attic level and a separate curved brick bay.
// Heights below are proportions of the retained 9.6 m game shell.
export function bashkiaFront(p:ReferenceProfile,edges:FacadeEdge[],anchor:FacadeEdge,u:number,
    height:number,add:(color:number,geometry:T.BufferGeometry)=>void,shutterRelief=false,careerDetail=shutterRelief){
  const o=new Exterior(),trim=p.trim;
  const local=(e:FacadeEdge):Face=>{
    const f=face(e);
    return (x,y,out)=>f(x,y*height/9.6,out);
  };
  const south=careerDetail?bashkiaSouthPortal(edges.map(e=>e.a)):undefined;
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
  for(const [edgeIndex,e] of edges.entries()){
    const f=local(e),w=e.length;
    // Keep short returns in the footprint. The cornices continue across
    // the corner in small straight spans, never along a shortcut chord.
    o.pane(f,trim,0,.793,w+.012,1.51,.054);
    o.ledge(f,trim,0,1.58,w+.026,.129,.153);
    o.ledge(f,trim,0,9.38,w+.08,.31,.245);
    o.ledge(f,shade,0,9.566,w+.09,.065,.269);
    o.ledge(f,trim,0,9.132,w+.049,.087,.173);
    if(south && edgeIndex<6){
      // The six retained return edges carry the brick inset between its
      // taller cream surrounds. Keep all corners on the original footprint.
      const end=e===edges[0]||e===edges[5];
      o.pane(f,end?trim:brick,0,5.015,w+.018,6.728,.037);
      o.ledge(f,trim,0,8.722,w+.048,.674,.15);
      o.ledge(f,shade,0,8.415,w+.065,.056,.185);
      if(end){
        const s=e===edges[0]?1:-1;
        o.pane(f,p.color,s*(w/2-.059),5.034,.114,6.686,.065);
        o.ledge(f,BASHKIA_DECORATIVE_IRON,s*.27,4.632,.067,8.735,.207,.046);
      }
      continue;
    }
    if(south && edgeIndex===6){
      // Afrora M., Bashkia e Tiranes, 30 Sep 2014. Two shutter rows in a
      // continuous cream field. Retain the game's four estimated bays.
      o.pane(f,trim,0,5.364,w,7.432,.054);
      for(let i=0;i<4;i++){
        const x=(i-1.5)*w/4;
        o.pane(f,p.color,x,5.38,1.776,7.223,.079);
        o.pane(f,glass,x,.58,1.12,.477,.096);
        for(let j=-3;j<=3;j++)o.pane(f,BASHKIA_DECORATIVE_IRON,x+j*.153,.58,.021,.47,.11);
        for(const [y,h] of [[3.208,2.529],[7.856,1.714]]){
          o.pane(f,green,x,y,1.302,h,.116);
          for(let j=-5;j<=5;j++)o.pane(f,louvre,x,y+j*h/12,1.177,.064,.132);
          o.pane(f,green,x,y,.059,h,.145);
          o.ledge(f,trim,x,y-h/2-.074,1.495,.139,.305,.075);
        }
      }
      continue;
    }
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
  if(south)administrationDoor(o,local({...anchor,...south}),trim,p.color);
  o.finish((color,g)=>{
    if(south&&color===trim){
      const uv=g.getAttribute('uv');
      for(let i=uv.count-6;i<uv.count;i++)uv.setX(i,-1);
    }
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
