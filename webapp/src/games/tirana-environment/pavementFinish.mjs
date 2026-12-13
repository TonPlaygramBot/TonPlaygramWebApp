// Preserve the mapped surface, direction and sidewalk exclusions. Original
// central-map strips carry names and widths, without later archive tags.
const streets=new Set(['residential','living_street','primary','secondary','tertiary','unclassified']);
const hard=new Set(['asphalt','concrete','concrete:plates','paved','paving_stones','sett','cobblestone']);

// Materials 26–30 in the pavement batch are independent of asphalt IDs.
// The projected positive normal is the way's right side in map coordinates
// (east is +X, south is +Z). Keep the original way direction throughout.
const sideTag=(tags,side)=>tags['sidewalk:'+side]??tags['sidewalk:both']??tags.sidewalk;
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

export function pavementFinish(road,base,right){
 const tags=road.tags;
 if(!tags||road.bridge||road.tunnel||road.cycle||Number(road.layer??tags.layer??0)!==0||
    tags.covered==='yes'||(base>0&&base<19))return base;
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
 return taggedFinish(tags['sidewalk:'+side+':surface']??tags['sidewalk:both:surface'],base);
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
 float hue=fract(floor(along)*.38197)-.5;
 vec3 granite=vec3(1.62,1.63,1.59)*(1.+.19*roll-.28*(1.-smoothstep(.023,.052,lateral)));
 vec3 sett=vec3(.74,.72,.69);
 vec3 edge=mix(sett,granite,kerb)*(1.+detail*(.23*hue-.52*seam+.16*bevel));
 return mix(base,mix(base,edge,course)*(1.-.48*joint*detail),1.-smoothstep(.075,.21,pixel));
}
`;
