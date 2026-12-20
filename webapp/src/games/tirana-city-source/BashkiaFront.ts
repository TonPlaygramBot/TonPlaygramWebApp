import type * as T from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';

const glass=0x28434a, green=0x2d503e, louvre=0x536945, brick=0xa44a36, gold=0xb79043, shade=0x826555;

// The archived 2018 exterior shows shuttered bays, gables at the lower
// windows, round ornaments at attic level and a separate curved brick bay.
// Heights below are proportions of the retained 9.6 m game shell.
export function bashkiaFront(p:ReferenceProfile,edges:FacadeEdge[],anchor:FacadeEdge,u:number,
    height:number,add:(color:number,geometry:T.BufferGeometry)=>void,crownFinish=false){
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
  function medallion(f:Face,x:number,y:number,r:number,depth:number){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=a+Math.PI/6;
      const at=(t:number,q:number,d:number)=>f(x+Math.cos(t)*q,y+Math.sin(t)*q,d);
      o.quad(trim,at(a,r,depth),at(b,r,depth),at(b,r*.76,depth+.04),at(a,r*.76,depth+.04));
      o.triangle(gold,f(x,y,depth+.13),at(a,r*.76,depth+.04),at(b,r*.76,depth+.04));
    }
  }
  function window(f:Face,x:number,y:number,h:number,w:number,closed:boolean,detailed:boolean){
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
      for(let i=0;i<52;i++){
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
      for(const h of [-.216,0,.216])o.pane(f,shade,x+h,.54,.044,.394,.105);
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
        for(let y=1.71;y<7.65;y+=.13)o.pane(f,shade,joint,y,.43,.015,.115);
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
  o.pane(f,glass,0,2.14,1.77,3.01,.512);
  for(const side of [-1,1]){
    const x=side*1.268;
    o.ledge(f,trim,x,2.24,.366,3.26,.624,.417);
    for(const y of [.698,3.791])o.ledge(f,trim,x,y,.521,.17,.746,.47);
    for(let j=0;j<5;j++){
      const y=1.03+j*.419;
      o.pane(f,green,.396*side,y,.698,.39,.52);
      o.pane(f,glass,.396*side,y,.623,.344,.533);
      medallion(f,.396*side,y,.123,.547);
    }
  }
  for(let i=-3;i<=3;i++)o.pane(f,shade,i*.227,3.314,.023,.566,.528);
  for(let j=0;j<4;j++)o.pane(f,shade,0,3.05+j*.175,1.77,.024,.532);
  if(crownFinish){
   // Sebleouf (2018), public exterior photograph: an ochre tympanum
   // sits under two raised limestone bands. Finish only: preserve the
   // decorative crown's silhouette and keep the opening below untouched.
   const base=3.94,rake=1.655,peak=base+rake*.54;
   const rakes=[
     [rake,peak,.705],
     [1.56,peak-.064,.768],
     [1.48,peak-.125,.778],
     [1.35,peak-.211,.795],
     [1.31,peak-.239,.741],
   ];
   for(let i=0;i<rakes.length-1;i++){
     const [w,top,out]=rakes[i], [innerW,innerTop,innerOut]=rakes[i+1];
     const tone=i%2 ? shade : trim;
     o.quad(tone,f(-w,base,out),f(-innerW,base,innerOut),f(0,innerTop,innerOut),f(0,top,out));
     o.quad(tone,f(0,top,out),f(0,innerTop,innerOut),f(innerW,base,innerOut),f(w,base,out));
   }
   const [field,fieldTop,fieldOut]=rakes[rakes.length-1];
   o.triangle(p.color,f(-field,base,fieldOut),f(field,base,fieldOut),f(0,fieldTop,fieldOut));
   o.ledge(f,trim,0,base,rake*2,.095,.785,.595);
  }else pediment(f,0,3.94,1.655,.705);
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
  o.finish(add);
}
