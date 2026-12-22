import {BOWLING_VENUE,BOWLING_DISPLAY} from './bowlingVenueLayout.mjs';

// The seating and mechanical return are a bounded Championship-only visual set.
function buildLounge(T,scene,{box,mat,geometry,material}){
 const lounge=BOWLING_VENUE.loungeCenter,table=BOWLING_VENUE.tableCenter;
 const fabric=mat(0x3f5051,.89,.02),fabricEdge=mat(0x4b6060,.83,.02);
 const leather=mat(0x354548,.84,.03),base=mat(0x242729,.72,.32),wood=mat(0x5d493a,.62,.18);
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
 box(rubber,.32,.048,1.37,x,.376,4.84);
 const ramp=new T.Mesh(geometry(new T.BoxGeometry(.31,.040,.72)),rubber);
 ramp.position.set(x,.343,3.80);ramp.rotation.x=-.135;scene.add(ramp);
 for(const direction of [-1,1]){
  box(brass,.052,.073,1.39,x+direction*.155,.398,4.84);
  const slope=new T.Mesh(geometry(new T.BoxGeometry(.055,.054,.69)),brass);
  slope.position.set(x+direction*.155,.379,3.80);slope.rotation.x=-.135;scene.add(slope);
 }
 box(metal,.62,.10,.076,x,.439,4.80);
 box(rubber,.62,.105,.08,x,.439,5.51);
 const reserve=add(new T.SphereGeometry(BOWLING_DISPLAY.ballRadius,22,14),darkPad,x,returnRack[1],5.20);
 reserve.rotation.set(.5,1.2,0);
 // Keep the horizontal rack trim away from the playable foul line and feet.
 box(edge,.53,.040,.18,x,.348,5.49);
 add(new T.CylinderGeometry(.28,.32,.058,36),base,table[0],.027,table[2]).scale.set(1.0,1,.78);
 add(new T.CylinderGeometry(.093,.144,.55,24),base,table[0],.317,table[2]);
 add(new T.CylinderGeometry(.56,.54,.082,46),wood,table[0],.625,table[2]).scale.set(.79,1,.75);
 add(new T.CylinderGeometry(.573,.573,.029,46),brass,table[0],.616,table[2]).scale.set(.79,1,.75);
 add(new T.CylinderGeometry(.537,.54,.019,46),leather,table[0],.674,table[2]).scale.set(.79,1,.75);
}
// Original deterministic texture artwork; no network assets or runtime downloads.
function makeSurface(T,type){
 const canvas=document.createElement('canvas');
 canvas.width=type==='maple'?896:256;canvas.height=type==='maple'?1024:256;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 let state=43102;const rand=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
 if(type==='maple'){
  for(let i=0;i<28;i++){
   const x=i*32,k=Math.floor(rand()*11)-5;
   ctx.fillStyle=`rgb(${196+k},${151+k},${104+k})`;ctx.fillRect(x,0,32,1024);
   for(let j=0;j<80;j++){
    const gx=x+rand()*32,y=rand()*1024,l=35+rand()*260;
    ctx.strokeStyle=rand()>.55?'rgba(91,52,23,.12)':'rgba(255,226,183,.17)';
    ctx.lineWidth=.5+rand()*.85;ctx.beginPath();ctx.moveTo(gx,y);ctx.bezierCurveTo(gx+.6,y+l*.32,gx-.8,y+l*.65,gx+.4,y+l);ctx.stroke();
   }
   ctx.fillStyle='rgba(82,52,29,.25)';ctx.fillRect(x,0,.75,1024);
   for(let y=(i*137)%410;y<1024;y+=410)ctx.fillRect(x,y,32,1);
  }
 }else{
  ctx.fillStyle='#344447';ctx.fillRect(0,0,256,256);
  for(let y=0;y<256;y+=3)for(let x=0;x<256;x+=3){
   const shade=Math.floor(rand()*18)+49;ctx.fillStyle=`rgb(${shade},${shade+10},${shade+11})`;ctx.fillRect(x,y,2,2);
  }
  ctx.strokeStyle='rgba(173,147,107,.27)';ctx.lineWidth=1;
  for(let i=-256;i<512;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+256,256);ctx.stroke();}
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;tex.wrapS=tex.wrapT=T.RepeatWrapping;return tex;
}

// Render-only alley. Keep existing simulation, lane dimensions, approach,
// collision and animated return path untouched. Side lanes are scenery only.
export function buildBowlingChampionshipArena(T,scene,{box,mat,geometry,material}){
 const shell=mat(0x303c40,.88), trim=mat(0x435157,.53,.26), wall=mat(0x525c60,.81);
 const cream=mat(0xdad3c4,.78), ivory=mat(0xffe9c8,.60,.05,0xffe9c8,.75);
 const maple=makeSurface(T,'maple'),carpet=makeSurface(T,'carpet');
 const laneMat=material(new T.MeshStandardMaterial({color:0xffffff,map:maple,roughness:.38,metalness:.015}));
 const carpetMat=material(new T.MeshStandardMaterial({color:0xffffff,map:carpet,roughness:.96}));
 const ash=mat(0xab8b67,.58),charcoal=mat(0x252b2e,.80),gutter=mat(0x252a2c,.37,.4);
 const blue=mat(0x277679,.50,.05,0x277679,.16),metal=mat(0x696f6b,.45,.45);
 const mesh=new T.Object3D(),batches=[];
 function repeat(m,w,h,d,points){const batch=new T.InstancedMesh(geometry(new T.BoxGeometry(w,h,d)),m,points.length);
  for(let i=0;i<points.length;i++){mesh.position.set(...points[i]);mesh.updateMatrix();batch.setMatrixAt(i,mesh.matrix);}
  batch.instanceMatrix.needsUpdate=true;scene.add(batch);batches.push(batch);}
 function surface(m,w,d,x,y,z,u=1,v=1){
  const g=new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),a=g.getAttribute('uv');
  for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*u,a.getY(i)*v);
  const o=new T.Mesh(geometry(g),m);o.position.set(x,y,z);scene.add(o);
 }
 const sideCenters=[-2.55,2.55,-7.9,7.9], sides=[-1,1];
 box(wall,25,6.4,.44,0,2.72,-24.1);
 box(cream,25,.22,31,0,5.68,-8.3);
 box(trim,25,.12,.21,0,4.74,-23.52);
 box(ash,24,1.09,.21,0,3.82,-23.58);
 repeat(charcoal,.055,.88,.055,Array.from({length:79},(_,i)=>[(i-39)*.28,3.89,-23.43]));
 repeat(trim,.22,4.95,.24,sides.flatMap(s=>[6,1,-4,-9,-14,-19,-23].map(z=>[s*5.18,2.46,z])));
 repeat(ivory,.042,3.92,.055,sides.flatMap(s=>[-4,-9,-14,-19,-23].map(z=>[s*5.04,2.2,z])));
 // Broad suspended acoustic ceiling sections and evenly spaced flush luminaires.
 repeat(shell,3.16,.11,27,[-8,0,8].map(x=>[x,5.37,-8.3]));
 repeat(cream,2.83,.055,.78,[-8,0,8].flatMap(x=>Array.from({length:8},(_,i)=>[x,5.28,4.5-i*3.62])));
 repeat(ivory,2.61,.031,.53,[-8,0,8].flatMap(x=>Array.from({length:8},(_,i)=>[x,5.24,4.5-i*3.62])));
 repeat(trim,.14,.13,27,[-9.76,-6.24,-1.76,1.76,6.24,9.76].map(x=>[x,5.33,-8.3]));
 repeat(cream,.18,4.34,27,sides.map(s=>[s*11.08,2.19,-8.3]));
 repeat(ash,.113,1.10,27,sides.map(s=>[s*10.97,.51,-8.3]));
 // Metric lane surfaces and full approach (5 m), no collision participation.
 const W=BOWLING_DISPLAY.laneWidth,L=BOWLING_DISPLAY.laneLength,CZ=BOWLING_DISPLAY.deckCenterZ,S=BOWLING_DISPLAY.releaseZ,A=BOWLING_DISPLAY.approachLength;
 surface(laneMat,W,L,0,.001,CZ,1,2.7);
 surface(laneMat,2.52,A,0,-.038,S+A/2,2.4,.7);
 for(const x of sideCenters){
   box(ash,W,.11,L,x,-.054,CZ);
   surface(laneMat,W,L,x,.002,CZ,1,2.7);
   // Leave return mechanism and main player circulation clear in the near approaches.
   if(Math.abs(x)>4)surface(laneMat,W,A,x,-.038,S+A/2,1,.7);
   repeat(gutter,.235,.12,L,sides.map(s=>[x+s*(W/2+.1175),-.08,CZ]));
   repeat(ash,.10,.13,L,sides.map(s=>[x+s*(W/2+.29),.014,CZ]));
   box(charcoal,1.92,2.2,.29,x,.92,-17.16);
   box(blue,1.98,.10,.26,x,2.16,-17.0);
   box(charcoal,W,.008,.045,x,.005,S);
 }
 // Carpet restricted to circulation areas, not the playable approach.
 for(const s of sides)surface(carpetMat,1.42,19.16,s*4.03,-.039,-7.28,.75,7.4);
 surface(carpetMat,2.90,4.15,-4.65,-.037,6.20,1.45,1.5);
 surface(carpetMat,2.90,4.15,4.65,-.037,6.20,1.45,1.5);
 // Ball approach dots, sampled only on the actual existing visual deck.
 repeat(charcoal,.041,.003,.041,[-1,0,1].flatMap(z=>Array.from({length:7},(_,i)=>[(i-3)*.103,.006,3.08+z*.46])));
 // Approximate pinsetter casing and coved accent over central masked wall.
 box(trim,1.94,.20,.25,0,2.43,-17.02);
 box(blue,1.89,.045,.09,0,2.34,-16.87);
 // Original static lane signage; score displays are labelled lane identity only,
 // so they never contradict the actual live HUD scoreboard.
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
 const ctx=canvas.getContext('2d');let texture;
 if(ctx){
  ctx.fillStyle='#203134';ctx.fillRect(0,0,1024,256);
  ctx.strokeStyle='#c4ae8b';ctx.lineWidth=3;ctx.strokeRect(8,8,1008,240);
  ctx.fillStyle='#b9d6d3';ctx.font='bold 26px system-ui,sans-serif';ctx.textAlign='center';ctx.fillText('TONPLAYGRAM  •  BOWLING CLUB',512,66);
  ctx.fillStyle='#fff3dc';ctx.font='bold 94px system-ui,sans-serif';ctx.fillText('BOWLING ROYALE',512,167);
  ctx.fillStyle='#e3caa7';ctx.font='bold 28px system-ui,sans-serif';ctx.fillText('TEN-PIN   /   CHAMPIONSHIP LANES',512,220);
  texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const o=new T.Mesh(geometry(new T.PlaneGeometry(3.24,.81)),material(new T.MeshBasicMaterial({map:texture,toneMapped:false})));
  o.position.set(0,3.45,-17.02);scene.add(o);
 }
 const laneCanvas=document.createElement('canvas');laneCanvas.width=256;laneCanvas.height=128;
 const laneCtx=laneCanvas.getContext('2d');let numberTexture;
 if(laneCtx){
  laneCtx.fillStyle='#203134';laneCtx.fillRect(0,0,256,128);laneCtx.fillStyle='#f0e4d1';laneCtx.font='bold 25px system-ui,sans-serif';laneCtx.textAlign='center';laneCtx.fillText('TONPLAYGRAM',128,45);laneCtx.fillStyle='#a5ddd6';laneCtx.font='bold 44px system-ui,sans-serif';laneCtx.fillText('LANES',128,99);
  numberTexture=new T.CanvasTexture(laneCanvas);numberTexture.colorSpace=T.SRGBColorSpace;
  const displayMat=material(new T.MeshBasicMaterial({map:numberTexture,toneMapped:false}));
  for(const x of sideCenters){box(charcoal,1.60,.84,.15,x,3.34,-17.02);const p=new T.Mesh(geometry(new T.PlaneGeometry(1.48,.72)),displayMat);p.position.set(x,3.34,-16.93);scene.add(p);}
 }
 buildLounge(T,scene,{box,mat,geometry,material});
 return ()=>{for(const batch of batches)batch.dispose();texture?.dispose();numberTexture?.dispose();maple?.dispose();carpet?.dispose();};
}
