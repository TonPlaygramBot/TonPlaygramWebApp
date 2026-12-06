// Shared CPU/GPU puddle field. WebGL highp may move a fringe by a few
// millimetres, so tyre emission uses the visible interior of each patch.
const params={cell:4, hashX:.1031, hashZ:.11369, hashBias:19.19,
 cent:.22, bias:.11, wave:6.283, stretch:1.56, variableStretch:.74,
 edge:.155, variableEdge:.077, edgeA:.019, edgeB:.013, inner:.023, outer:.025, seedLimit:.35};
const p=params, fract=x=>x-Math.floor(x);
const hash=(x,z)=>{
 x=fract(x*p.hashX); z=fract(z*p.hashZ);
 const s=x*(z+p.hashBias)+z*(x+p.hashBias);
 x+=s; z+=s;
 return fract((x+z)*x);
};
export function racingPuddleWater(x,z) {
 if(!Number.isFinite(x)||!Number.isFinite(z))return 0;
 const cx=Math.floor(x/p.cell),cz=Math.floor(z/p.cell),seed=hash(cx,cz);
 if(seed<p.seedLimit)return 0;
 const px=fract(x/p.cell)-.5-(hash(cx+6.7,cz+6.7)*p.cent-p.bias);
 const pz=fract(z/p.cell)-.5-(hash(cx-3.9,cz-3.9)*p.cent-p.bias);
 const angle=seed*p.wave, c=Math.cos(angle), s=Math.sin(angle);
 const a=px*c+pz*s, b=(-px*s+pz*c)*(p.stretch+seed*p.variableStretch);
 const edge=p.edge+seed*p.variableEdge+
  p.edgeA*Math.sin(a*30+seed*11.2)*Math.sin(b*24)+p.edgeB*Math.sin(b*37+seed*4);
 const t=Math.max(0,Math.min(1,(Math.hypot(a,b)-edge+p.inner)/(p.inner+p.outer)));
 return 1-t*t*(3-2*t);
}

export const RACING_PUDDLE_HASH=`
float rrWetHash(vec2 p) {
 p=fract(p*vec2(${p.hashX},${p.hashZ}));
 p+=dot(p,p.yx+${p.hashBias});
 return fract((p.x+p.y)*p.x);
}
`;
export const RACING_PUDDLE_MASK=`
vec2 rrCellSpace=rrWetRoadPoint/${p.cell.toFixed(1)};
vec2 rrCell=floor(rrCellSpace);
vec2 rrPatch=fract(rrCellSpace)-.5;
float rrSeed=rrWetHash(rrCell);
vec2 rrCenter=vec2(rrWetHash(rrCell+6.7),rrWetHash(rrCell-3.9))*${p.cent}-${p.bias};
vec2 rrOffset=rrPatch-rrCenter;
vec2 rrTurn=vec2(cos(rrSeed*${p.wave}),sin(rrSeed*${p.wave}));
vec2 rrShape=vec2(dot(rrOffset,rrTurn),dot(rrOffset,vec2(-rrTurn.y,rrTurn.x)));
rrShape*=vec2(1.0,${p.stretch}+rrSeed*${p.variableStretch});
float rrRadius=length(rrShape);
float rrEdge=${p.edge}+rrSeed*${p.variableEdge}
 +${p.edgeA}*sin(rrShape.x*30.0+rrSeed*11.2)*sin(rrShape.y*24.0)
 +${p.edgeB}*sin(rrShape.y*37.0+rrSeed*4.0);
float rrWater=(1.0-smoothstep(rrEdge-${p.inner},rrEdge+${p.outer},rrRadius))*step(${p.seedLimit},rrSeed);
`;

export function racingRearWheelContacts(r) {
 if(![r.x,r.z,r.yaw,r.speed].every(Number.isFinite)||r.finished||r.disconnected||r.retired||r.airborne||r.rollTime>0||Math.abs(r.speed)<6)return null;
 const c=Math.cos(r.yaw), s=Math.sin(r.yaw);
 const span=Math.max(.38,Math.min(.82,(r.bodyWidth||1.48)*.43));
 const rear=Math.sign(r.speed)*Math.max(.7,Math.min(1.5,(r.bodyLength||2)*.5))*.6;
 const x=r.x-s*rear,z=r.z-c*rear;
 return [
  {x:x-c*span,z:z+s*span,side:-1},
  {x:x+c*span,z:z-s*span,side:1}
 ];
}
