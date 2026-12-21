import {BOWLING_VENUE} from './bowlingVenueLayout.mjs';

// The seating and mechanical return are a bounded Championship-only visual set.
function buildLounge(T,scene,{box,mat,geometry,material}){
 const lounge=BOWLING_VENUE.loungeCenter,table=BOWLING_VENUE.tableCenter;
 const fabric=mat(0x713f31,.89,.02),fabricEdge=mat(0x815043,.83,.02);
 const leather=mat(0x61372d,.84,.03),base=mat(0x242729,.72,.32),wood=mat(0x634338,.62,.18);
 const brass=mat(0x977957,.34,.61),darkPad=mat(0x374441,.75,.13);
 const add=(g,m,x,y,z)=>{const o=new T.Mesh(geometry(g),m);o.position.set(x,y,z);scene.add(o);return o;};
 function sector(r0,r1,from,to,height,m,y,rounded=.022){
   const shape=new T.Shape(), segments=12;
   for(let i=0;i<=segments;i++){
     const t=from+(to-from)*i/segments, x=r1*Math.cos(t), z=-r1*Math.sin(t);
     if(!i)shape.moveTo(x,z);else shape.lineTo(x,z);
   }
   for(let i=segments;i>=0;i--){
     const t=from+(to-from)*i/segments;shape.lineTo(r0*Math.cos(t),-r0*Math.sin(t));
   }
   shape.closePath();
   return add(new T.ExtrudeGeometry(shape,{depth:height,steps:1,bevelEnabled:rounded>0,bevelSegments:2,bevelThickness:rounded,bevelSize:rounded}).rotateX(-Math.PI/2),m,lounge[0],y,lounge[2]);
 }
 const head=1.14,tail=4.91,pieces=7,step=(tail-head)/pieces;
 sector(.91,1.51,head,tail,.10,base,.009,.017);
 sector(.92,1.50,head,tail,.26,wood,.118,.019);
 sector(.95,1.49,head,tail,.028,brass,.358,.005);
 for(let i=0;i<pieces;i++){
  const start=head+i*step+.016,end=head+(i+1)*step-.016;
  sector(.89,1.50,start,end,.078,i%2?fabric:fabricEdge,.404,.032);
  sector(1.35,1.52,start,end,.48,leather,.451,.038);
 }
 sector(1.36,1.52,head,tail,.043,fabricEdge,.942,.022);
 const {returnX:x,returnRack}=BOWLING_VENUE;
 const rubber=mat(0x252e31,.89,.03),metal=mat(0x4e5351,.43,.48),edge=mat(0x167879,.45,.38);
 const push=(y,z)=>box(metal,.095,.30,.19,x,y,z);
 for(const z of [2.66,4.34,5.10])push(.13,z);
 box(base,.73,.51,1.03,x,.225,2.61);
 box(rubber,.66,.13,1.04,x,.425,2.67);
 box(edge,.61,.054,.33,x,.513,2.995);
 box(base,.70,.16,1.45,x,.306,4.82);
 box(rubber,.64,.048,1.37,x,.376,4.84);
 const ramp=new T.Mesh(geometry(new T.BoxGeometry(.63,.040,.72)),rubber);
 ramp.position.set(x,.343,3.80);ramp.rotation.x=-.135;scene.add(ramp);
 for(const direction of [-1,1]){
  box(brass,.052,.073,1.39,x+direction*.326,.398,4.84);
  const slope=new T.Mesh(geometry(new T.BoxGeometry(.055,.054,.69)),brass);
  slope.position.set(x+direction*.326,.379,3.80);slope.rotation.x=-.135;scene.add(slope);
 }
 box(metal,.62,.10,.076,x,.439,4.80);
 box(rubber,.62,.105,.08,x,.439,5.51);
 const reserve=add(new T.SphereGeometry(.27,22,14),darkPad,x,returnRack[1]-.025,5.20);
 reserve.rotation.set(.5,1.2,0);
 // Keep the horizontal rack trim away from the playable foul line and feet.
 box(edge,.53,.040,.18,x,.348,5.49);
 add(new T.CylinderGeometry(.28,.32,.058,36),base,table[0],.027,table[2]).scale.set(1.0,1,.78);
 add(new T.CylinderGeometry(.093,.144,.55,24),base,table[0],.317,table[2]);
 add(new T.CylinderGeometry(.56,.54,.082,46),wood,table[0],.625,table[2]).scale.set(1.03,1,.76);
 add(new T.CylinderGeometry(.573,.573,.029,46),brass,table[0],.616,table[2]).scale.set(1.03,1,.76);
 add(new T.CylinderGeometry(.537,.54,.019,46),leather,table[0],.674,table[2]).scale.set(1.03,1,.76);
}
// Render-only Lane 01 set. Nothing here participates in pin or ball physics.
export function buildBowlingChampionshipArena(T,scene,{box,mat,geometry,material}){
 const shell=mat(0x101820,.81), trim=mat(0x283238,.56,.35);
 const amber=mat(0xffb86b,.45,.06,0xf19843,1.15), ivory=mat(0xffe7bc,.6,.05,0xc5995c,.24);
 const wood=mat(0x674437,.68), aisle=mat(0x342c2d,.76), tan=mat(0x4b3730,.64);
 const mesh=new T.Object3D();
 const batches=[];
 function repeat(m,w,h,d,points){
   const batch=new T.InstancedMesh(geometry(new T.BoxGeometry(w,h,d)),m,points.length);
   for(let i=0;i<points.length;i++){mesh.position.set(...points[i]);mesh.updateMatrix();batch.setMatrixAt(i,mesh.matrix);}
   batch.instanceMatrix.needsUpdate=true;scene.add(batch);batches.push(batch);
 }
 const sides=[-1,1];
 box(shell,25,6.4,.44,0,2.72,-24.1);
 box(trim,25,.29,.39,0,4.85,-23.75);
 box(amber,25,.035,.05,0,4.66,-23.52);
 box(shell,25,.22,31,0,5.68,-8.3);
 box(wood,24,1.16,.22,0,3.82,-23.58);
 repeat(tan,.06,.93,.06,Array.from({length:81},(_,i)=>[(i-40)*.28,3.89,-23.43]));
 repeat(trim,.28,.22,27,sides.map(s=>[s*2.83,5.42,-8.3]));
 repeat(ivory,.17,.043,27,sides.map(s=>[s*2.83,5.28,-8.3]));
 repeat(trim,.22,4.24,.26,sides.flatMap(s=>[6,1,-4,-9,-14,-19,-23].map(z=>[s*5.18,2.10,z])));
 repeat(amber,.039,3.65,.072,sides.flatMap(s=>[-4,-9,-14,-19,-23].map(z=>[s*5.06,2.06,z])));
 repeat(aisle,1.86,.08,26.2,sides.map(s=>[s*3.56,-.148,-8.4]));
 repeat(trim,1.64,1.11,.58,[-6.65,-4.31,4.31,6.65].map(x=>[x,2.2,-23.43]));
 repeat(shell,1.48,.93,.036,[-6.65,-4.31,4.31,6.65].map(x=>[x,2.2,-23.13]));
 repeat(amber,1.44,.03,.024,[-6.65,-4.31,4.31,6.65].map(x=>[x,2.63,-23.10]));
 // Original rasterized signage, baked once per arena instance (no network assets).
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=240;
 const ctx=canvas.getContext('2d');let texture;
 if(ctx){
   ctx.fillStyle='#162027';ctx.fillRect(0,0,1024,240);
   ctx.strokeStyle='#ab794a';ctx.lineWidth=4;ctx.strokeRect(10,10,1004,220);
   ctx.fillStyle='#e7be86';ctx.font='bold 29px system-ui,sans-serif';ctx.textAlign='center';
   ctx.fillText('TONPLAYGRAM  •  CHAMPIONSHIP LANES',512,61);
   ctx.fillStyle='#fff0da';ctx.font='bold 85px system-ui,sans-serif';ctx.fillText('BOWLING ROYALE',512,155);
   ctx.fillStyle='#e7be86';ctx.font='bold 25px system-ui,sans-serif';ctx.fillText('LANE 01   /   TEN-PIN',512,213);
   texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
   const panel=new T.Mesh(geometry(new T.PlaneGeometry(6.9,1.617)),material(new T.MeshBasicMaterial({map:texture,toneMapped:false})));
   panel.position.set(0,3.83,-23.10);scene.add(panel);
 }
 buildLounge(T,scene,{box,mat,geometry,material});
 return ()=>{for(const batch of batches)batch.dispose();texture?.dispose();};
}
