import {skanderbeg} from './skanderbegModel.mjs';
/** Original game meshes, not Google/Sketchfab extracts. All lengths are metres.
 * Tessellation is dependency-free so the exact runtime vertices can be tested
 * and exported as GLB without a browser or a model service. */
export const MATERIALS = Object.freeze({
  stone: { color: 0xcabda5, roughness: .86, metalness: 0 },
  pale: { color: 0xeee5d2, roughness: .76, metalness: 0 },
  shadow: { color: 0x343c3b, roughness: .69, metalness: .05 },
  roof: { color: 0x667e7d, roughness: .51, metalness: .38 },
  glass: { color: 0x365e6a, roughness: .21, metalness: .62 },
  bronze: { color: 0x514b3e, roughness: .63, metalness: .72 },
  gold: { color: 0xb09560, roughness: .54, metalness: .55 },
  purple: { color: 0x655569, roughness: .36, metalness: .48 },
  tile: { color: 0xa06b50, roughness: .89, metalness: 0 },
  slate: { color: 0x384b54, roughness: .42, metalness: .4 },
  coral: { color: 0xce7357, roughness: .78, metalness: 0 },
  blue: { color: 0x79a9b1, roughness: .72, metalness: .04 }
});
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>{const d=Math.hypot(...a);return d>1e-12?a.map(v=>v/d):[0,1,0];};
const add=(a,b,s=1)=>a.map((v,i)=>v+b[i]*s);
const turn=(p,yaw)=>[p[0]*Math.cos(yaw)+p[2]*Math.sin(yaw),p[1],-p[0]*Math.sin(yaw)+p[2]*Math.cos(yaw)];
class Builder {
  parts=new Map();
  tri(material,a,b,c,normals) {
    const n=cross(sub(b,a),sub(c,a));
    if(Math.hypot(...n)<1e-9)return;
    if(!MATERIALS[material])throw new Error(`Unknown material ${material}`);
    if(!this.parts.has(material))this.parts.set(material,{material,positions:[],normals:[]});
    const out=this.parts.get(material), normal=unit(n);
    [a,b,c].forEach((p,i)=>{out.positions.push(...p);out.normals.push(...(normals?.[i]||normal));});
  }
  quad(m,a,b,c,d){this.tri(m,a,b,c);this.tri(m,a,c,d);}
  box(m,w,h,d,x=0,y=0,z=0,yaw=0){
    const p=(a,b,c)=>add(turn([a*w/2,b*h/2,c*d/2],yaw),[x,y,z]);
    for(const f of [
      [[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],
      [[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]],
      [[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],
      [[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
      [[1,-1,1],[1,1,1],[-1,1,1],[-1,-1,1]],
      [[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]]
    ])this.quad(m,...f.map(v=>p(...v)));
  }
  tube(m,a,b,ra,rb=ra,segments=12){
    const axis=unit(sub(b,a)), len=Math.hypot(...sub(b,a));
    if(len<1e-8)return;
    const u=unit(cross(axis,Math.abs(axis[1])>.9?[0,0,1]:[0,1,0])),v=cross(axis,u);
    const ring=(p,r,i)=>add(p,add(u.map(k=>k*Math.cos(i*2*Math.PI/segments)),v,Math.sin(i*2*Math.PI/segments)),r);
    for(let i=0;i<segments;i++){
      const p=ring(a,ra,i),q=ring(a,ra,i+1),r=ring(b,rb,i+1),s=ring(b,rb,i);
      const smooth=j=>unit(add(add(u.map(k=>k*Math.cos(j*2*Math.PI/segments)),v,Math.sin(j*2*Math.PI/segments)),axis,(ra-rb)/len));
      const ni=smooth(i),nj=smooth(i+1);
      this.tri(m,p,q,r,[ni,nj,nj]);this.tri(m,p,r,s,[ni,nj,ni]);
      this.tri(m,a,q,p);this.tri(m,b,s,r);
    }
  }
  sphere(m,center,radii,segments=20,rings=12,hemisphere=false){
    const point=(i,j)=>{const theta=i*(hemisphere?Math.PI/2:Math.PI)/rings, phi=j*2*Math.PI/segments;
      const p=[radii[0]*Math.sin(theta)*Math.cos(phi),radii[1]*Math.cos(theta),radii[2]*Math.sin(theta)*Math.sin(phi)];
      return {p:add(center,p),n:unit(p.map((v,k)=>v/(radii[k]*radii[k])))};};
    const triangle=(a,b,c)=>{
      if(dot(cross(sub(b.p,a.p),sub(c.p,a.p)),sub(a.p,center))<0)[b,c]=[c,b];
      this.tri(m,a.p,b.p,c.p,[a.n,b.n,c.n]);
    };
    for(let i=0;i<rings;i++)for(let j=0;j<segments;j++){
      const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
      triangle(a,b,c);triangle(a,c,d);
    }
  }
  frustum(m,w,d,y,h,topW,topD,x=0,z=0,yaw=0){
    const lo=[[-w/2,0,-d/2],[-w/2,0,d/2],[w/2,0,d/2],[w/2,0,-d/2]].map(p=>add(turn(p,yaw),[x,y,z]));
    const hi=[[-topW/2,h,-topD/2],[-topW/2,h,topD/2],[topW/2,h,topD/2],[topW/2,h,-topD/2]].map(p=>add(turn(p,yaw),[x,y,z]));
    for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(m,lo[i],lo[j],hi[j],hi[i]);}
    this.quad(m,...hi);this.quad(m,...lo.slice().reverse());
  }
  finish(id,lod){
    const meshes=[...this.parts.values()];
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    let triangles=0;
    for(const mesh of meshes){triangles+=mesh.positions.length/9;for(let i=0;i<mesh.positions.length;i++){const k=i%3;min[k]=Math.min(min[k],mesh.positions[i]);max[k]=Math.max(max[k],mesh.positions[i]);}}
    return {id,lod,meshes,bounds:{min,max},triangles};
  }
}
function clock(b,detail){
  for(let i=0;i<3;i++)b.box('stone',7.4-i*.45,.3,7.4-i*.45,0,.15+i*.3,0);
  b.box('stone',6,23.8,6,0,12.8,0);
  if(detail)for(let y=1.5;y<24.5;y+=1.15)b.box('pale',6.04,.055,6.04,0,y,0);
  b.box('pale',7.7,.65,7.7,0,25.05,0);
  b.box('pale',6.45,5.2,6.45,0,27.9,0);
  b.box('stone',7.5,.5,7.5,0,30.75,0);
  b.frustum('roof',7.5,7.5,31,3.7,.2,.2);
  b.tube('gold',[0,34.65,0],[0,35.2,0],.08,.035,8);
  for(let side=0;side<4;side++){
    const yaw=side*Math.PI/2, p=(x,y,z)=>turn([x,y,z],yaw);
    b.tube('gold',p(0,28.55,3.24),p(0,28.55,3.30),1.24,1.24,detail?32:16);
    b.tube('pale',p(0,28.55,3.30),p(0,28.55,3.34),1.12,1.12,detail?32:16);
    const hand=(x,y,w,h)=>{const c=p(x,y,3.4);b.box('shadow',w,h,.06,...c,yaw);};
    hand(0,28.9,.10,.74);hand(.3,28.55,.68,.11);
    if(detail){
      for(let i=0;i<12;i++){const a=i*Math.PI/6,c=p(Math.sin(a)*.97,28.55+Math.cos(a)*.97,3.39);b.box('shadow',.08,.15,.05,...c,yaw);}
      for(let x=-3.5;x<=3.5;x+=.7){const c=p(x,25.85,3.6);b.box('roof',.10,.95,.10,...c,yaw);}
      const c=p(0,26.3,3.6);b.box('roof',7.2,.1,.12,...c,yaw);
      for(const y of [7,13,19]){const c=p(0,y,3.03);b.box('shadow',.65,1.6,.07,...c,yaw);}
    }
  }
}
// The porch shares its six original columns and roof with both LODs.
// Add open voussoirs under the lintel, with a shaded underside visible
// through each span. The tile accents are a geometric interpretation.
function mosqueArcade(b){
  for(let i=0;i<6;i++){
    const x=-7+i*2.8;
    b.box('stone',.77,.38,.77,x,.54,9);
    b.box('stone',.59,.16,.59,x,3.87,9);
    b.box('pale',.75,.13,.75,x,4.01,9);
    if(i===5)continue;
    const arch=(j,r,z)=>[x+1.4+r*Math.cos(j*Math.PI/12),4.06+r*Math.sin(j*Math.PI/12),z];
    for(let j=0;j<12;j++){
      const key=j%2?'stone':'pale';
      const a=arch(j,1.145,9.23),d=arch(j+1,1.145,9.23);
      const e=arch(j,1.145,8.78),h=arch(j+1,1.145,8.78);
      const l=arch(j,1.34,9.23),r=arch(j+1,1.34,9.23);
      b.quad(key,a,l,r,d);
      b.quad('stone',a,d,h,e);
      b.quad('pale',h,arch(j+1,1.34,8.78),arch(j,1.34,8.78),e);
      b.quad('tile',arch(j,1.265,9.24),arch(j,1.299,9.24),
        arch(j+1,1.299,9.24),arch(j+1,1.265,9.24));
      b.quad('pale',l,[l[0],5.405,9.23],[r[0],5.405,9.23],r);
    }
  }
  b.box('tile',16.18,.09,.17,0,5.56,11.24);
  for(let i=0;i<18;i++)b.box('pale',.22,.21,.3,(i-8.5)*.88,5.76,11.23);
  // Recessed timber doors, stone reveal and two levels of window grilles.
  b.box('stone',2.54,4.15,.17,0,2.4,7.14);
  for(const side of [-1,1]){
    b.box('shadow',1.04,3.67,.09,side*.55,2.19,7.26);
    for(const y of [1.3,3.1])b.box('tile',.78,1.35,.05,side*.55,y,7.34);
    b.box('pale',.06,.43,.06,side*.21,1.96,7.4);
  }
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    b.box('roof',.536,.091,.10,-8.1+Math.cos(a)*1.29,22.69,-3+Math.sin(a)*1.29,Math.PI/2-a);
  }
}
function mosque(b,detail){
  b.box('stone',16,.35,17,0,.175,1);
  b.box('pale',14,7.1,14,0,3.9,0);
  b.box('stone',14.6,.35,14.6,0,7.55,0);
  b.tube('pale',[0,7.6,0],[0,8.7,0],6.75,6.75,detail?32:16);
  b.sphere('roof',[0,8.7,0],[6.75,5.1,6.75],detail?32:16,detail?14:7,true);
  b.tube('pale',[0,13.6,0],[0,15,0],.08,.025,8);
  for(let i=0;i<6;i++)b.tube('pale',[-7+i*2.8,.4,9],[-7+i*2.8,5.5,9],.26,.22,detail?12:6);
  b.box('stone',16.1,.5,5.1,0,5.65,8.7);
  b.frustum('tile',16.8,5.8,5.9,1.8,13.8,1.8,0,8.7);
  b.box('stone',2.5,3.4,2.5,-8.1,1.7,-3);
  b.tube('pale',[-8.1,3.4,-3],[-8.1,23.7,-3],1,.65,detail?20:10);
  b.tube('stone',[-8.1,21.3,-3],[-8.1,21.8,-3],1.5,1.5,detail?24:12);
  b.tube('roof',[-8.1,25.5,-3],[-8.1,30.5,-3],1.15,.015,detail?20:10);
  b.tube('pale',[-8.1,23.7,-3],[-8.1,25.5,-3],.65,.65,12);
  if(detail){
    mosqueArcade(b);
    for(let i=0;i<16;i++){const a=i*Math.PI/8,x=-8.1+Math.cos(a)*1.3,z=-3+Math.sin(a)*1.3;b.tube('roof',[x,21.8,z],[x,22.7,z],.045,.045,5);}
    for(let side=0;side<4;side++)for(const x of [-4,0,4]){
      if(side===0&&x===0)continue;
      const yaw=side*Math.PI/2,p=turn([x,3.6,7.055],yaw);
      for(const dx of [-.27,0,.27])b.box('roof',.035,2.04,.044,...turn([x+dx,3.6,7.119],yaw),yaw);
      for(const y of [3.28,3.93])b.box('roof',1.22,.038,.043,...turn([x,y,7.147],yaw),yaw);
      const edge=i=>turn([x+.655*Math.cos(i*Math.PI/8),4.615+.68*Math.sin(i*Math.PI/8),7.11],yaw);
      for(let i=0;i<8;i++)b.tri('shadow',turn([x,4.615,7.11],yaw),edge(i),edge(i+1));
      b.box('shadow',1.2,2.05,.09,...p,yaw);
      b.box('stone',1.65,.15,.17,...turn([x,2.5,7.1],yaw),yaw);
      for(const dx of [-.7,.7])b.box('stone',.13,2.2,.15,...turn([x+dx,3.65,7.12],yaw),yaw);
    }
  }
}
/** Ground-level programme boxes read as small buildings, not glazed decals.
 * Three existing project-referenced volumes; facade division is illustrative. */
function pyramidGroundPavilion(b,detail,x,z,w,h,d,material,yaw,style){
  const y=.11,left=-w/2,right=w/2,back=-d/2,front=d/2;
  const point=(u,v,q)=>add(turn([u,v,q],yaw),[x,y,z]);
  const face=(m,l,low,r,high,q)=>b.quad(m,point(r,low,q),point(r,high,q),point(l,high,q),point(l,low,q));
  const solid=(...points)=>b.quad(material,...points.map(p=>point(...p)));
  solid([right,0,back],[right,h,back],[right,h,front],[right,0,front]);
  solid([left,0,front],[left,h,front],[left,h,back],[left,0,back]);
  solid([left,h,back],[left,h,front],[right,h,front],[right,h,back]);
  solid([left,0,front],[left,0,back],[right,0,back],[right,0,front]);
  solid([left,0,back],[left,h,back],[right,h,back],[right,0,back]);

  // Preserve the original envelope; different fronts read as individual
  // public-use rooms rather than clones. The glazed surfaces sit in recesses.
  const [l,r,sill,header,door]=style==='recessed-entry'?[-.24,.35,.02,.79,1]
    :style==='ribbon'?[-.36,.36,.31,.74,0]:[-.36,.32,.015,.80,-1];
  const a=l*w,c=r*w,low=sill*h,high=header*h,depth=front-.12;
  face(material,left,0,a,h,front);face(material,c,0,right,h,front);
  face(material,a,0,c,low,front);face(material,a,high,c,h,front);
  face('glass',a,low,c,high,depth);
  // Return edges stay in both LODs so there is no sky hole at oblique angles.
  solid([a,low,depth],[a,high,depth],[a,high,front],[a,low,front]);
  solid([c,low,front],[c,high,front],[c,high,depth],[c,low,depth]);
  solid([a,low,front],[c,low,front],[c,low,depth],[a,low,depth]);
  solid([a,high,depth],[c,high,depth],[c,high,front],[a,high,front]);
  if(detail){
    const step=(c-a)/(style==='ribbon'?4:3),trim=depth+.012;
    for(let u=a+step;u<c-.05;u+=step)face(material,u-.025,low,u+.025,high,trim);
    if(door){
      const u=door<0?a:c-step;
      const head=low+Math.min(high-low-.35,2.12);
      face(material,u,head,u+step,head+.055,trim);
      const pull=door<0?u+step-.18:u+.18;
      face(material,pull-.025,low+.93,pull+.025,low+1.22,trim+.01);
    }else face(material,a,low+.07,c,low+.12,trim);
  }
}
// Each stair has two exposed quads and two triangular returns. The sloping
// shell closes the underside. Continuous skirts meet it along diagonal edges.
function pyramidFlight(b,yaw,width,steps){
  const diagonal=Math.max(Math.abs(Math.sin(yaw)),Math.abs(Math.cos(yaw)));
  const at=(side,i,top=i)=>turn([side*width/2,18*top/steps+.192,(29-22*i/steps)/diagonal],yaw);
  for(let i=0;i<steps;i++){
    const a=at(-1,i),d=at(1,i),left=at(-1,i,i+1),right=at(1,i,i+1);
    const backLeft=at(-1,i+1),backRight=at(1,i+1);
    b.quad('pale',a,d,right,left);
    b.quad('pale',left,right,backRight,backLeft);
    b.tri('pale',a,left,backLeft);
    b.tri('pale',d,backRight,right);
  }
  if(diagonal<.9){
    const seam=(side,t)=>turn([side*width/2,.18+18*t,(29-22*t)/diagonal-width/2-.03],yaw);
    for(const side of [-1,1]){
      const a=at(side,0),d=at(side,steps),lo=seam(side,0),hi=seam(side,1);
      if(side>0)b.quad('pale',lo,hi,d,a);
      else b.quad('pale',lo,a,d,hi);
    }
  }
}

// All muntins taper with their glazed roof bay, on the same sloping plane.
// Separate depths keep the intersections stable when circling the building.
function pyramidRoofBay(b,yaw,sign,detail){
  const point=(u,t,lift)=>turn([sign*(14-10.62*t)+u*(4-3.03*t),.22+18*t+lift,29.04-22*t],yaw);
  function panel(material,l,r,start,end,lift){
    b.quad(material,point(l,start,lift),point(r,start,lift),point(r,end,lift),point(l,end,lift));
  }
  panel('glass',-1,1,0,1,0);
  // Raised concrete returns keep the eight lanterns distinct in silhouette,
  // even when the distant mesh drops the thin glazing bars.
  for(const side of [-1,1]){
    const inner=side*.98,outer=side*1.055;
    panel('pale',Math.min(inner,outer),Math.max(inner,outer),0,1,.18);
    for(const u of [inner,outer]){
      const t=(u===inner)===(side===1)?1:0;
      b.quad('pale',point(u,t,-.09),point(u,1-t,-.09),point(u,1-t,.18),point(u,t,.18));
    }
  }
  if(!detail)return;
  for(const u of [-.94,0,.94])panel('pale',u-.017,u+.017,0,1,.061);
  for(let i=1;i<=12;i++){
    const t=i/13;
    panel('pale',-1,1,t-.0021,t+.0021,.032);
  }
}

function pyramid(b,detail){
  b.frustum('pale',58,58,.18,18,14,14);
  for(let side=0;side<4;side++)for(const sign of [-1,1])pyramidRoofBay(b,side*Math.PI/2,sign,detail);
  b.box('pale',15,.6,15,0,18.5,0);
  // MVRDV's public renovation retains one uninterrupted slide slope and
  // places separate coloured rooms in/above the concrete shell. Approximate
  // local composition, not a claim of a measured pavilion plan.
  for(let side=0;side<8;side++){
    const yaw=side*Math.PI/4;
    if(side===2){
      const slope=(x,y,z)=>turn([x,y,z],yaw);
      b.quad('pale',slope(-1.9,.30,29.2),slope(1.9,.30,29.2),slope(1.9,18.30,7.1),slope(-1.9,18.30,7.1));
      continue;
    }
    pyramidFlight(b,yaw,side%2?3.1:5.7,detail?86:18);
  }
  // Cool shaded glass inside the upper deck replaces the blank roof top.
  b.box('glass',5.1,.09,4.1,0,18.86,1.2);
  pyramidGroundPavilion(b,detail,-22,30,6.8,4.8,6.2,'coral',.08,'park-front');
  pyramidGroundPavilion(b,detail,22,30,6.8,4.6,6.2,'blue',-.08,'recessed-entry');
  pyramidGroundPavilion(b,detail,-30,-18,6.4,4.2,5.7,'gold',-.12,'ribbon');
  // Keep the broad crown/silhouette in both LODs. Frames are near-only.
  for(const [x,y,z,w,h,d,m,yaw] of [
    [-5,18.80,-3.4,5.6,4.1,5.1,'coral',.06],
    [4.1,18.80,-4.7,4.7,3.4,4.5,'blue',.08],
    [7.5,15.80,8.5,5.2,4.0,4.6,'gold',.06]
  ]){
    b.box(m,w,h,d,x,y+h/2,z,yaw);
    const face=(u,v,q)=>add(turn([u,v,q],yaw),[x,y,z]);
    const depth=d/2+.065;
    b.box('glass',w*.73,h*.68,.08,...face(0,h*.48,depth),yaw);
    // Side lights face the two adjacent flights, with narrow reveals in
    // the same painted frame. Keep the back of each room solid.
    for(const side of [-1,1]){
      const pane=(u,v,offset)=>face(side*(w/2+offset),h*v,-side*d*u);
      for(const [l,r] of [[-.32,-.011],[.011,.32]])
        b.quad('glass',pane(l,.24,.016),pane(r,.24,.016),pane(r,.81,.016),pane(l,.81,.016));
      b.quad(m,pane(-.34,.24,.12),pane(.34,.24,.12),pane(.34,.24,0),pane(-.34,.24,0));
    }
    if(detail){
      for(const offset of [-.23,0,.23])b.box(m,.065,h*.68,.075,...face(w*offset,h*.48,depth+.042),yaw);
      b.box(m,w*.74,.08,.10,...face(0,h*.145,depth+.042),yaw);
    }
  }
}
function museum(b,detail){
  // Symmetrical courtyard, projecting portico and original abstract relief panel.
  b.box('pale',92,18,17,0,9,21.5);b.box('pale',92,18,15,0,9,-22.5);
  b.box('pale',18,18,30,-37,9,0);b.box('pale',18,18,30,37,9,0);
  b.box('stone',94,.75,18.2,0,18.25,21.5);
  b.box('stone',94,.75,16,0,18.25,-22.5);
  b.box('stone',18.8,.75,30,-37,18.25,0);b.box('stone',18.8,.75,30,37,18.25,0);
  // Interpret the public museum frontage as a dark, glazed arcade below
  // the upper relief. The real artwork is not included in this model.
  b.box('shadow',49,5,.10,0,3.1,30.06);
  b.box('stone',53,2,5,0,7.2,31);
  b.box('gold',42,7.7,.35,0,12.7,30.23);
  for(let i=0;i<6;i++){const x=-22.5+i*9;b.box('stone',.65,5.1,1,x,3.15,31.8);}
  b.box('pale',49,.21,.40,0,.72,30.21);
  b.box('pale',49,.28,.45,0,5.51,30.23);
  for(let i=0;i<5;i++){
    const x=(i-2)*9;
    b.box('glass',8.2,4.28,.055,x,3.08,30.16);
    if(detail){
      // Share the arcade's dark metal with the mullions (five batches).
      for(let j=-2;j<=2;j++)b.box('shadow',.075,4.28,.075,x+j*1.38,3.08,30.23);
      b.box('shadow',8.2,.09,.075,x,4.46,30.23);
      b.box('pale',8.3,.14,.17,x,1.01,30.30);
    }
  }
  if(detail){
    for(let x=-42;x<=42;x+=3.5){
      b.box('stone',.24,16.5,.18,x,9,30.18);
      b.box('shadow',1.65,2.6,.09,x,7,-30.05);b.box('shadow',1.65,2.6,.09,x,12,-30.05);
    }
    // A non-replica abstract civic relief, deliberately not a copy of "The Albanians" mosaic.
    for(let i=0;i<15;i++){
      const x=-18+i*2.57,h=2.4+(i%4)*.4;
      b.box(i%2?'gold':'pale',.9,h,.12,x,11.2+h/2,30.47);
      b.sphere('gold',[x,11.5+h,30.53],[.42,.46,.1],8,5);
    }
    for(let n=0;n<4;n++)b.box('stone',53+n*1.2,.18,1.3,0,.1+n*.18,34.6-n*1.1);
  }
}
function eyes(b,detail){
  b.box('slate',46,24,32,0,12,0);
  b.frustum('glass',27,24,24,107,33,28);
  b.box('slate',33.4,1.3,28.4,0,131.5,0);
  b.frustum('slate',33.4,28.4,132.15,2.85,28,21);
  const floors=detail?31:12;
  for(let i=0;i<floors;i++){
    const y=24+(107*i)/floors,t=(y-24)/107,w=27+6*t,d=24+4*t;
    b.box('slate',w+.4,.28,d+.4,0,y,0);
  }
  if(detail)for(let side=0;side<4;side++){
    const yaw=side*Math.PI/2,half=side%2?12:13.5;
    for(let i=-7;i<=7;i++){
      const x=i*(half*2/15),a=turn([x,24,side%2?13.65:12.15],yaw),c=turn([x*1.22,132+(i%3)*.55,side%2?16.65:14.15],yaw);
      b.tube(i%4?'slate':'gold',a,c,.15,.18,4);
    }
    for(let floor=1;floor<6;floor++)for(let x=-(side%2?12:20);x<=(side%2?12:20);x+=4){
      const p=turn([x,floor*3.8,side%2?23.06:16.06],yaw);
      b.box('glass',3.3,2.7,.08,...p,yaw);
    }
  }
}
const BUILDERS={clock,mosque,pyramid,museum,eyes,skanderbeg};
export const NATIVE_MODEL_IDS=Object.freeze(Object.keys(BUILDERS));
export function buildNativeModel(id,lod='near'){
  if(!Object.hasOwn(BUILDERS,id))throw new Error(`Unknown native landmark ${id}`);
  if(!['near','far'].includes(lod))throw new Error('LOD must be near or far');
  const b=new Builder();BUILDERS[id](b,lod==='near');return b.finish(id,lod);
}
