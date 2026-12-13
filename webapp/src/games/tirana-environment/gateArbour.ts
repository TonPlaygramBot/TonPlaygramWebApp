import {Color} from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

// Keep these local to the original gate. Its centre, pier caps and the
// paving are already checked against the road, garden and race geometry.
export function arbourPlan(row:readonly number[]){
  const [ax,az,bx,bz,height,style,gate,seed]=row;
  if(!(gate>=3 && gate<=3.65 && height>=1 && height<=1.7 && Number.isInteger(style) &&
    style>=0 && style<4 && Number.isSafeInteger(seed)))return;
  const mix=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
  // Leave most properties open. Mix nearby IDs before selecting plants.
  if(mix%10>=4)return;
  const length=Math.hypot(bx-ax,bz-az);
  if(!Number.isFinite(length)||length<gate+3.7)return;
  const x=(ax+bx)*.5,z=(az+bz)*.5,ux=(bx-ax)/length,uz=(bz-az)/length;
  const half=gate*.5+.151;
  const left=groundHeight(x-ux*half,z-uz*half), right=groundHeight(x+ux*half,z+uz*half);
  if(Math.abs(left-right)>.12)return;
  const plant=(['vine','bougainvillea','jasmine'] as const)[(mix>>>6)%3];
  const arch=!!(mix&256);
  return {x,z,ux,uz,half,height,left,right,plant,arch,mix};
}

type P=[number,number,number];
const palette=new Map<number,Color>();
const vines=[0x345121,0x4b702b,0x7c942b,0x91ae44];
const shrubs=[0x22452d,0x366535,0x5a8933,0x89a646];
const flowers=[0xd92266,0xf14f85,0xfb7f78];

/** Append to the existing cell's double-sided garden buffer. Local x points
 * along the boundary, z into the courtyard. The uprights land on the caps of
 * the existing gateposts and the stems climb their outside edges. */
export function appendGateArbour(row:readonly number[],x0:number,z0:number,positions:number[],colors:number[]) {
  const plan=arbourPlan(row);
  if(!plan)return;
  const {x,z,ux,uz,left,right,height,half,arch,plant,mix}=plan;
  let state=mix;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const rail=arch?0x30403c:0x965631;
  const vine=plant==='vine', green=vine?vines:shrubs;
  const bloom=plant==='jasmine'?0xfff3d1:flowers[(mix>>>10)%3];
  const fruit=mix&16384?0x583975:0xb8bb4f;
  const rise=Math.max(left,right)+2.57+rand()*.16;
  const level=(u:number)=>rise+(arch?.29*(1-(u/half)**2):0);
  function emit([u,y,v]:P,tint:number,light:number) {
    positions.push(x-x0+u*ux-v*uz,y,z-z0+u*uz+v*ux);
    let c=palette.get(tint);
    if(!c)palette.set(tint,c=new Color(tint));
    colors.push(Math.min(255,Math.round(255*c.r*light)),Math.min(255,Math.round(255*c.g*light)),
      Math.min(255,Math.round(255*c.b*light)));
  }
  function tri(a:P,b:P,c:P,color:number,light=1){
    emit(a,color,light*.78);emit(b,color,light);emit(c,color,light);
  }
  // Continuous quadrilateral rails with shaded undersides.
  function strip(a:P,b:P,c:P,d:P,color:number,k:number){
    tri(a,b,c,color,k);tri(c,d,a,color,k);
  }
  function beam(x1:number,y1:number,x2:number,y2:number,z:number,w:number,h:number,capped=false){
    const a:P=[x1,y1,z-w],b:P=[x2,y2,z-w],c:P=[x2,y2+h,z-w],d:P=[x1,y1+h,z-w];
    const e:P=[x1,y1,z+w],f:P=[x2,y2,z+w],g:P=[x2,y2+h,z+w],j:P=[x1,y1+h,z+w];
    strip(a,d,c,b,rail,1);strip(c,d,j,g,rail,1.23);
    strip(e,f,g,j,rail,.85);strip(a,b,f,e,rail,.56);
    if(capped){strip(a,e,j,d,rail,.91);strip(b,c,g,f,rail,.91);}
  }
  const n=arch?8:1;
  for(const v of [.02,.43])for(let i=0;i<n;i++){
    const a=half*(2*i/n-1),b=half*(2*(i+1)/n-1);
    beam(a,level(a),b,level(b),v,.037,.075);
  }
  for(let i=0;i<=8;i++){
    const u=half*(i/4-1),y=level(u)+.058;
    beam(u-.038,y,u+.038,y,.235,.33,.056);
    for(const s of [-1,1]){
      const a=u+s*.038;
      strip([a,y,-.095],[a,y,.565],[a,y+.056,.565],[a,y+.056,-.095],rail,.81);
    }
  }
  function leaves(u:number,y:number,v:number,size:number){
    // Fold each blade around a midrib. Adjacent sprays have different profiles.
    const root:P=[u,y,v];
    for(let i=0;i<5;i++){
      const a=rand()*6.283,du=size*Math.cos(a),dy=size*Math.sin(a);
      const tip:P=[u+du,y+dy,v-.048];
      const mid:P=[u+du*.5,y+dy*.5,v-.082];
      tri(root,tip,[mid[0]-dy*.3,mid[1]+du*.3,mid[2]],green[2+(i%2)]);
      tri(root,tip,[mid[0]+dy*.3,mid[1]-du*.3,mid[2]],green[1+(i%2)]);
    }
  }
  for(const side of [-1,1]){
    const u=side*half, foot=height+(side<0?left:right)-.02;
    const top=level(u)+.058;
    beam(u-.064,foot,u+.064,foot,.016,.062,top-foot,true);
    // Outboard elbow connecting the back of the canopy to its post.
    for(const k of [-1,1]){
      const a=u+k*.064;
      strip([a,top-.41,.04],[a,top,.48],[a,top,.405],[a,top-.33,.04],rail,.82);
    }
    // Edge of the climbing stems stays outside the gate aperture.
    let prev=u,base=foot;
    for(let i=1;i<=5;i++){
      const a=u+Math.sin(i*1.7)*.054,y=foot+(top-foot)*i/5;
      strip([prev-.018,base,-.068],[prev+.018,base,-.068],[a+.018,y,-.068],[a-.018,y,-.068],0x6c4531,.9);
      if(i>1)leaves(a+side*.039,y,-.06,.115);
      prev=a;base=y;
    }
  }

  // A chain of uneven, overlapping crowns wraps around the crossbars.
  // Flower clusters face the pavement and fruit hangs beneath the foliage.
  const count=11;
  for(let i=0;i<count;i++){
    const u=half*(i/5-1),y=level(u)+.119;
    const spread=.224+.119*rand(),depth=.235+.073*rand(),drop=.08+.108*rand();
    const apex:P=[u,y+.115+.155*rand(),.2],base:P=[u,y-drop,.22];
    const phase=rand()*6.283;
    function rim(j:number):P{
      const a=phase+Math.PI*j/3;
      return [u+spread*Math.cos(a),y+.063*Math.sin(a*3+i),.215+depth*Math.sin(a)];
    }
    for(let j=0;j<6;j++){
      const a=rim(j),b=rim(j+1);
      tri(base,a,b,green[j%2],.73);tri(a,b,apex,green[1+(j+i)%3]);
    }
    leaves(u-.075,y+.045,-.026,.147);
    leaves(u+.079,y+.09,.26,.201);
    if(i%3===1)continue;
    if(vine){
      const stem:P=[u,y-.018,.038];
      const end:P=[u+.021,y-drop-.124,.025];
      const ring=(a:number):P=>[u+.075*Math.cos(a),y-.114,.038+.071*Math.sin(a)];
      for(let j=0;j<6;j++){
        const a=ring(j*Math.PI/3),b=ring((j+1)*Math.PI/3);
        tri(stem,a,b,fruit,.78);tri(end,a,b,fruit,.58);
      }
      // Individual berries narrow from three across to the tip.
      for(let k=0;k<6;k++){
        const row=k<3?0:k<5?1:2;
        const cx=u+[0,-1,1,-.5,.5,0][k]*.047,cy=y-.101-row*.054;
        const a:P=[cx,cy+.034,-.029],b:P=[cx+.031,cy,-.026];
        const c:P=[cx,cy-.032,-.03],d:P=[cx-.032,cy,-.026],e:P=[cx,cy,-.056];
        tri(a,b,e,fruit,1.44);tri(b,c,e,fruit,.65);
        tri(c,d,e,fruit,.72);tri(d,a,e,fruit,1.23);
      }
    }else{
      for(let j=-1;j<=1;j++){
        const tip:P=[u+j*.087,y-(j===0?drop:.05)+rand()*.05,-.112];
        const r=.047+.034*rand();
        for(let k=0;k<5;k++){
          const a=1.2566*k;
          tri(tip,[tip[0]+r*Math.cos(a),tip[1]+r*Math.sin(a),-.084],
            [tip[0]+r*Math.cos(a+1.24),tip[1]+r*Math.sin(a+1.24),-.083],bloom,.91+.28*rand());
        }
        tri([u,y,.13],tip,[tip[0]-.025,tip[1]-.014,-.09],green[0]);
      }
    }
  }
}
