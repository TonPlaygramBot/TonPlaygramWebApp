/** Photo-informed original sculpture, based on the credited 2007 and 2017
 * Commons views in docs/tirana-street-life.md. Unseen anatomy is interpreted.
 * Horse faces -Z. Its RIGHT foreleg (+X) is raised; three hooves meet the slab. */
const sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const d=Math.hypot(...a);return a.map(v=>v/(d||1));},dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};

/** Smooth anatomical cross-sections instead of intersecting spherical joints.
 * Each row is [x,y,z,horizontalRadius,otherRadius]. End caps stay flat. */
function loft(b,rows,axis,detail,material='bronze',segments=detail?20:9,deform){
 const rings=[];
 for(let i=0;i<rows.length-1;i++)for(let j=0;j<(detail?3:1);j++){
  const t=j/(detail?3:1),a=rows[Math.max(0,i-1)],c=rows[i],d=rows[i+1],e=rows[Math.min(rows.length-1,i+2)];
  rings.push(c.map((v,k)=>.5*((2*v)+(-a[k]+d[k])*t+(2*a[k]-5*v+4*d[k]-e[k])*t*t+(-a[k]+3*v-3*d[k]+e[k])*t*t*t)));
 }
 rings.push(rows.at(-1));
 const points=rings.flatMap(r=>Array.from({length:segments},(_,i)=>{const a=i*2*Math.PI/segments,rx=Math.max(.006,r[3]),ry=Math.max(.006,r[4]);return axis==='z'?[r[0]+rx*Math.cos(a),r[1]+ry*Math.sin(a),r[2]]:[r[0]+rx*Math.cos(a),r[1],r[2]+ry*Math.sin(a)];})).map(point=>deform?deform(point):point);
 const faces=[],normals=points.map(()=>[0,0,0]);
 const tri=(ia,ib,ic)=>{
  let n=cross(sub(points[ib],points[ia]),sub(points[ic],points[ia]));
  const ring=rings[Math.floor(ia/segments)],rad=sub(points[ia],ring.slice(0,3));
  if(dot(n,rad)<0){[ib,ic]=[ic,ib];n=n.map(v=>-v);}
  if(Math.hypot(...n)<1e-9)return;faces.push([ia,ib,ic]);for(const i of [ia,ib,ic])for(let k=0;k<3;k++)normals[i][k]+=n[k];
 };
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<segments;j++){const a=i*segments+j,c=i*segments+(j+1)%segments,d=c+segments,e=a+segments;tri(a,c,d);tri(a,d,e);}
 const smooth=normals.map(unit);
 for(const f of faces){const normal=unit(cross(sub(points[f[1]],points[f[0]]),sub(points[f[2]],points[f[0]])));b.tri(material,...f.map(i=>points[i]),f.map(i=>dot(normal,smooth[i])>1e-5?smooth[i]:normal));}
 for(const end of [0,rings.length-1]){
  const c=rings[end].slice(0,3),towards=sub(c,rings[end===0?1:end-1].slice(0,3));
  for(let j=0;j<segments;j++){let a=points[end*segments+j],d=points[end*segments+(j+1)%segments];if(dot(cross(sub(a,c),sub(d,c)),towards)<0)[a,d]=[d,a];b.tri(material,c,a,d);}
 }
}

// Split limestone. Derive all six faces from the same lattice so the
// chipped arrises share their endpoints. Keep the underside and bed level.
function roughBlock(b,x,y,z,w,h,d,seed,reviewed) {
 const n=4,size=[w,h,d],centre=[x,y+h/2,z];
 const corner=indices=>{
  const code=seed*137+indices[0]+indices[1]*5+indices[2]*25;
  return indices.map((v,axis)=>{
   const pos=centre[axis]+(v/n-.5)*size[axis];
   const noise=hash(code+axis*43);
   if(v!==0&&v!==n)return pos+(noise-.5)*size[axis]*.112;
   if(axis===1&&y===0&&v===0)return 0;
   const sign=v===0?-1:1;
   const edge=indices.filter(t=>t===0||t===n).length;
   // Deep chips at the corners, shallow fractures on the split faces.
   const erosion=edge===3 ? .043+.058*noise : edge===2 ? .006+.033*noise : 0;
   const outer=axis===0 && Math.abs(x+sign*w/2)>1.3 || axis===2 && Math.abs(z+sign*d/2)>2.35;
   const relief=outer ? .095 : .008;
   return pos+sign*((noise-.43)*relief*2-erosion);
  });
 };
 for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
  const grid=[];
  for(let i=0;i<=n;i++){
   const row=[];
   for(let j=0;j<=n;j++){
    const indices=[];
    indices[axis]=side>0?n:0;indices[(axis+1)%3]=i;indices[(axis+2)%3]=j;
    row.push(corner(indices));
   }
   grid.push(row);
  }
  // Smooth the lighting within each split face, not across its hard
  // stone edges. Keep the original triangulation and chipped silhouette.
  const triangles=[], sums=new Map();
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   const a=grid[i][j],c=grid[i+1][j],d=grid[i+1][j+1],e=grid[i][j+1];
   const p=side===1?[a,c,d,e]:[a,e,d,c];
   if((i+j+seed)%2)p.push(p.shift());
   if(!reviewed){ b.quad('pale',...p);continue; }
   for(const tri of [[p[0],p[1],p[2]],[p[0],p[2],p[3]]]){
    const areaNormal=cross(sub(tri[1],tri[0]),sub(tri[2],tri[0]));
    if(Math.hypot(...areaNormal)<1e-9)continue;
    triangles.push([tri,unit(areaNormal)]);
    for(const vertex of tri){
     const sum=sums.get(vertex)??[0,0,0];
     for(let k=0;k<3;k++)sum[k]+=areaNormal[k];
     sums.set(vertex,sum);
    }
   }
  }
  for(const [tri,flat] of triangles){
   const normals=tri.map(vertex=>{
    const blended=unit(sums.get(vertex));
    const weight=dot(flat,blended)>.2?.68:0;
    return unit(flat.map((v,k)=>v*(1-weight)+blended[k]*weight));
   });
   b.tri('pale',...tri,normals);
  }
 }
}

export const SKANDERBEG_POSE=Object.freeze({slabTop:3.52,raisedForeleg:'right',groundedHooves:[[-.57,3.52,-1.28],[-.62,3.52,1.33],[.68,3.52,1.71]],raisedHoof:[.62,5.1,-1.96],saberTip:[.77,10.94,.38]});

export function skanderbeg(b,detail,reviewed=false){
 // Four unequal courses with broken vertical joints. Keep the broad
 // bedding stones and the cap beneath the original bronze slab.
 for(const [course,[w,d]] of [[4.6,7],[4.11,6.43],[3.93,6.17],[4.02,6.26]].entries()){
  const y=course*.85;
  if(detail){
   const split=(course%2?-.24:.16)+.08*course;
   for(let ix=0;ix<2;ix++){
    const left=ix?split:-w/2,right=ix?w/2:split;
    const cuts=[-d/2,...[1,2,3].map(i=>d*(i/4-.5)+.48*(hash(i+course*15+ix*41)-.5)),d/2];
    for(let iz=0;iz<4;iz++){
     const lo=cuts[iz],hi=cuts[iz+1];
     roughBlock(b,(left+right)/2,y,(lo+hi)/2,right-left-.023,.834,hi-lo-.023,course*91+ix*17+iz*53,reviewed);
    }
   }
  }else b.frustum('pale',w,d,y,.85,w-.14,d-.16);
 }
 // Contact shadows in the fissures, behind the outer faces of the blocks.
 if(detail)b.box('shadow',3.47,3.28,5.69,0,1.64,0);
 b.box('bronze',2.95,.12,4.9,0,3.46,-.03);
 const sph=(p,r,mat='bronze')=>b.sphere(mat,p,r,detail?16:8,detail?10:5);
 const tube=(a,c,r,s=r,mat='bronze')=>b.tube(mat,a,c,r,s,detail?10:6);
 // Barrel, haunches and shoulders share one continuous silhouette.
 loft(b,[[0,6.19,1.89,.08,.18],[0,6.22,1.57,.63,.7],[0,6.14,.96,.83,.92],[0,6.08,.13,.82,.99],[0,6.2,-.62,.71,.94],[0,6.36,-1.08,.56,.79],[0,6.54,-1.34,.2,.4]],'z',detail);
 loft(b,[[0,6.23,-.86,.53,.71],[0,6.63,-1.06,.61,.65],[0,7.2,-1.37,.48,.51],[0,7.78,-1.61,.34,.38],[0,8.17,-1.78,.27,.28],[0,8.29,-1.82,.1,.14]],'y',detail);
 // Long cheek and down-turned muzzle, rather than a round animal head.
 loft(b,[[0,8.3,-1.89,.23,.31],[0,8.14,-2.04,.29,.35],[0,7.86,-2.17,.27,.3],[0,7.5,-2.34,.2,.23],[0,7.31,-2.36,.23,.17],[0,7.22,-2.34,.14,.09]],'y',detail);
 for(const x of [-.22,.22]){
  loft(b,[[x,8.2,-1.76,.13,.11],[x*1.2,8.47,-1.75,.095,.06],[x*1.35,8.64,-1.83,.007,.007]],'y',detail);
  if(detail){sph([x*1.22,8.03,-2.04],[.065,.065,.07],'shadow');sph([x*.96,7.4,-2.49],[.055,.045,.02],'shadow');}
 }
 // Three weight-bearing limbs; asymmetric hocks and one flexed foreleg.
 loft(b,[[-.55,6.35,-.85,.29,.38],[-.56,5.74,-.96,.2,.22],[-.55,4.88,-1.12,.115,.13],[-.58,4.04,-1.29,.08,.095],[-.57,3.72,-1.22,.12,.13]],'y',detail);
 // The lifted forearm changes dominant axis at the knee. Give each
 // section transverse rings to retain its thickness through the bend.
 loft(b,[[.49,6.27,-.77,.261,.32],[.54,6.18,-1.12,.236,.285],[.6,6.1,-1.45,.172,.198],
  [.64,6.03,-1.81,.125,.13],[.67,5.99,-2.095,.154,.163],[.68,5.91,-2.23,.084,.11]],'z',detail,'bronze',detail?15:8);
 loft(b,[[.67,6.09,-2.06,.105,.102],[.68,5.98,-2.098,.153,.16],[.69,5.81,-2.18,.105,.13],
  [.66,5.46,-2.1,.08,.1],[.62,5.25,-1.93,.12,.12]],'y',detail,'bronze',detail?15:8);
 loft(b,[[-.5,6.29,1.27,.34,.48],[-.64,5.55,1.16,.29,.3],[-.7,4.9,.83,.17,.21],[-.54,4.32,1.34,.1,.12],[-.62,3.72,1.35,.105,.12]],'y',detail);
 loft(b,[[.5,6.24,1.36,.36,.47],[.69,5.61,1.65,.29,.34],[.78,5.03,1.44,.16,.17],[.75,4.45,1.72,.095,.12],[.68,3.72,1.76,.1,.12]],'y',detail);
 for(const [x,y,z] of SKANDERBEG_POSE.groundedHooves)loft(b,[[x,y,z-.08,.18,.25],[x,y+.12,z-.03,.16,.21],[x,y+.25,z+.05,.11,.11]],'y',detail);
 loft(b,[[.62,5.1,-1.96,.15,.18],[.62,5.24,-1.94,.17,.21],[.62,5.38,-1.92,.09,.11]],'y',detail);
 loft(b,[[0,6.55,1.64,.17,.16],[.06,6.4,2.09,.21,.2],[.12,5.82,2.27,.23,.16],[.12,5.12,2.58,.19,.15],[-.07,4.71,2.84,.1,.07],[-.22,4.6,2.94,.007,.007]],'y',detail);
 // Fluted mane on the crest of the neck. Separate tapering locks curl
 // forwards on each side, with shorter tips towards the ears.
 loft(b,[[0,6.85,-.65,.13,.09],[0,7.23,-.89,.15,.13],
  [0,7.73,-1.22,.11,.14],[0,8.1,-1.48,.115,.12],[0,8.31,-1.78,.07,.08]],'y',detail,'bronze',detail?12:6);
 if(detail)for(const side of [-1,1]){
  for(let i=0;i<9;i++){
   const t=i/9,y=6.99+1.34*t,z=-.72-.95*t;
   const length=.31-.14*t+.04*Math.sin(i*2);
   loft(b,[[side*.07,y,z,.045,.096],[side*.16,y-.08,z+.042,.065,.094],
    [side*(.35-.18*t),y-length,z-.11,.012,.02]],'y',true,'bronze',6);
  }
  // Flowing locks continue the tail rather than leaving a blunt cone.
  for(let i=0;i<4;i++){
   const u=(i-1.5)/1.5,x=side*(.19-.065*u*u);
   loft(b,[[x*.71,6.28,2.09+u*.105,.045,.05],[.12+x,5.82,2.29+u*.12,.055,.048],
    [.12+.89*x,5.13,2.59+u*.11,.049,.045],[-.08+x*.72,4.74,2.83+u*.09,.04,.032],
    [-.19+.034*i,4.53+.049*i,3.05-.106*u,.006,.008]],'y',true,'bronze',6);
  }
 }
 // Saddle cloth is a draped surface across the barrel; stitched edges in near LOD.
 for(const side of [-1,1]){
  b.quad('bronze',[side*.15,7.14,-.64],[side*.24,7.18,.8],[side*.9,6.3,.75],[side*.82,6.43,-.61]);
  b.quad('bronze',[side*.82,6.43,-.61],[side*.9,6.3,.75],[side*.24,7.18,.8],[side*.15,7.14,-.64]);
  if(detail){tube([side*.83,6.45,-.61],[side*.92,6.32,.74],.045);tube([side*.77,6.46,-.64],[side*.81,6.24,.63],.025);}
 }
 sph([0,7.08,.04],[.62,.2,.8]);
 // Riding boots, bent thighs and feet resting in stirrups.
 for(const side of [-1,1]){
  loft(b,[[side*.36,7.61,.18,.24,.26],[side*.69,7.14,-.21,.28,.27],[side*.87,6.67,-.38,.2,.2],[side*.83,6.19,-.43,.15,.18],[side*.8,5.79,-.63,.13,.16]],'y',detail);
  sph([side*.81,5.7,-.77],[.17,.15,.34]);
  if(detail){tube([side*.95,5.58,-1.01],[side*.95,5.56,-.45],.045);tube([side*.95,5.58,-.48],[side*.95,6.65,-.3],.025);}
 }
 loft(b,[[0,7.32,.11,.44,.37],[0,7.72,.1,.51,.39],[0,8.15,.09,.57,.39],[0,8.57,.08,.6,.37],[0,8.77,.12,.42,.29],[0,8.84,.12,.21,.19]],'y',detail);
 if(detail){
  // Embossed waist sash, collar and fastenings over the tunic.
  loft(b,[[0,7.57,.11,.5,.39],[0,7.61,.10,.54,.417],[0,7.76,.1,.565,.42],
   [0,7.8,.1,.52,.393]],'y',true,'bronze',14);
  loft(b,[[0,8.62,.1,.55,.35],[0,8.78,.12,.43,.31],[0,8.84,.12,.31,.245]],'y',true,'bronze',14);
  for(let i=0;i<6;i++){
   const y=7.93+.105*i;
   b.sphere('bronze',[0,y,-.301],[.049,.043,.035],8,4);
   for(const side of [-1,1])tube([0,y,-.301],[side*.299,y+.035,-.259],.013,.022);
  }
  // Small cuff above each riding boot and a raised band on the muzzle.
  for(const side of [-1,1])loft(b,[[side*.85,6.27,-.43,.172,.19],
   [side*.857,6.3,-.426,.198,.218],[side*.864,6.39,-.41,.208,.219]],'y',true,'bronze',10);
  loft(b,[[0,7.46,-2.344,.219,.24],[0,7.53,-2.326,.236,.259],
   [0,7.56,-2.309,.223,.248]],'y',true,'bronze',12);
 }
 // Heavy asymmetric cape, with folds and an irregular hanging edge.
 const cols=detail?20:8,rows=detail?14:5;
 const cape=(i,j,back=0)=>{const u=i/cols*2-1,v=j/rows,w=.54+.43*v;return [u*w,8.73-v*(2.1+.45*Math.max(0,-u)),.29+.43*Math.sqrt(Math.max(0,1-u*u))+.12*v+Math.sin(u*17)*.065*v+back];};
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
  b.quad('bronze',cape(i,j),cape(i,j+1),cape(i+1,j+1),cape(i+1,j));
  b.quad('bronze',cape(i+1,j,.025),cape(i+1,j+1,.025),cape(i,j+1,.025),cape(i,j,.025));
 }
 // Neck, individual facial masses, full moustache/beard and low helmet.
 tube([0,8.7,.1],[0,9.02,.08],.2,.18);
 if(detail&&reviewed){
  // An original interpretation of the historic profile: sculpt all features
  // into continuous bronze surfaces rather than stacking beads over the face.
  const gauss=(v,c,w)=>Math.exp(-(((v-c)/w)**2));
  const mask=(x,z,cz)=>Math.max(0,Math.min(1,(cz-z)*11))*(1-Math.min(1,Math.abs(x)/.295)**6);
  const face=([x,y,z])=>{
   const u=Math.abs(x), front=mask(x,z,.015);
   const tip=.141*gauss(y,9.278,.073)*gauss(x,0,.058);
   const bridge=.074*gauss(y,9.365,.097)*gauss(x,0,.042);
   const wings=.035*gauss(y,9.245,.022)*gauss(u,.067,.027);
   const brow=.034*gauss(y,9.445-.10*(u-.10),.022)*gauss(u,.145,.088);
   const socket=.046*gauss(y,9.405,.031)*gauss(u,.146,.061);
   const lid=.014*gauss(y,9.405,.009)*gauss(u,.146,.045);
   const cheek=.027*gauss(y,9.332,.046)*gauss(u,.18,.062);
   return [x,y,z-front*(tip+bridge+wings+brow-socket+lid+cheek)];
  };
  loft(b,[[0,8.99,.02,.18,.19],[0,9.125,-.025,.26,.25],
   [0,9.24,-.015,.283,.266],[0,9.35,.002,.291,.264],
   [0,9.45,.022,.283,.251],[0,9.63,.055,.24,.19]],'y',true,'bronze',64,face);
  for(const side of [-1,1])sph([side*.273,9.28,.038],[.052,.101,.066]);
  const beard=([x,y,z])=>{
   const u=Math.abs(x),front=mask(x,z,-.12);
   const moustache=.035*gauss(y,9.198-u*.29,.017)*gauss(u,.086,.087);
   const part=.021*gauss(x,0,.028)*gauss(y,9.205,.024);
   const mouth=.023*gauss(y,9.155-u*.10,.012)*gauss(x,0,.125);
   const flow=.011*Math.cos(150*(x+.044*Math.sin((y-8.8)*4)))*gauss(y,8.998,.156);
   return [x,y,z-front*(moustache-part-mouth+flow)];
  };
  loft(b,[[0,9.228,-.12,.215,.173],[0,9.177,-.139,.24,.188],
   [0,9.124,-.151,.245,.204],[0,9.022,-.203,.219,.197],
   [0,8.913,-.268,.166,.163],[0,8.825,-.328,.117,.125],
   [.012,8.797,-.346,.056,.077]],'y',true,'bronze',64,beard);
 }else{
 loft(b,[[0,8.99,.02,.18,.19],[0,9.18,-.025,.29,.26],[0,9.43,.015,.29,.255],[0,9.63,.055,.24,.19]],'y',detail);
 if(detail){
  loft(b,[[0,9.43,-.22,.066,.046],[0,9.25,-.31,.075,.09],[0,9.18,-.3,.1,.055]],'y',true);
  for(const side of [-1,1]){sph([side*.135,9.4,-.231],[.077,.045,.035],'shadow');sph([side*.3,9.29,.06],[.053,.115,.075]);tube([side*.02,9.17,-.28],[side*.17,9.14,-.27],.05,.035);}
 }
 loft(b,[[0,9.22,-.14,.28,.23],[0,8.99,-.2,.26,.22],[0,8.87,-.31,.19,.15],[0,8.87,-.44,.07,.04]],'y',detail);
 }
 b.sphere('bronze',[0,9.58,.045],[.34,.2,.3],detail?20:10,detail?8:4,true);
 tube([0,9.58,.045],[0,9.63,.045],.34,.34);
 // Goat-head crest with swept horns (not an oversized antler crown).
 sph([0,9.85,-.015],[.13,.16,.16]);sph([0,9.84,-.18],[.09,.09,.14]);
 for(const x of [-.095,.095]){tube([x,9.89,.01],[x*1.6,10.06,.2],.055,.035);tube([x*1.6,10.06,.2],[x*1.2,10.14,.35],.035,.008);}
 // Left rein hand in front; right fist holds the vertical curved saber.
 loft(b,[[-.47,8.62,.07,.21,.23],[-.65,8.26,-.2,.19,.2],[-.5,8.0,-.66,.13,.14],[-.34,8.02,-.83,.1,.11]],'y',detail);
 sph([-.32,8.02,-.85],[.14,.13,.13]);
 loft(b,[[.47,8.59,.09,.23,.25],[.75,8.27,.02,.2,.19],[.82,7.92,-.26,.14,.15],[.72,8.02,-.36,.12,.12]],'y',detail);
 sph([.73,8.05,-.37],[.15,.13,.12]);
 tube([.76,7.86,-.37],[.76,8.42,-.37],.047);tube([.76,8.35,-.61],[.76,8.35,-.14],.045,.045);
 const blade=[[8.34,-.38,.14],[9.07,-.29,.17],[9.84,-.12,.16],[10.49,.1,.11],[10.94,.38,.002]];
 for(let i=0;i<blade.length-1;i++){
  const [y,z,w]=blade[i],[yy,zz,ww]=blade[i+1];
  b.quad('bronze',[.74,y,z-w/2],[.74,yy,zz-ww/2],[.74,yy,zz+ww/2],[.74,y,z+w/2]);
  b.quad('bronze',[.79,y,z+w/2],[.79,yy,zz+ww/2],[.79,yy,zz-ww/2],[.79,y,z-w/2]);
  b.quad('bronze',[.74,y,z-w/2],[.79,y,z-w/2],[.79,yy,zz-ww/2],[.74,yy,zz-ww/2]);
  b.quad('bronze',[.74,y,z+w/2],[.74,yy,zz+ww/2],[.79,yy,zz+ww/2],[.79,y,z+w/2]);
 }
 if(detail){
  for(const side of [-1,1]){
   const x=side*.3;
   tube([x,8.19,-1.87],[x,7.35,-2.39],.027);
   tube([x,7.49,-2.39],[side*.42,7.19,-1.53],.026);tube([side*.42,7.19,-1.53],[-.32,8.02,-.85],.026);
   tube([side*.53,6.89,-.73],[side*.66,6.22,-1.31],.08);tube([side*.66,6.22,-1.31],[side*.42,6.06,-1.42],.08);
   // Worked studs and pendant rings along the breast collar.
   for(let i=0;i<5;i++){
    const pos=[side*(.445+i*.046),6.14+i*.09,-1.39+i*.04];
    b.sphere('bronze',pos,[.065,.077,.066],7,4);
    b.sphere('shadow',[pos[0]+side*.052,pos[1],pos[2]-.024],[.012,.022,.017],6,3);
   }
   for(let i=0;i<4;i++)tube([side*.62,6.2+i*.09,-1.28+i*.03],[side*.65,5.96+i*.06,-1.3+i*.03],.027,.012);
  }
  if(!reviewed)for(let i=0;i<10;i++)tube([-.22+i*.05,9.09,-.33],[(-.22+i*.05)*.6,8.89,-.44],.016,.007);
 }
}
