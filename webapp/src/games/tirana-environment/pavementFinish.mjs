import {margins} from './marginEvidence.mjs';
import {reviewedUnownedCycleAsphalt} from './reviewedCycleSurface.mjs';
// Preserve the mapped surface, direction and sidewalk exclusions. Original
// central-map strips carry names and widths, without later archive tags.
const streets=new Set(['residential','living_street','primary','secondary','tertiary','unclassified']);
const hard=new Set(['asphalt','concrete','concrete:plates','paved','paving_stones','sett','cobblestone']);

// Materials 26–30 in the pavement batch are independent of asphalt IDs.
// The projected positive normal is the way's right side in map coordinates
// (east is +X, south is +Z). Keep the original way direction throughout.
const sideTag=(tags,side)=>tags['sidewalk:'+side]??tags['sidewalk:both']??tags.sidewalk;
const loose=new Set(['dirt','ground','gravel','fine_gravel','compacted','unpaved']);
export function margin(t,side){
 const status=sideTag(t,side);
 if(status==='no'||status===(side==='right'?'left':'right')){
  if(t.surface==='asphalt'||loose.has(t.surface))return 'no:'+t.surface;
 }else if([side,'yes','both'].includes(status)){
  const value=t['sidewalk:'+side+':surface']??t['sidewalk:both:surface']??t['sidewalk:surface'];
  if(['paving_stones','concrete','sett'].includes(value))return value;
 }
}

// Preserve the authored palette when an endpoint, direction or tag changes.
// The spatial bucket avoids searching all audited ways while clipping cells.
const atX=new Map();
for(const row of margins){
 if(!atX.has(row[1]))atX.set(row[1],[]);
 atX.get(row[1]).push(row);
}
function checkedMargin(road,base,right){
 const rows=atX.get(road.a?.[0]);
 if(!rows||['private','no'].includes(road.access??road.tags.access))return;
 for(const row of rows){
  const expected=row[right?7:6];
  if(!expected||row[5]!==base||row[0]!==Number(road.way)||row[2]!==road.a[1]||
     row[3]!==road.b?.[0]||row[4]!==road.b[1])continue;
  if(margin(road.tags,right?'right':'left')===expected)
   return expected.startsWith('no:')?29:taggedFinish(expected,base);
 }
}

// The spare second byte on footpaths (style 20 only) distinguishes mapped
// aggregates. Keep the neutral centre value on compacted/unspecified earth.
const soil={x:0,z:0,bias:-1},gravel={x:0,z:0,bias:.5},fine={x:0,z:0,bias:1};
export function pathAggregate(road){
 switch(road.tags?.surface??road.surface){
  case 'dirt':case 'ground':return soil;
  case 'gravel':return gravel;
  case 'fine_gravel':return fine;
 }
}

function taggedFinish(surface,base){
 switch(surface){
  case 'asphalt':return 26;
  case 'sett':case 'cobblestone':case 'unhewn_cobblestone':return 27;
  case 'paving_stones':return 28;
  case 'concrete':case 'concrete:plates':return 19;
  case 'pebblestone':return 30;
  default:return base;
 }
}

// Rruga Petro Nini Luarasi shares palette 5. Keep that treatment outside
// the nine Ali Demi ways with surveyed side-specific paver tags.
const aliDemiPavers=new Set(['173324904','173324906','459205851','459205854',
 '555456536','560044814','560044815','727576426','727576427']);

// Only the two opposing carriageways alongside the February 2026
// Panoramax sequence towards Sauk. The center in town is hard surfaced.
export function grassMedian(road,right){
 return right===false&&road.name==='Rruga e Elbasanit'&&road.oneway===true&&
  (road.way==='358955883'||road.way==='358955890')&&road.tags?.sidewalk==='right'&&
  !road.bridge&&!road.tunnel&&!road.cycle&&!road.walk&&
  Math.min(road.a[1],road.b[1])>=1203&&Math.max(road.a[1],road.b[1])<=1599;
}

export function pavementFinish(road,base,right){
 const tags=road.tags;
 // Native, explicitly asphalt paths without an existing cycle visual owner.
 // All authored surface IDs and other cycle roads retain their authority.
 if(base===0&&right==null&&reviewedUnownedCycleAsphalt(road))return 26;
 if(!tags||road.bridge||road.tunnel||road.cycle||Number(road.layer??tags.layer??0)!==0||
    tags.covered==='yes')return base;
 if(right!=null&&road.way&&!road.walk&&!road.reviewedSurface&&base<18){
  const checked=checkedMargin(road,base,right);
  if(checked!=null)return checked;
 }
 if(base>0&&base<19&&(!road.reviewedSurface||base===18)&&
    !(base===5&&!road.walk&&road.name==='Rruga Ali Demi'&&aliDemiPavers.has(road.way)))return base;
 if(road.walk){
  // A marked crossing, a bicycle lane and a flight of steps each have
  // separate owners. Never reclassify them from the sidewalk underneath.
  if(base===22||tags.footway==='crossing'||tags.highway==='cycleway')return base;
  return taggedFinish(tags.surface,base);
 }
 if(right==null)return base;
 const side=right?'right':'left',status=sideTag(tags,side);
 if(status==='separate')return base;
 // Keep the existing terrain strip and access clearance, but do not render
 // a raised kerb or paving grid where an attached sidewalk is absent.
 if(status==='no'||status===(right?'left':'right')){
  return tags.surface==='asphalt'?29:base;
 }
 return taggedFinish(tags['sidewalk:'+side+':surface']??tags['sidewalk:both:surface']??tags['sidewalk:surface'],base);
}

export function pavementFrame(road) {
 const tags=road.tags;
 if(road.bridge||road.tunnel||road.cycle||Number(road.layer??tags?.layer??0)!==0||
    ['private','no'].includes(road.access??tags?.access)||tags?.covered==='yes')return;
 const dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1],length=Math.hypot(dx,dz);
 if(!(length>=.1&&road.w>0&&Number.isFinite(length)&&Number.isFinite(road.w)))return;
 const highway=road.highway??tags?.highway;
 if(road.walk){
  // A single band on the upper end of an explicitly tagged flight.
  if(highway!=='steps'||tags?.tactile_paving!=='yes'||!['up','down'].includes(tags.incline)||length<1.5)return;
  const up=tags.incline==='up',sign=up?-1:1;
  return {profile:2,x:sign*dx/length,z:sign*dz/length,origin:up?road.b:road.a,left:true,right:true};
 }
 if(road.w<3 || (highway?!streets.has(highway):!road.name||!!tags))return;
 if((tags||road.surface)&&!hard.has(tags?.surface??road.surface))return;
 const sideAllowed=side=>{
  const sidewalk=tags&&sideTag(tags,side);
  return sidewalk==null||sidewalk==='yes'||sidewalk==='both'||sidewalk===side;
 };
 const left=sideAllowed('left'),right=sideAllowed('right');
 if(!left&&!right)return;
 // Choose the same texture axes if a collinear way reverses direction.
 // Keep left and right relative to the original way for side filtering.
 const sign=(Math.abs(dx)>=Math.abs(dz)?dx:dz)<0?-1:1;
 return {profile:1,x:sign*dx/length,z:sign*dz/length,origin:null,left,right};
}

// Each cleared apron lies on one side of its own carriageway. Preserve the
// existing attributes and PBR scale. No extra mesh or per-frame work.
export function alignPavement(frame,projection,position,uv,styles,repeat) {
 if(!frame||!projection||!position.count)return;
 if(frame.profile===1){
  const side=position.getX(0)*projection.x+position.getZ(0)*projection.z+projection.bias;
  if(!(side>0?frame.right:frame.left))return;
 }
 const ox=frame.origin?.[0]??0,oz=frame.origin?.[1]??0;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)-ox,z=position.getZ(i)-oz;
  uv.setXY(i,(frame.along?frame.along(x,z):x*frame.x+z*frame.z)/repeat,(-x*frame.z+z*frame.x)/repeat);
  styles[2*i]+=32*frame.profile;
 }
}

// Both looks stay in the existing three-channel pavement material. World
// position still owns dirt and weather. Fade narrow joints first at speed.
export const PAVEMENT_FINISH_GLSL=`
// Smooth, deterministic mineral grain. Hash four neighbouring corners
// together, keeping the lattice fixed in the existing stone UV frame.
float tiranaStoneGrain(vec2 p) {
 vec2 cell=floor(p);
 vec2 f=fract(p);
 f=f*f*(3.-2.*f);
 vec4 x=fract((cell.x+vec4(0.,1.,0.,1.))*.1031);
 vec4 y=fract((cell.y+vec4(0.,0.,1.,1.))*.0973);
 vec4 h=x*(y+33.33)+y*(x+19.19);
 vec4 seed=fract((x+y+h)*(y+h));
 vec2 rows=mix(seed.xz,seed.yw,f.x);
 return mix(rows.x,rows.y,f.y)-.5;
}

// Signed millimetre-scale shoulders and a recessed mortar line. Compute
// the screen footprint before staggering rows, so a half-tile offset can
// never broaden the joint or invert its normal on the opposite sidewalk.
vec2 tiranaStoneJoint(vec2 tileUV,vec2 unit,vec2 width,out vec2 tilt) {
 vec2 gap=(fract(tileUV+.5)-.5)*unit;
 vec2 aa=clamp(.5*width,.0004,.025);
 vec2 cut=1.-smoothstep(.002-aa,.004+aa,abs(gap));
 vec2 bevel=1.-smoothstep(.001-aa,.004+aa,abs(abs(gap)-.006));
 vec2 fade=1.-smoothstep(vec2(.003),vec2(.015),width);
 tilt=-sign(gap)*bevel*.36*fade;
 // Ease only the four corners of a close block. Use distance to a
 // quarter circle inside the original footprint so successive rows
 // can stagger without creating an extra seam along the entire row.
 float pixel=max(width.x,width.y);
 if(pixel<.015 && max(abs(gap.x),abs(gap.y))<.014){
  vec2 q=.014-abs(gap);
  float radius=length(q);
  float inset=.014-radius;
  float spread=max(aa.x,aa.y);
  float grout=1.-smoothstep(.002-spread,.004+spread,inset);
  float roll=1.-smoothstep(.001-spread,.004+spread,abs(inset-.006));
  vec2 slope=-sign(gap)*q/max(radius,.0001)*roll*.36;
  float weight=min(fade.x,fade.y);
  tilt=mix(tilt,slope,weight);
  cut=mix(cut,vec2(grout),weight);
 }
 return cut;
}

vec3 tiranaStoneFinish(vec2 p,float pixel,float edge,inout float polish) {
 if(pixel>=.064)return vec3(1.);
 // Mottled binder and exposed aggregate. Fade each frequency separately
 // before racing cameras can resolve less than a few pixels per grain.
 vec2 q=mat2(.8,.6,-.6,.8)*p;
 float cloud=tiranaStoneGrain(q*6.3)*(1.-smoothstep(.022,.064,pixel));
 float grit=0.;
 if(pixel<.016)grit=tiranaStoneGrain(p*49.)*(1.-smoothstep(.005,.016,pixel));
 float flecks=0.;
 if(pixel<.007)flecks=tiranaStoneGrain(q*129.)*(1.-smoothstep(.002,.007,pixel));
 float chip=smoothstep(.14,.36,grit+.52*flecks)*edge;
 polish=clamp(.48+.42*cloud-.32*grit-.46*edge,0.,1.)*(1.-smoothstep(.008,.04,pixel));
 return vec3(1.)+vec3(.21,.25,.32)*cloud+.24*grit+.73*flecks-.35*chip;
}

// Share the same cut profile across the coping, bevel and vertical face.
// Thin joints lose contrast with distance instead of growing wider.
vec2 tiranaCurbJoint(float cut,float pixel) {
 float aa=clamp(.5*pixel,.0004,.024);
 float gap=1.-smoothstep(.003-aa,.006+aa,cut);
 float lip=1.-smoothstep(.001-aa,.007+aa,abs(cut-.009));
 return vec2(gap,lip)*(1.-smoothstep(.007,.05,pixel));
}

// A broken edge catches light on top and darkens the exposed aggregate
// below. Both UV charts use one continuous tangent across the coping.
float tiranaCopingWear(float along,float fromRim,float pixel){
 if(pixel>=.022||fromRim>=.047)return 0.;
 float nick=tiranaStoneGrain(vec2(along*24.,fromRim*19.));
 float exposed=1.-smoothstep(.002,.022+pixel,fromRim-.026*nick);
 return exposed*smoothstep(-.16,.31,nick)*(1.-smoothstep(.006,.022,pixel));
}

vec3 tiranaPavingEdge(vec3 base,vec2 p,float profile,float lateral,out vec2 tilt) {
 tilt=vec2(0.);
 vec2 delta=fwidth(p);
 float pixel=max(delta.x,delta.y);
 if(profile<.5||pixel>=.29)return base;
 if(profile>1.5) {
  float band=1.-smoothstep(.24,.25+delta.x,abs(p.x-.30));
  vec2 stud=fract(p/.056)-.5;
  float bump=1.-smoothstep(.15,.28,length(stud));
  float lift=bump*(1.-smoothstep(.008,.04,pixel));
  float relief=lift*(.08-.93*stud.x-.74*stud.y);
  tilt=stud*2.9*lift*band;
  vec3 amber=vec3(2.24,1.42,.38)*(1.+relief);
  return mix(base,amber,band*(1.-smoothstep(.10,.29,pixel)));
 }
 // A low, uneven tide line follows the kerb on the pavement side.
 // Use the same tangent and physical metres as the joints, so reversing
 // a way or moving between streamed tiles cannot restart the weathering.
 if(lateral>.85||pixel>=.21)return base;
 vec2 wave=abs(fract(vec2(.072*p.x+.17*p.y,.293*p.x-.27*p.y))-.5);
 float wash=.12+.44*wave.x+.16*wave.y;
 float stain=1.-smoothstep(.04,.49+delta.y,abs(lateral-wash));
 base*=1.-vec3(.19,.15,.11)*stain*(1.-smoothstep(.36,.85,lateral))*
   (1.-smoothstep(.07,.21,pixel));
 if(lateral>.46)return base;
 float detail=1.-smoothstep(.023,.11,pixel);
 float kerb=1.-smoothstep(.19,.20+delta.y,lateral);
 float course=1.-smoothstep(.345,.36+delta.y,lateral);
 float unit=kerb>.5?.96:.205;
 float along=p.x/unit;
 float block=fract(along);
 float cut=min(block,1.-block)*unit;
 vec2 seam=tiranaCurbJoint(cut,delta.x);
 // Recess both longitudinal joins too. The former colour-only line
 // looked painted on, especially across a change of light direction.
 float gap=lateral-(lateral<.2735?.195:.352);
 vec2 groove=tiranaCurbJoint(abs(gap),delta.y);
 float joint=groove.x;
 tilt.y=-.43*sign(gap)*groove.y;
 float roll=1.-smoothstep(.02,.065+delta.y,abs(lateral-.078));
 // The side faces slope into their cut joints along the tangent axis.
 tilt.x=.39*sign(block-.5)*seam.y*course;
 float hue=fract(floor(along)*.38197)-.5;
 vec3 granite=vec3(1.62,1.63,1.59)*(1.+.19*roll-.28*(1.-smoothstep(.023,.052,lateral)));
 float wear=tiranaCopingWear(p.x,lateral,pixel);
 granite*=1.+.32*wear;
 tilt.y+=.29*wear;
 vec3 sett=vec3(.74,.72,.69);
 vec3 edge=mix(sett,granite,kerb)*(1.+detail*.23*hue-.63*seam.x+.12*seam.y);
 edge*=1.-vec3(.12,.10,.07)*stain*(.32+wave.x+joint);
 return mix(base,mix(base,edge,course)*(1.-.48*joint*detail),1.-smoothstep(.075,.21,pixel));
}
`;
