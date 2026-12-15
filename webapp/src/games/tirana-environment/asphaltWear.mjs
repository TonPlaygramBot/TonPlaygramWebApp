// The remaining six asphalt finish IDs encode the three source-backed
// conditions on the two generic base colours (ordinary and residential).
// OSM smoothness describes ride quality. It guides our visual wear only.
export function asphaltFinish(road,style) {
 const tags=road.tags;
 if((style!==0&&style!==23)||tags?.surface!=='asphalt'||road.walk||road.cycle||
    road.bridge||road.tunnel||Number(road.layer??tags.layer??0)!==0||tags.covered==='yes')return style;
 const condition=tags.smoothness;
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
// Return diffuse and roughness multipliers. Derivatives precede early outs.
export const ASPHALT_WEAR_GLSL=`
vec2 tiranaAsphaltWear(vec2 metres, float across, float bands) {
 vec2 footprint=fwidth(metres);
 float pixel=max(footprint.x,footprint.y);
 if(bands<.5 || pixel>=.46)return vec2(1.);
 vec2 wave=abs(fract(vec2(dot(metres,vec2(.067,.049)),
                          dot(metres,vec2(-.038,.12))))-.5);
 float mottling=wave.x+wave.y-.5;
 bool wide=bands>6.5;
 // Keep the tracks centred as an event ribbon narrows or widens.
 float lateral=wide?abs(across):abs(fract(across*.5*bands)-.5);
 float path=abs(lateral-.25+.053*mottling);
 float polish=(1.-smoothstep(.018,.135,path))*(.84+.4*mottling);
 float fade=1.-smoothstep(.09,.46,pixel);
 float diffuseGain=1.+.14*mottling-.225*polish;
 float gloss=.11*polish;
 // Small exposed mineral chips, lit and dark facets in the same matrix.
 // Hash metric cells rather than the repeated five-metre photo. Fade the
 // entire grain before a cell projects to less than two pixels.
 if(pixel<.021){
  vec2 grid=mat2(.8,.6,-.6,.8)*metres*23.;
  vec2 stone=fract(floor(grid)*mat2(.327,.673,-.719,.421));
  vec2 chip=fract(grid)-.5-.46*(stone-.5);
  chip.y+=chip.x*(stone.x-.5);
  float size=.095+.09*stone.y;
  float fleck=1.-smoothstep(size*.55,size+.035+pixel*6.,length(chip*vec2(1.,1.32)));
  float mineral=fract(dot(stone,vec2(8.19,11.37)))-.39;
  float grit=fleck*(1.-smoothstep(.003,.021,pixel));
  diffuseGain+=grit*(.61*mineral+.32*chip.y);
  gloss-=.07*grit;
 }
 if(pixel<.2){
  // Saw-cut infill and a narrow, tar-darkened seam. The fine seal fades
  // before the patch so driving past it at speed does not produce sparkle.
  vec2 uv=mat2(.98,.2,-.2,.98)*metres/vec2(9.,6.);
  vec2 seed=fract(floor(uv)*mat2(.377,.739,-.857,.219)+.413);
  if(seed.x>.54){
   vec2 local=(fract(uv)-.33-.34*seed)*vec2(9.,6.);
   vec2 side=abs(local)-vec2(.56+seed.y,.44+.57*seed.x);
   float d=max(side.x,side.y)+.035*mottling;
   float fill=1.-smoothstep(-.025,.025+pixel,d);
   float seam=(1.-smoothstep(.012,.047+pixel,abs(d)))*(1.-smoothstep(.02,.085,pixel));
   float coverage=1.-smoothstep(.075,.2,pixel);
   diffuseGain-=coverage*(fill*(.13+.1*seed.y)+.28*seam);
   gloss+=coverage*(.035*fill+.07*seam);
  }
 }
 // A dark grain on a repair seam can overlap the most worn wheel path.
 return mix(vec2(1.),vec2(max(.28,diffuseGain),1.-gloss),fade);
}
`;

// Keep low values in the roughness image from turning polished strips
// into shiny streaks. City rain lowers the material uniform; Racing adds
// its film after this block, so both weather paths retain their response.
export const ASPHALT_ROUGHNESS_GLSL=`
 roughnessFactor*=trafficWear.y;
 float dryBinder=max(roughnessFactor,max(.68,.45+.445*roughnessFactor));
 roughnessFactor=mix(roughnessFactor,dryBinder,smoothstep(.55,.94,roughness));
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
  .replace('#include <normal_fragment_maps>',sample(chunks.normal_fragment_maps,'vNormalMapUv'))
  .replace('#include <roughnessmap_fragment>',sample(chunks.roughnessmap_fragment,'vRoughnessMapUv'));
}
