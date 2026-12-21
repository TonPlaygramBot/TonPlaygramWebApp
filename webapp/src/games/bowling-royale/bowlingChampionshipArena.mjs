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
 return ()=>{for(const batch of batches)batch.dispose();texture?.dispose();};
}
