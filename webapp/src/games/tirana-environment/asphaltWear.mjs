// The remaining six asphalt finish IDs encode the three source-backed
// conditions on the two generic base colours (ordinary and residential).
// OSM smoothness describes ride quality. It guides our visual wear only.
// February 2026 dated ground-level photo, not a new OSM smoothness tag.
// Guard both oriented endpoints and only the three visibly documented spans.
const donBoskoWear = new Map([
 ['175802318:1',[-1346.32,-999.87,-1328.45,-1008.16]],
 ['175802318:2',[-1328.45,-1008.16,-1320.62,-1011.79]],
 ['175802318:3',[-1320.62,-1011.79,-1286.05,-1024.49]]
]);
export function asphaltFinish(road,style,reviewStreetFinish=false) {
 const tags=road.tags;
 if((style!==0&&style!==23)||tags?.surface!=='asphalt'||road.walk||road.cycle||
    road.bridge||road.tunnel||Number(road.layer??tags.layer??0)!==0||tags.covered==='yes')return style;
 const condition=tags.smoothness;
 if(reviewStreetFinish&&style===23&&condition==null&&String(road.way)==='175802318'&&
    tags.highway==='residential'&&tags.lanes==='1'&&tags.oneway==='yes'&&
    !['private','no'].includes(road.access??tags.access)){
  const p=donBoskoWear.get(road.id);
  if(p&&road.a[0]===p[0]&&road.a[1]===p[1]&&road.b[0]===p[2]&&road.b[1]===p[3])return 31;
 }
 const start=style===23?29:26;
 switch(condition){
  case 'excellent':return start;
  case 'good':return start+1;
  case 'intermediate':case 'bad':case 'very_bad':case 'horrible':return start+2;
  default:return style;
 }
}

// The bottom five bits of the existing material byte name the finish. The
// remaining bits can identify a polishing pattern without adding any vertices,
// district attributes, decals or lane paint. Pattern 7 is a wide single lane.
export function streetWearBands(road,style) {
 if(road.walk || road.cycle || road.bridge || road.tunnel || Number(road.layer??road.tags?.layer??0)!==0 ||
    style===12 || style===13 || (style>=17 && style!==23)) return 0;
 const cover=road.covered??road.tags?.covered;
 if(cover===true||cover==='yes'||cover==='arcade'||cover==='colonnade')return 0;
 const w=road.w, surface=road.tags?.surface??road.surface;
 if(!Number.isFinite(w)||w<2.5||w>21)return 0;
 // The compact central map has no source tags. Its existing named asphalt
 // strips were authored in 3.1 m multiples. Leave other unknown surfaces alone.
 if(surface!=='asphalt' && (surface!=null || road.tags || !road.name || Math.abs(w/3.1-Math.round(w/3.1))>.001))return 0;
 const lanes=road.tags?.lanes;
 const n=lanes==null ? Math.max(1,Math.round(w/3.1)) : Number(lanes);
 if(n===1 && w>=5 && w<=6.5)return 7;
 // Several archive records use class-based widths far narrower than their
 // tagged lane count implies. Never squeeze a row of tracks into those strips.
 return Number.isInteger(n)&&n>=1&&n<=6&&w/n>=2.5&&w/n<=4.25 ? n : 0;
}

// Both renderers use the same world-metre patch field. Broad, soft paths
// follow the interpolated road edges through bends. Only the resurfacing
// patches use fixed map axes, so a repair doesn't move at a district seam.
// Return diffuse and roughness multipliers and a tangent-space slope for
// broken aggregate and repair joints. Derivatives precede early outs.
export const ASPHALT_WEAR_GLSL=`
vec2 tiranaAsphaltWear(vec2 metres, float across, float bands, out vec2 tilt) {
 tilt=vec2(0.);
 vec2 dx=dFdx(metres), dy=dFdy(metres);
 #ifdef TIRANA_BINDER
 vec2 lateralSlope=vec2(dFdx(across),dFdy(across));
 #endif
 vec2 footprint=abs(dx)+abs(dy);
 float pixel=max(footprint.x,footprint.y);
 if(bands<.5)return vec2(1.);
 // The diffuse scan and the base tint are both dark grey. Compensate
 // for their product only after the texture has arrived, at every LOD.
 float binder=1.;
 #ifdef USE_MAP
  binder=1.78;
 #endif
 if(pixel>=.46)return vec2(binder,1.);
 #ifdef TIRANA_BINDER
 // One explicitly filtered sample. Rotate the 16 m field off the scan,
 // street grid and saw cuts. All three projections use the same origin.
 const mat2 maskAxes=mat2(.8,.6,-.6,.8)*.0625;
 vec2 binderField=textureGrad(tiranaBinder,maskAxes*metres,maskAxes*dx,maskAxes*dy).rg-.5;
 #endif
 vec2 wave=abs(fract(vec2(dot(metres,vec2(.067,.049)),
                          dot(metres,vec2(-.038,.12))))-.5);
 float mottling=wave.x+wave.y-.5;
 bool wide=bands>6.5;
 // Keep the tracks centred as an event ribbon narrows or widens.
 float lateral=wide?abs(across):abs(fract(across*.5*bands)-.5);
 float path=abs(lateral-.25+.053*mottling);
 float polish=(1.-smoothstep(.018,.135,path))*(.84+.4*mottling);
 float fade=1.-smoothstep(.09,.46,pixel);
 float diffuseGain=1.+.16*mottling-.205*polish;
 float gloss=.16*polish;
 #ifdef TIRANA_BINDER
 // Outside the wheel paths the exposed aggregate is lighter and rougher.
 // Recover metres from the strip gradient, so the verge stays narrow
 // on multi-lane boulevards. Actual rain film and paint are applied later.
 float rate=length(lateralSlope.x*dy-lateralSlope.y*dx);
 float halfSpan=abs(dx.x*dy.y-dx.y*dy.x)/max(rate,1.e-12);
 float verge=(1.-smoothstep(.04,.42,(1.-abs(across))*halfSpan))*
     step(1.1,halfSpan)*step(1.e-10,rate)*(.55-binderField.g);
 float stone=(.28*binderField.r+.16*binderField.g)*(1.-.65*polish);
 diffuseGain+=stone-.12*verge;
 gloss-=.35*stone;
 tiranaRunoff=fade*verge;
 #endif
 // Broken stone sits proud in quiet areas. A polished tyre path is less
 // granular. Keep the details in metres and fade before the cell aliases.
 if(pixel<.028){
  vec2 grid=mat2(.8,.6,-.6,.8)*metres*24.;
  vec3 h=fract(floor(grid).xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  vec3 key=fract((h.xxy+h.yzz)*h.zyx);
  vec2 q=fract(grid)-.5-.56*(key.xy-.5);
  q.y+=.42*q.x;
  float grit=(1.-smoothstep(.015,.047+pixel*2.,dot(q,q)))
   *(1.-smoothstep(.004,.028,pixel))*(1.-.69*polish);
  diffuseGain+=grit*(key.z-.38)*.94;
  tilt+=mat2(.8,-.6,.6,.8)*q*grit*.82;
 }
 if(pixel<.2){
  // Saw-cut infill and a narrow, tar-darkened seam. The fine seal fades
  // before the patch so driving past it at speed does not produce sparkle.
  mat2 orientation=mat2(.98,.2,-.2,.98);
  vec2 uv=orientation*metres/vec2(9.,6.);
  vec2 seed=fract(floor(uv)*mat2(.377,.739,-.857,.219)+.413);
  if(seed.x>.54){
   vec2 local=(fract(uv)-.33-.34*seed)*vec2(9.,6.);
   vec2 side=abs(local)-vec2(.56+seed.y,.44+.57*seed.x);
   // Rounded repair corners with chipped lips, a lower tar bed and
   // exposed aggregate on the outside. Reuse this profile for normals.
   vec2 corner=max(side+.105,vec2(0.));
   vec2 rip=abs(fract(local*vec2(1.59,2.64))-.5);
   float d=min(max(side.x,side.y),-.105)+length(corner)
    +.064*mottling+.067*(rip.x+rip.y-.5);
   #ifdef TIRANA_BINDER
   d+=.085*binderField.g;
   #endif
   float fill=1.-smoothstep(-.025,.025+pixel,d);
   float seam=(1.-smoothstep(.012,.047+pixel,abs(d)))*(1.-smoothstep(.02,.085,pixel));
   float coverage=1.-smoothstep(.075,.2,pixel);
   float lip=(1.-smoothstep(.014,.046+pixel,abs(d-.062)))*(1.-smoothstep(.014,.08,pixel));
   diffuseGain-=coverage*(fill*(.21+.1*seed.y)+.43*seam-.19*lip);
   gloss+=coverage*(.045*fill+.09*seam);
   #ifdef TIRANA_BINDER
   tiranaRunoff=max(tiranaRunoff,coverage*(.36*fill+seam)*(.62-binderField.r));
   #endif
   vec2 axis=side.x>side.y?vec2(sign(local.x),0.):vec2(0.,sign(local.y));
   tilt-=transpose(orientation)*axis*(.24*sign(d)*seam-.08*lip);
  }
 }
 return vec2(binder,1.)*mix(vec2(1.),vec2(diffuseGain,1.-gloss),fade);
}
`;

// The five-metre CC0 asphalt tile includes a long crack. Shift all three
// channels together by a smooth world-space field to break up the straight
// repeated fissures without new texture taps. Never distort street markings.
export function warpAsphaltUV(fragment,chunks,metres,bands){
 const warp=`
  vec2 asphaltPoint=${metres};
  vec2 asphaltPhase=abs(fract(vec2(dot(asphaltPoint,vec2(.042,.076)),
                                   dot(asphaltPoint,vec2(-.071,.019))))*2.-1.);
  vec2 asphaltOffset=(asphaltPhase*asphaltPhase*(3.-2.*asphaltPhase)-.5)*.123*step(.5,${bands});
 `;
 const sample=(chunk,uv)=>chunk.replaceAll(uv,'('+uv+'+asphaltOffset)');
 return fragment
  .replace('#include <map_fragment>',warp+sample(chunks.map_fragment,'vMapUv'))
  .replace('#include <normal_fragment_maps>',sample(chunks.normal_fragment_maps,'vNormalMapUv')
    .replace('mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + asphaltTilt;'))
  .replace('#include <roughnessmap_fragment>',sample(chunks.roughnessmap_fragment,'vRoughnessMapUv'));
}
