import {margins} from './marginEvidence.mjs';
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
  uv.setXY(i,(x*frame.x+z*frame.z)/repeat,(-x*frame.z+z*frame.x)/repeat);
  styles[2*i]+=32*frame.profile;
 }
}

// Both looks stay in the existing three-channel pavement material. World
// position still owns dirt and weather. Fade narrow joints first at speed.
export const PAVEMENT_FINISH_GLSL=`
// Face strips can be wound opposite to their top course. Use the same
// block colour in either direction, including at negative coordinates.
float tiranaCurbHue(float along) {
 vec2 key=fract((floor(abs(along))+.5)*vec2(.177,.419));
 return fract(dot(key,key.yx+.41)*13.73)-.5;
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
 float seam=1.-smoothstep(.004,.015+delta.x,cut);
 float bevel=1.-smoothstep(.006,.023+delta.x,abs(cut-.019));
 float joint=1.-smoothstep(.004,.017+delta.y,min(abs(lateral-.195),abs(lateral-.352)));
 float roll=1.-smoothstep(.02,.065+delta.y,abs(lateral-.078));
 // The side faces slope into their cut joints along the tangent axis.
 tilt.x=.31*sign(block-.5)*bevel*detail*course;
 float hue=tiranaCurbHue(along);
 vec3 granite=vec3(1.62,1.63,1.59)*(1.+.19*roll-.28*(1.-smoothstep(.023,.052,lateral)));
 vec3 sett=vec3(.74,.72,.69);
 // Small surface chips cluster on the most exposed corners. Preserve
 // full-width kerb contrast well after the fine grains fade from view.
 float chip=0.;
 if(pixel<.035){
  vec2 grit=fract(vec2(dot(p,vec2(31.2,10.4)),dot(p,vec2(-8.7,39.7))))-.5;
  float rim=1.-smoothstep(.012,.066+delta.x,cut);
  float grain=1.-smoothstep(.035,.16+pixel*7.,dot(grit,grit));
  chip=grain*(.18+.67*rim)*(.7+.6*hue)*(1.-smoothstep(.004,.035,pixel));
  tilt+=grit*chip*.9*course;
 }
 vec3 edge=mix(sett,granite,kerb)*(1.+detail*(.23*hue-.52*seam+.16*bevel)-.52*chip);
 edge*=1.-vec3(.12,.10,.07)*stain*(.32+wave.x+joint);
 return mix(base,mix(base,edge,course)*(1.-.48*joint*detail),1.-smoothstep(.075,.21,pixel));
}
`;
