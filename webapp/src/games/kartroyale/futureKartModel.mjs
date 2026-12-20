import * as T from 'three';
import {mergeGeometries,mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {FUTURE_KART_BY_ID} from './futureKartConcepts.mjs';
import {buildRazorIon} from './futureKits/razorIon.mjs';
import {buildTrailAero} from './futureKits/trailAero.mjs';
import {buildApexTerra} from './futureKits/apexTerra.mjs';

const origin = new T.Vector3(0,1,0);
const section=[[-.70,0],[.70,0],[1,.26],[1,.68],[.78,1],[-.78,1],[-1,.68],[-1,.26]];

// Wheel centres in authored metres. The six body kits differ in overall
// length. After uniform fitting their rear tyre edges sit just inside the
// same 1.48 m collision footprint. Keep these sockets identical across LODs.
const axleHalfSpan={
 'razor-01':.810,'ion-02':.803,'trail-03':.809,
 'aero-04':.799,'drift-05':.805,'forge-06':.802
};

export function buildFutureKart(id,low=false){
 const spec=FUTURE_KART_BY_ID.get(id);
 if(!spec)throw Error('Unknown concept kart '+id);
 const trail=spec.id==='trail-03', R=spec.radius, halfSpan=axleHalfSpan[id];
 const root=new T.Group();root.name=spec.name;
 root.userData={futureKart:id,family:id,units:'metres',wheelRadius:R,factoryFinish:true};
 const group=(name,parent,xyz=[0,0,0])=>{const g=new T.Group();g.name=name;g.position.fromArray(xyz);parent.add(g);return g;};
 const body=group('body',root),mats=new Map(),features=new Set();
 const m=(name,color,metalness=0,roughness=.46)=>{
   if(!mats.has(name))mats.set(name,new T.MeshStandardMaterial({name,color,metalness,roughness}));
   return mats.get(name);
 };
 const trim=m('Moulded bumper polymer',0x303436,0,.78);
 const seat=m('Seat fabric',0x212427,0,.93);
 const steel=m('Steel fasteners',0x737b80,.80,.42);
 const alloy=m('Brushed alloy',0xadb3b7,.78,.40);
 const metal=m('Magnesium wheel centres',0xa79a83,.64,.44);
 const tyre=m('Slick vulcanised rubber',0x252629,0,.92);
 const shell=m('Satin composite',0x262a2d,.14,.62);
 const display=m('Meter protective glass',0x26383d,.20,.24);
 const frame=m('Satin powder-coated chassis',0x3b444a,.47,.49);
 const mesh=(name,g,mat,parent=body,p=[0,0,0])=>{const o=new T.Mesh(g,mat);o.name=name;o.position.fromArray(p);parent.add(o);features.add(name);return o;};
 const box=(name,p,s,mat,parent=body)=>mesh(name,new T.BoxGeometry(...s),mat,parent,p);
 const tube=(name,a,b,r,mat,parent=body,n=low?6:10)=>{
   const p=new T.Vector3().fromArray(a),q=new T.Vector3().fromArray(b);
   const delta=q.clone().sub(p);
   if(delta.lengthSq()<1e-10)return;
   const rod=mesh(name,new T.CylinderGeometry(r,r,delta.length(),n),mat,parent,p.add(q).multiplyScalar(.5).toArray());
   rod.quaternion.setFromUnitVectors(origin,delta.normalize());return rod;
 };
 const path=(name,points,r,mat,parent=body)=>{
   const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3().fromArray(p)),false,'centripetal');
   const segments=Math.min(low?32:68,Math.max(low?5:10,points.length*(low?2:3)));
   return mesh(name,new T.TubeGeometry(curve,segments,r,low?5:7,false),mat,parent);
 };
 const loft=(name,stations,mat,parent=body)=>{
   const pos=[],uv=[],tri=[];
   for(let i=0;i<stations.length;i++){
     const [z,w,b,t,x=0]=stations[i];
     section.forEach(([sx,sy],j)=>{pos.push(x+sx*w,b+(t-b)*sy,z);uv.push(j/8,i/(stations.length-1));});
   }
   for(let i=0;i<stations.length-1;i++)for(let j=0;j<8;j++){
     const a=i*8+j,b=i*8+(j+1)%8,c=(i+1)*8+j,d=(i+1)*8+(j+1)%8;tri.push(a,b,c,b,d,c);
   }
   for(let j=1;j<7;j++){
     tri.push(0,j+1,j);const n=(stations.length-1)*8;tri.push(n,n+j,n+j+1);
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setIndex(tri);g.computeVertexNormals();return mesh(name,g,mat,parent);
 };
 // Proper independent wheel and steer nodes match the renderer's current
 // suspension/contacts conventions. Keep rigid shell geometry under body.
 for(const side of [-1,1]){
   path('Bent chassis rails',[[side*.56,.17,-1.04],[side*.43,.18,-.55],[side*.38,.17,.50],[side*.56,.19,.90]],.024,frame);
   tube('Outer support rail',[side*.48,.17,-.59],[side*.46,.17,.5],.024,frame);
   tube('Seat support triangulation',[side*.35,.20,-.60],[side*.25,.61,-.54],.015,steel);
   tube('Steering track rod',[side*.2,.25,.63],[side*(halfSpan-.04),.23,.79],.013,alloy);
   for(const z of [-.7,.70])tube('Stub axle brackets',[side*.37,.185,z],[side*(halfSpan-.01),R,z],.025,frame);
 }
 path('Low rear chassis protection',[[ -.62,.197,-.96],[-.56,.197,-1.18],[-.38,.197,-1.270],[.38,.197,-1.270],[.56,.197,-1.18],[.62,.197,-.96]],.021,frame);
 for(const z of [-.86,-.43,.36,.74])tube('Frame crossmember',[-.47,.185,z],[.47,.185,z],.022,frame);
 loft('Stamped floor panel',[[-.60,.37,.135,.17],[.49,.40,.139,.17],[.76,.32,.146,.174]],shell);
 // Keep the seat and steering column legible from both showroom and chase.
 loft('Contoured bucket pan',[[-.56,.255,.33,.42],[-.29,.24,.34,.403],[.00,.218,.33,.39]],shell);
 box('Seat cushion',[0,.418,-.249],[.427,.043,.398],seat);
 // A sculpted backrest: narrow lumbar, wider shoulder and softened head
 // region. Loft stations are rotated onto the vertical seat axis.
 const back=loft('Contoured reclining seat shell',[[.0,.205,.028,.096],[.15,.230,.044,.110],[.34,.245,.078,.144],[.48,.210,.114,.164],[.59,.171,.15,.185],[.62,.147,.164,.181]],shell);
 back.rotation.x=-Math.PI/2;back.position.set(0,.396,-.453);
 const backPad=loft('Contoured upholstery insert',[[.018,.166,.009,.036],[.17,.190,.026,.060],[.36,.201,.059,.103],[.48,.172,.098,.125],[.577,.142,.132,.155]],seat);
 backPad.rotation.x=-Math.PI/2;backPad.position.set(0,.396,-.453);
 for(const side of [-1,1]){
   loft('Formed seat bolster',[[-.58,.062,.40,.76,side*.215],[-.38,.061,.38,.51,side*.218],[-.05,.037,.37,.456,side*.213]],seat);
   const pedal=group(side>0?'pedal_brake':'pedal_throttle',body,[side*.176,.22,.72]);
   const pad=box('Pedal plate',[0,.035,.08],[.12,.134,.022],alloy,pedal);pad.rotation.x=-.28;
   for(let i=0;i<(low?1:3);i++)box('Pedal traction strips',[0,.012+i*.027,.094],[.095,.007,.008],trim,pedal);
 }
 tube('Steering column',[0,.20,.58],[0,.70,.16],.017,steel);
 const steer=group('steering_wheel',body,[0,.70,.16]);
 path('Steering rim',[[-.175,0,0],[-.15,.106,0],[0,.155,0],[.15,.106,0],[.175,0,0],[.123,-.112,0],[-.123,-.112,0],[-.175,0,0]],.022,trim,steer);
 for(const xyz of [[-.146,0,0],[.146,0,0],[0,-.111,0]])tube('Steering spoke',[0,0,0],xyz,.013,alloy,steer);
 box('Steering centre',[0,.004,.013],[.09,.077,.024],shell,steer);
 box('Race telemetry display',[0,.071,.025],[.109,.033,.022],display,steer);
 tube('Driven rear axle',[-halfSpan,R,-.8],[halfSpan,R,-.8],.019,steel);
 for(const s of [-1,1])box('Rear bearing housing',[s*.43,R,-.8],[.075,.095,.105],alloy);
 for(const front of [true,false])for(const s of [-1,1]){
   const postfix=(front?'f':'r')+(s>0?'l':'r');
   const z=front?.80:-.80,y=R,x=s*halfSpan;
   const steerNode=front?group('steer_'+postfix,body,[x,y,z]):body;
   const wheel=group('wheel_'+postfix,steerNode,front?[0,0,0]:[x,y,z]);
   const w=front?.242:.316;
   const makeLathe=(a,n)=>new T.LatheGeometry(a.map(([h,r])=>new T.Vector2(r*R,h*w)),n).rotateZ(Math.PI/2);
   const ratio=trail?.953:1;
   mesh('Tyre casing',makeLathe([[-.5,.59],[-.5,.78],[-.41,.92*ratio],[-.25,ratio],[.25,ratio],[.41,.92*ratio],[.5,.78],[.5,.59],[-.5,.59]],low?16:32),tyre,wheel);
   mesh('Dished rim',makeLathe([[-.49,.58],[-.42,.65],[-.36,.57],[.36,.57],[.42,.65],[.49,.58],[-.49,.58]],low?12:22),alloy,wheel);
   tube('Hub and lock nut',[-w*.50,0,0],[w*.50,0,0],.045,metal,wheel,low?8:12);
   for(const face of [-1,1])for(let i=0;i<(low?3:6);i++){
     const a=i*2*Math.PI/(low?3:6),y=Math.cos(a),z=Math.sin(a);
     tube('Wheel spoke',[face*w*.40,y*.03,z*.03],[face*w*.47,y*R*.60,z*R*.60],.013,metal,wheel,6);
   }
   if(trail){
     const k=low?12:20;
     for(let i=0;i<k;i++){
       const a=i*2*Math.PI/k,part=box('Staggered tread block',[i%2===0?.037:-.037,.963*R*Math.cos(a),.963*R*Math.sin(a)],[w*.72,.016,.047],tyre,wheel);
       part.rotation.x=a;
     }
   }
 }
 group('driver_eye',body,[0,1.20,-.28]);group('driver_mount',body,[0,0,0]);group('exhaust_mount',body,[.32,.37,-1.17]);
 const kit={low,m,box,loft,tube,path};
 if(id==='razor-01'||id==='ion-02')buildRazorIon(id,kit);
 if(id==='trail-03'||id==='aero-04')buildTrailAero(id,kit);
 if(id==='drift-05'||id==='forge-06')buildApexTerra(id,kit);

 // Batch by material in local coordinates under each articulation joint.
 // The rig still sees exactly four wheels, two steer pivots, rim and pedals.
 function batch(parent){
   for(const o of [...parent.children])if(o.isGroup)batch(o);
   const batches=new Map();
   for(const o of parent.children)if(o.isMesh){if(!batches.has(o.material))batches.set(o.material,[]);batches.get(o.material).push(o);}
   for(const [mat,parts] of batches){
     const source=parts.map(o=>{o.updateMatrix();return (o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()).applyMatrix4(o.matrix);});
     const merged=mergeGeometries(source);if(!merged)throw Error('Concept mesh batch '+id);
     const indexed=mergeVertices(merged,1e-5);merged.dispose();source.forEach(g=>g.dispose());
     parts.forEach(o=>{o.removeFromParent();o.geometry.dispose();});
     const item=new T.Mesh(indexed,mat);item.name=mat.name;parent.add(item);
   }
 }
 batch(body);
 root.userData.features=[...features];
 root.updateMatrixWorld(true);
 return root;
}
