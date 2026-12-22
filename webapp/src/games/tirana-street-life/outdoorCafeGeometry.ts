import * as T from 'three';
import {TABLE_SCALE} from './outdoorCafeCore.mjs';

type Point=[number,number,number];
type Profile=[number,number]; // radius, height
const tau=2*Math.PI;
const radial=(x:number,z:number,r:number,y:number,a:number):Point=>[x+Math.sin(a)*r,y,z+Math.cos(a)*r];

// Local metre frame shared by the procedural furniture and the scaled GLB.
const deckTop=-.002, canopyTip=2.817;
function chairPoint(side:number,u:number,y:number,v:number):Point{
 return [
  side*(.595+u*.985-v*.17),y,
  (side>0?.04:-.034)+side*(v*.985+u*.17)
 ];
}

// The compact GLB has parallel seat backs and overlapping triangular covers.
// Repose the cloned meshes to match the close silhouette at the LOD boundary.
// Preserve both original fabric buffers, their footprint and triangle budget.
export function alignCafeFurniture(geo:T.BufferGeometry,material:string){
 const p=geo.getAttribute('position');
 if(material==='Cafe oak'||material==='Powder coated steel'){
  const steel=material==='Powder coated steel';
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   // The source pedestal begins 5 cm high and the mast ends below the
   // cloth. Do this on the transformed clone, leaving the asset intact.
   if(Math.abs(x)<.68){
    if(steel&&y<.06)p.setY(i,deckTop);
    if(steel&&y>2)p.setY(i,canopyTip);
    continue;
   }
   // Chairs and steel supports use the same pivot at ±1.03 in the GLB.
   // Convert to metres before applying the near chair pose. The renderer
   // scales only X and Z at the distant level.
   const side=Math.sign(x);
   const h=steel&&y<.01?deckTop:y>1?.89:Math.min(y,.49);
   const q=chairPoint(side,-z*TABLE_SCALE,h,(x-side*1.03)*TABLE_SCALE);
   p.setXYZ(i,q[0]/TABLE_SCALE,q[1],q[2]/TABLE_SCALE);
  }
 }else if((material==='Cafe awning fabric'||material==='Cafe awning stripe')&&
   p.count===60&&geo.index?.count===108){
  const stripe=material==='Cafe awning stripe'?1:0;
  for(let i=0;i<6;i++){
   const start=10*i;
   p.setXYZ(start,0,canopyTip,0);
   for(let k=0;k<=2;k++){
    const angle=(2*i+stripe+k*.5)*tau/12;
    const rim=radial(0,0,1.72,k===1?2.29:2.32,angle);
    p.setXYZ(start+1+k,...rim);
    p.setXYZ(start+4+k,...rim);
    p.setXYZ(start+7+k,rim[0],k===1?2.164:2.211,rim[2]);
   }
   for(let k=0;k<2;k++){
    const a=start+4+k;
    geo.index.array.set([start,a-3,a-2,a,a+3,a+1,a+1,a+3,a+4],i*18+k*9);
   }
  }
 }else return;
 geo.computeVertexNormals();
 geo.computeBoundingBox();
 geo.computeBoundingSphere();
}

// Two opaque vertex-colour batches. The layer multiplies trim by the venue
// colour. Close and middle distance share metre dimensions and silhouettes.
type Finish=0|1|2;
const taupe=0x786052,oak=0x764026,honey=0xb87541,brass=0xc99851,iron=0x263738;
const ivory=0xfff2d6,linen=0xf5dec1,porcelain=0xfff6e9;
const palettes=[
 {frame:oak,edge:honey,metal:brass,flower:0xc02a54},
 {frame:0xa76d3c,edge:0xdfaa60,metal:0xd1aa79,flower:0xe76f32},
 {frame:iron,edge:0x43625a,metal:0xb3935b,flower:0xcf4352}
];

class Surface {
 private positions:number[]=[];
 private colors:number[]=[];
 private rgb=new T.Color();
 private latheBands:[number,number,number,number][]=[];
 get vertexCount(){return this.positions.length/3;}
 triangle(color:number,a:Point,b:Point,c:Point,r=1,s=r,t=r){
  this.positions.push(...a,...b,...c);
  const rgb=this.rgb.setHex(color);
  for(const light of [r,s,t])this.colors.push(rgb.r*light,rgb.g*light,rgb.b*light);
 }
 quad(color:number,a:Point,b:Point,c:Point,d:Point,r=1,s=r,t=r,u=r){
  this.triangle(color,a,b,d,r,s,u);this.triangle(color,b,c,d,s,t,u);
 }
 // Curved profile in the vertical plane, spun around a local Y axis.
 turned(color:number,x:number,z:number,profile:Profile[],n=12){
  for(let j=1;j<profile.length;j++){
   const [r,y]=profile[j-1],[s,v]=profile[j];
   const start=this.positions.length/3;
   for(let i=0;i<n;i++){
    const a=tau*i/n,b=tau*(i+1)/n;
    const p=radial(x,z,r,y,a),q=radial(x,z,r,y,b);
    const t=radial(x,z,s,v,a),u=radial(x,z,s,v,b);
    if(r)this.triangle(color,p,q,t,.86,.86,1);
    if(s)this.triangle(color,q,u,t,.86,1,1);
   }
   if(r&&s&&v!==y)this.latheBands.push([start,this.positions.length/3,x,z]);
  }
 }
 // Carry the previous ring along a bent rail. A continuous elbow avoids
 // gaps between independent straight cylinders on the chair silhouettes.
 tube(color:number,points:Point[],radius:number,n=4){
  let prev:Point[]=[];
  const axis=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
  for(let i=0;i<points.length;i++){
   const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)];
   axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
   if(!i)u.set(Math.abs(axis.y)>.95?1:0,Math.abs(axis.y)>.95?0:1,0).cross(axis);
   u.addScaledVector(axis,-axis.dot(u)).normalize();
   v.crossVectors(axis,u);
   const ring:Point[]=[];
   for(let k=0;k<n;k++){
    const c=Math.cos(k*tau/n)*radius,s=Math.sin(k*tau/n)*radius;
    ring.push([p[0]+u.x*c+v.x*s,p[1]+u.y*c+v.y*s,p[2]+u.z*c+v.z*s]);
   }
   if(i)for(let k=0;k<n;k++)this.quad(color,prev[k],prev[(k+1)%n],ring[(k+1)%n],ring[k]);
   prev=ring;
  }
 }
 rail(color:number,a:Point,b:Point,r:number,n=4){this.tube(color,[a,b],r,n);}
 geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  g.computeVertexNormals();
  // Smooth each spun course around the central axis, keeping sharp breaks
  // around cup rims and table edges. Adjacent colours can still differ.
  const p=g.getAttribute('position'),n=g.getAttribute('normal');
  for(const [start,end,cx,cz] of this.latheBands){
   for(let i=start;i<end;i++){
    const x=p.getX(i)-cx,z=p.getZ(i)-cz,ny=n.getY(i);
    const r=Math.hypot(x,z);
    if(r<1e-6)continue;
    const sign=Math.sign(x*n.getX(i)+z*n.getZ(i));
    const s=sign*Math.sqrt(Math.max(0,1-ny*ny))/r;
    n.setXYZ(i,x*s,ny,z*s);
   }
  }
  g.computeBoundingSphere();
  return g;
 }
}

type Kit={body:Surface;trim:Surface;variant:Finish;close:boolean};

/** A 1.95 m canopy over a 71 cm table. Open centre vent, overlapping fly,
 * curved seams, folded bias edge and metal stretchers under each gore. */
function parasol({body,trim,variant,close}:Kit){
 const {frame,metal}=palettes[variant];
 const gores=variant===0?10:8;
 const cuts=close?(variant===2?8:6):(variant===2?4:3);
 const span=tau/gores;
 body.turned(frame,0,0,[[.022,.758],[.022,canopyTip]],close?8:5);
 body.turned(metal,0,0,[[.035,1.903],[.044,1.958],[.021,1.991]],close?8:5);
 if(close){
  body.turned(metal,0,0,[[.052,2.792],[.048,2.834],[.025,2.86],[0,2.868]],9);
  // Short cast crank and dark wooden grip.
  body.tube(metal,[[0,1.29,0],[.066,1.29,0],[.066,1.224,0],[.121,1.224,0]],.009);
  body.rail(frame,[.077,1.224,0],[.128,1.224,0],.016,6);
 }
 for(let i=0;i<gores;i++){
  const a=i*span;
  const panel=variant===1||i%2===0?trim:body;
  const cap=variant===1?body:panel;
  const thread=variant===1?body:(i%2===0?body:trim);
  const at=(t:number,r:number,y:number)=>radial(0,0,r,y,a+span*t);
  if(close){
   body.tube(frame,[[0,2.705,0],at(0,.527,2.554),at(0,.968,2.31)],.011,3);
   body.rail(metal,[0,1.945,0],at(0,.527,2.554),.009,3);
   // Thin raised seam across the cloth from vent to rib tip.
   for(const t of [0,1]){
    const r=t?.534:.16,y=t?2.579:2.688;
    const d=t?.975:.534,h=t?2.33:2.579;
    body.quad(0xd2bb8e,at(0,r,y),at(0,d,h),at(.016,d,h-.0004),at(.022,r,y-.0004));
   }
  }else if(i%2===0){
   // Mid-distance cloth runs straight from vent to hem. Seat the upper
   // corner of the triangular stretcher against this shallower seam.
   const seamY=T.MathUtils.lerp(2.683,2.326,(.66-.16)/(.975-.16));
   body.rail(frame,[0,1.945,0],at(0,.66,seamY-.0076),.014,3);
  }
  if(i%2===0)body.rail(metal,[0,2.775,0],at(0,.18,2.67),.007,3);
  // The raised cap overlaps the opening without touching its lower rim.
  const fly=close?2:1;
  for(let k=0;k<fly;k++){
   const t=k/fly,v=(k+1)/fly;
   cap.triangle(0xfff5df,[0,canopyTip,0],at(t,.218,2.713),at(v,.218,2.713),1.16,.86,.94);
   if(close)cap.quad(0xdac6a4,at(t,.218,2.713),at(t,.218,2.696),at(v,.218,2.696),at(v,.218,2.713));
  }
  const sag=(t:number)=>Math.sin(t*Math.PI);
  const roof=(t:number)=>at(t,.975-.017*sag(t),2.326-.036*sag(t));
  const valance=(t:number,lift=0,offset=0)=>{
   const wave=variant===2?Math.abs(Math.sin(t*Math.PI*2)):sag(t);
   const y=variant===1?2.178-.016*wave:2.207-(variant===0?.074:.087)*wave;
   return at(t,.976+offset-.018*sag(t)+.007*Math.sin(4*Math.PI*t),y+lift);
  };
  for(let k=0;k<cuts;k++){
   const t=k/cuts,v=(k+1)/cuts;
   const p=roof(t),q=roof(v);
   const top=(u:number)=>at(u,.16,2.683-.007*sag(u));
   const mid=(u:number)=>at(u,.534,2.575-.023*sag(u));
   const colour=variant===2&&k>=cuts/2?(panel===body?trim:body):panel;
   if(close){
    colour.quad(0xfff5dd,top(t),mid(t),mid(v),top(v),.6,1,.9,.56);
    colour.quad(0xfff7e4,mid(t),p,q,mid(v),1,.85+.13*sag(t),.85+.13*sag(v),.92);
   }else colour.quad(0xfff5dd,top(t),p,q,top(v),.68,.95,.87,.57);
   // A contrast strip follows the hem rather than crossing the scallops.
   const seam=variant===1?.035:.015;
   colour.quad(0xf1dec2,p,valance(t,seam),valance(v,seam),q,.68,.97,1,.75);
   if(variant===1&&close){
    body.quad(0xdcb16a,valance(t,.061,.004),valance(t,.054,.004),valance(v,.054,.004),valance(v,.061,.004));
   }
   thread.quad(ivory,valance(t,seam),valance(t),valance(v),valance(v,seam),1.08,.75,.78,1.1);
  }
 }
}

// The same seat anchors are used by the City's seated citizen rigs. The
// local U axis goes towards the chair back, positive V along the edge.
function chair({body,trim,variant,close}:Kit,side:number){
 const local=(u:number,y:number,v:number)=>chairPoint(side,u,y,v);
 const [x,,z]=local(0,0,0);
 const {frame,edge,metal}=palettes[variant];
 const n=close?12:7;
 body.turned(frame,x,z,[[0,.407],[.207,.407],[.216,.455]],n);
 const pad=variant===0?trim:body;
 pad.turned(variant===2?0xb3784c:ivory,x,z,close?
  [[.216,.455],[.212,.477],[.186,.489],[0,.49]]:
  [[.216,.455],[0,.49]],n);
 if(close&&variant!==2)body.turned(metal,x,z,[[.213,.468],[.214,.474]],n);
 for(const u of [-1,1])for(const v of [-1,1]){
  const foot=local(u*.17,-.11,v*.152),top=local(u*.128,.416,v*.116);
  const radius=variant===2?.013:.018;
  if(close&&variant===0){
   body.tube(frame,[foot,local(u*.139,.21,v*.124),top],radius);
  }else body.rail(frame,foot,top,radius,close?4:3);
 }
 if(close){
  if(variant===0)body.turned(frame,x,z,[[.185,.187],[.185,.205]],12);
  else for(const v of [-1,1])body.rail(edge,local(-.151,.185,v*.136),local(.151,.185,v*.136),.01,3);
 }
 const back=(v:number,y:number)=>local(.187+.086*(y-.5)-.059*(v/.199)**2,y,v);
 const atSide=(sign:number,y:number)=>back(sign*.188,y);
 if(variant===0){
  // Bentwood hoop and the smaller loop nest behind the cushion.
  const bow=(w:number,top:number):Point[]=>[
   back(-w,.425),back(-w,.71),back(-w*.86,top-.074),back(-w*.54,top-.018),back(0,top),
   back(w*.54,top-.018),back(w*.86,top-.074),back(w,.71),back(w,.425)
  ];
  body.tube(frame,bow(.187,.905),.021,close?5:3);
  if(close){
   body.tube(edge,bow(.125,.823),.013,4);
   body.rail(metal,back(-.066,.883),back(.066,.883),.009);
  }
 }else{
  body.tube(frame,[atSide(-1,.43),atSide(-1,.825),back(-.153,.875),
   back(0,.889),back(.153,.875),atSide(1,.825),atSide(1,.43)],.018,close?5:3);
  if(variant===1){
   // Curved two-tone cane panel, woven in alternating chevron rows.
   const cols=close?8:4,rows=close?6:2;
   const point=(i:number,j:number)=>{
    const v=(i/cols-.5)*.379;
    return back(v,.58+.278*j/rows+.015*(1-Math.abs(v)/.19));
   };
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=(j+Math.min(i,cols-1-i))%4;
    (k===0||k===3?trim:body).quad(k%2?ivory:0xe6c291,
     point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),.69,.81,1,.96);
   }
   body.rail(edge,atSide(-1,.58),atSide(1,.58),.013,3);
  }else{
   // Blackened steel crossed back with timber lumbar and crest slats.
   for(const v of [-1,1])body.rail(frame,atSide(v,.443),atSide(-v,.779),.012,4);
   for(const j of [-1,0]){
    const a=j*.186,b=a+.186;
    body.quad(honey,back(a,.771),back(b,.771),back(b,.86),back(a,.86),.88,.84,1,1);
   }
   if(close){
    for(const v of [-1,1]){
     const p=atSide(v,.482),q=atSide(v,.511);
     body.rail(metal,p,q,.022,6);
    }
   }
  }
 }
}

function table({body,trim,close,variant}:Kit){
 const {metal,edge}=palettes[variant];
 const n=close?10:7;
 body.turned(iron,0,0,close?
  [[.196,-.11],[.196,.035],[.16,.052],[.068,.074],[.045,.135],[.044,.674],[.14,.711]]:
  [[.184,-.11],[.184,.047],[.045,.089],[.045,.676],[.14,.711]],n);
 if(close){
  body.turned(metal,0,0,[[.049,.124],[.049,.156]],n);
  body.turned(metal,0,0,[[.049,.623],[.049,.653]],n);
 }
 const steps=close?18:12;
 body.turned(variant===1?taupe:edge,0,0,[[0,.709],[.349,.709],[.357,.755]],steps);
 body.turned(metal,0,0,[[.357,.755],[.356,.772],[.333,.773]],steps);
 const at=(i:number,r=.333,y=.773)=>radial(0,0,r,y,tau*i/steps);
 if(variant===0){
  const timber=[0xc68d56,0xdda873,0xd49962,0xe4b97e];
  const h=steps/2;
  body.triangle(timber[1],at(0),at(1),at(-1));
  for(let j=1;j<h-1;j++){
   body.quad(timber[j%4],at(j),at(j+1),at(-j-1),at(-j),.86,1,.98,.91);
  }
  body.triangle(timber[0],at(h),at(h-1),at(1-h));
 }else{
  const band=variant===1?.31:.271;
  for(let i=0;i<steps;i++){
   const j=i+1;
   const ring=variant===2&&i%2===0?trim:body;
   ring.quad(variant===1?0x536961:ivory,at(i),at(j),at(j,band),at(i,band));
   body.triangle(variant===1?0xe1d6bf:0xf0deba,at(i,band),at(j,band),[0,.773,0],1,.95,.87);
  }
 }
 if(close)body.turned(metal,0,0,[[.057,.773],[.054,.782],[.022,.782]],9);
}

function napkin(body:Surface,side:number,variant:Finish){
 const x=side*(variant===2?.158:.181),z=-side*(variant===2?.174:.123);
 const at=(u:number,h:number,v:number):Point=>[x+u*side,h,z+v*side];
 body.quad(linen,at(-.076,.775,-.04),at(-.076,.775,.04),at(.076,.775,.04),at(.076,.775,-.04));
 body.triangle(0xfffaf0,at(-.071,.778,-.04),at(-.071,.778,.04),at(.076,.778,.04));
 body.rail(0xb6b0a7,at(-.062,.784,0),at(.04,.784,0),.006);
 if(variant===2){
  for(const t of [-.009,0,.009])body.rail(0xd7d5ca,at(.032,.784,0),at(.067,.784,t),.0025,3);
 }else body.turned(0xcfcbc1,x+.05*side,z,[[.01,.78],[.015,.788],[0,.784]],6);
}

function espresso(body:Surface,side:number,close:boolean){
 const x=side*.226,z=side*.049;
 body.turned(porcelain,x,z,close?
  [[.065,.774],[.091,.786],[.078,.791],[0,.781]]:
  [[.084,.774],[0,.786]],close?8:6);
 body.turned(porcelain,x,z,close?
  [[.029,.781],[.045,.811],[.051,.868],[.045,.868],[.043,.858]]:
  [[.032,.782],[.051,.868]],close?8:6);
 body.turned(0x502917,x,z,[[close?.044:.051,close?.859:.869],[0,close?.859:.869]],close?8:6);
 if(!close)return;
 body.turned(0xcd8849,x,z,[[.045,.86],[.035,.86]],8);
 const at=(y:number,d:number):Point=>[x,y,z+d*side];
 body.tube(porcelain,[at(.803,.037),at(.806,.064),at(.825,.073),at(.849,.066),at(.85,.045)],.007);
 body.turned(0xd7b371,x,z,[[.05,.846],[.051,.85]],8);
}

function cooler({body,close}:Kit,side:number){
 const x=side*.203,z=side*.069,n=close?9:6;
 body.turned(0x84b5b4,x,z,[[.039,.774],[.046,.923],[0,.925]],n);
 body.turned(side>0?0xe3ab31:0xc94f35,x,z,[[.042,.791],[.047,.889]],n);
 if(!close)return;
 body.turned(0xe1ede5,x,z,[[.048,.915],[.048,.923],[.039,.924]],n);
 body.rail(ivory,[x,.916,z],[x+.038*side,.99,z+.012],.0035);
 // A citrus wheel, clipped onto the rim.
 const fruit:Point=[x-.036*side,.924,z];
 const slice=(j:number,r:number):Point=>[fruit[0]+r*Math.cos(tau*j/9),fruit[1]+r*Math.sin(tau*j/9),z+.001];
 for(let i=0;i<9;i++){
  body.quad(0xebcb43,slice(i,.036),slice(i+1,.036),slice(i+1,.031),slice(i,.031));
  body.triangle(i%2?0xffed90:0xf4da70,slice(i,.031),slice(i+1,.031),fruit);
 }
}

function supper(body:Surface,side:number,close:boolean){
 const x=.192*side,z=.01*side,n=close?12:7;
 body.turned(porcelain,x,z,close?
  [[.086,.774],[.124,.793],[.119,.797],[.076,.783],[0,.783]]:
  [[.112,.774],[.124,.791],[0,.79]],n);
 if(close)body.turned(0x576d75,x,z,[[.115,.797],[.109,.796]],n);
 const a=.095*side,b=.181*side;
 body.turned(0x85a0a6,a,b,close?
  [[.037,.776],[.006,.785],[.006,.852],[.038,.887],[.033,.952],[0,.952]]:
  [[.016,.776],[.036,.94],[0,.94]],close?7:5);
 if(close)body.turned(0x923448,a,b,[[.018,.86],[.04,.889],[.039,.909]],7);
}

function centerpiece({body,close,variant}:Kit){
 // Keep both place settings and their glasses clear of the central pole.
 const x=variant===2?.004:-.045,z=-.247;
 if(variant===0){
  body.turned(0x326868,x,z,[[.042,.774],[.042,.911],[.019,.955],[.019,1.014],[0,1.014]],close?9:5);
  if(close){
   body.turned(0xfaf0dc,x,z,[[.043,.815],[.043,.874]],9);
   body.turned(brass,x,z,[[.022,.994],[.022,1.018],[0,1.018]],7);
  }
 }else{
  body.turned(variant===1?0x2b594c:porcelain,x,z,[[.035,.773],[.042,.854],[.019,.884],[0,.884]],close?8:5);
  for(let i=0;i<(close?5:2);i++){
   const a=tau*i/5;
   const p=radial(x,z,.055,.95+.034*Math.sin(2*a),a);
   body.rail(0x335236,[x,.88,z],p,.0027,3);
   body.turned(i%2?palettes[variant].flower:0xe47665,p[0],p[2],[[.008,p[1]-.008],[.024,p[1]+.019],[0,p[1]+.026]],4);
  }
 }
}

function planter({body,trim,variant,close}:Kit){
 // The pot widens to 128 mm radius at deck height. Keep its full
 // footprint on the rear board at z=-.56, clear of the chair legs.
 const x=.375,z=-.424;
 const n=close?10:6;
 const pottery=variant===1?trim:body;
 pottery.turned(variant===0?0xb45635:variant===1?linen:0x65665b,x,z,
  [[.116,-.11],[.163,.307],[.179,.327],[.176,.365]],n);
 if(close)body.turned(variant===2?brass:0xd99562,x,z,[[.179,.334],[.179,.351]],n);
 body.turned(0x423329,x,z,[[.176,.36],[0,.354]],n);
 const greens=[0x3d6736,0x799841,0x456c31,0x8d9a4a,0x477046];
 const leaves=close?24:11;
 for(let i=0;i<leaves;i++){
  const a=i*2.39996,r=.214-.025*(i%5);
  const h=.5+.067*(i%5)+.055*Math.sin(a);
  const root=radial(x,z,.063,.345,a);
  const tip=radial(x,z,r+.068,h,a);
  const mid=radial(x,z,r*.82,.18+h*.63,a);
  const l=radial(mid[0],mid[2],.051,mid[1]-.017,a-.5*Math.PI);
  const b=radial(mid[0],mid[2],.051,mid[1]-.017,a+.5*Math.PI);
  if(close){
   body.quad(greens[i%5],root,l,mid,b,.27,.86,.74,.92);
   body.quad(greens[(i+1)%5],l,tip,b,mid,.86,1.25,.92,.7);
  }else body.quad(greens[i%5],root,l,tip,b,.36,.86,1.03,.91);
 }
 for(let i=0;i<(close?6:3);i++){
  const a=i*2.4;
  const [u,y,v]=radial(x,z,.133,.661+.047*Math.sin(i*9),a);
  body.rail(0x526d35,[x,.35,z],[u,y,v],.005,3);
  for(let j=0;j<(close?5:3);j++){
   const edge=(index:number)=>radial(u,v,.055,y+.032,index*tau/(close?5:3)+a);
   const petal=radial(u,v,.052,y+.067,(j+.5)*tau/(close?5:3)+a);
   body.quad((i+j)%2?palettes[variant].flower:0xf08172,[u,y,v],edge(j),petal,edge(j+1),.65,1,1.17,1);
  }
 }
}

function terrace(index:number,close:boolean,shade=true){
 const variant:Finish=index===1?1:index===2?2:0;
 const kit={body:new Surface(),trim:new Surface(),variant,close};
 const {body,trim}=kit;
 if(shade)parasol(kit);
 table(kit);
 for(const side of [-1,1]){
  chair(kit,side);
  if(variant===0)espresso(body,side,close);
  else if(variant===1)cooler(kit,side);
  else supper(body,side,close);
  if(close)napkin(body,side,variant);
 }
 centerpiece(kit);
 planter(kit);
 return {body:body.geometry(),trim:trim.geometry()};
}

export function coveredCafeGeometry(){return terrace(0,false,false);}
export function cafeCloseGeometry(variant=0){return terrace(variant,true);}
export function cafeMidGeometry(variant=0){return terrace(variant,false);}

// A narrow timber plinth meets the terrain where the raised sidewalk mesh
// ends before the table. The skirt also covers the allowed cross slope.
// The entire platform stays inside the clearance of its own pair of chairs.
export function cafeDeckGeometry(){
 const deck=new Surface(),top=deckTop,low=-.255;
 const colors=[0xa78462,0x997653,0xad8e6f,0x967656,0xa07f61];
 const edge=(z:number)=>Math.min(.941,Math.sqrt(1.004**2-z*z));
 for(let i=0;i<10;i++){
  const a=(i-5)*.112,b=a+.112,x=edge(a),y=edge(b);
  const color=colors[i%colors.length];
  for(const side of [-1,1]){
   // Darken the centre below the tabletop even when sun shadows are off.
   deck.quad(color,[0,top,a],[0,top,b],[side*y,top,b],[side*x,top,a],.58,.6,1,.91);
   deck.quad(0x72553b,[side*x,low,a],[side*y,low,b],[side*y,top,b],[side*x,top,a],.45,.45,.93,.93);
  }
 }
 for(const z of [-.56,.56]){
  const r=edge(z);
  deck.quad(0x876546,[-r,low,z],[r,low,z],[r,top,z],[-r,top,z],.58,.58,1,1);
 }
 return deck.geometry();
}

// Planted pots for storefronts. The lip, soil and leaves share a single
// vertex-colour material and fit the 58 cm clearance square in the importer.
export const planterFoot={radius:.117,sides:12} as const;
export function shopPlanterGeometry(){
 const pot=new Surface();
 // Record each authored surface without changing geometry, normals or colour.
 // UV coordinates are packed beside the finish code, only on a leaf.
 const finish:number[]=[];
 const finishThrough=(code:number,uv?:readonly (readonly [number,number])[])=>{
  let i=0;
  while(finish.length/3<pot.vertexCount){
   const p=uv?.[i++];
   finish.push(code,p?Math.round(p[0]*255):0,p?Math.round(p[1]*255):0);
  }
 };
 pot.turned(0x9e553c,0,0,[[planterFoot.radius,0],[.129,.038],[.131,.066],[.168,.306],[.181,.31],[.184,.361],[.158,.37]],planterFoot.sides);
 finishThrough(1);
 pot.turned(0x643e2c,0,0,[[.158,.37],[.153,.335],[0,.335]],12);
 finishThrough(2);
 pot.turned(0xcb8d68,0,0,[[.164,.259],[.167,.27]],12);
 finishThrough(3);
 const lowUV=[.5,0] as const,tipUV=[.5,1] as const,midUV=[.5,.54] as const;
 const leftUV=[0,.48] as const,rightUV=[1,.48] as const;
 const leafLeft=[lowUV,leftUV,midUV,leftUV,tipUV,midUV] as const;
 const leafRight=[lowUV,midUV,rightUV,midUV,tipUV,rightUV] as const;
 for(let i=0;i<44;i++){
  const a=i*2.3999632,r=.054+.012*(i%16);
  const edge=.385+.29*(1-r/.248)+.047*Math.sin(i*8);
  const mid=radial(0,0,.76*r,edge+.058,a);
  const low=radial(0,0,r*.3,.333,a);
  const tip=radial(0,0,r,edge,a+.1);
  const leaf=(side:number)=>radial(mid[0],mid[2],.04,mid[1]-.038,a+side*Math.PI/2);
  const green=[0x51682d,0x789343,0x3c592d,0x607e3f][i%4];
  pot.quad(green,low,leaf(-1),tip,mid,.43,.86,.93,1.13);
  finishThrough(4,leafLeft);
  pot.quad(green,low,mid,tip,leaf(1),.45,1,.87,.71);
  finishThrough(4,leafRight);
 }
 for(let i=0;i<8;i++){
  const a=i*2.3999632,r=.06+.017*i;
  const p=radial(0,0,r,.685-.14*(r/.19)+.052*Math.sin(i*6.8),a);
  pot.rail(0x517531,[p[0]*.48,.37,p[2]*.48],p,.005,3);
  finishThrough(5);
  for(let j=0;j<7;j++){
   const d=j*tau/7;
   pot.triangle(i%3?0xd34348:0xffbaaa,p,
    radial(p[0],p[2],.048,p[1]+.033,d-.55),
    radial(p[0],p[2],.046,p[1]+.021,d+.55),.54,1.1,1);
  }
  finishThrough(6);
 }
 const geometry=pot.geometry();
 geometry.setAttribute('planterFinish',new T.Uint8BufferAttribute(finish,3));
 return geometry;
}
