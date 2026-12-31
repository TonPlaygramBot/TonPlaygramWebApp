import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';

// The central cut stores no way IDs. reviewedSurface matches both endpoints
// to the Dec 12 2026 Geofabrik extract before these local art rules apply.
// The south-east arc runs from Dëshmorët e Kombit into Abdi Toptani.
// The other Sheshi Skënderbej arc is pedestrian and has a different finish.
export function ministryCarriageway(r:Road) {
  if(!r.reviewedSurface || r.walk || r.w!==6.2 || r.tags?.highway!=='secondary' ||
     r.tags.surface!=='asphalt' || r.tags.lanes!=='2')return false;
  const [x,z]=r.a;
  if(r.name==='Sheshi Skënderbej')return x>=10.42 && x<50.51 && z>=38.09 && z<=82.63;
  return r.name==='Rruga Abdi Toptani' && x>=50.51 && x<326.56 && z>=-1.58 && z<=38.09;
}

// Codes 23–25 are only taken in the separate *drive* material. Keep the
// +32 raised flag and leave pedestrian asphalt, ramps and steps untouched.
export function ministryPaving(r:Road, style:number, raised:boolean) {
  if(!r.reviewedSurface)return style;
  if(r.walk){
    return style===28 && r.name==='Rruga Sermedin Said Toptani' &&
      r.tags?.highway==='pedestrian' && r.tags.surface==='paving_stones' ? 24 : style;
  }
  if(!raised || !ministryCarriageway(r))return style;
  if(style===0 && r.name==='Sheshi Skënderbej')return 23;
  return style===28 && r.name==='Rruga Abdi Toptani' ? 25 : style;
}

// Original stonework, not a survey of individual stones. Reuse the scan,
// recessed joints and distance fade of the existing slab and paver shader.
export const ministryBondGLSL=`
     if(style>22.5 && style<25.5){
      bool square=style<23.5;
      bool rear=abs(style-24.)<.5;
      vec2 unit=square?vec2(.74,.43):rear?vec2(.36,.24):vec2(.42,.21);
      // The pedestrian link has no carriageway frame. Follow its long
      // north-south axis with one metre grid through all eight segments.
      vec2 p=rear?metres.yx:metres;
      vec2 bond=stoneBond(p,rear?metresAA.yx:metresAA,unit,.5);
      if(rear)jointTilt=jointTilt.yx;
      // A contrasting double course frames each run of pale paving.
      float row=mod(floor(p.y/unit.y),rear?12.:8.);
      float border=(1.-step(2.,row))*(1.-smoothstep(.055,.19,pixel));
      vec3 base=square?vec3(1.64,1.56,1.39):rear?vec3(1.45,1.40,1.30):vec3(1.41,1.34,1.24);
      vec3 inset=mix(vec3(.77,.79,.80),vec3(1.09,1.07,1.02),step(1.,row));
      return mix(base,inset,border)*(1.-.48*bond.x+.34*bond.y);
     }`;

// Both reviewed streets have the same 6.2 m width. A shallow 24 cm
// drainage channel follows the interpolated carriageway edge, including
// around the curve. Existing asphalt, crossings and wet film stay in charge.
export const ministryGutterGLSL=`
    if(vCareerRepair>1.5 && closeStreetRange>0. && repairPixel<.14){
     float fromKerb=3.1*(1.-abs(vCorridorMaterial.y/127.-1.));
     float aa=max(.005,repairPixel);
     float lip=1.-smoothstep(.005,.013+aa,abs(fromKerb-.24));
     float wash=1.-smoothstep(.22,.26+aa,fromKerb);
     float fade=1.-smoothstep(.04,.14,repairPixel);
     float deposit=wash*fade*(.64+.51*urbanMottle(vUrbanSurface));
     trafficWear.x*=1.+.42*deposit-.62*fade*lip-.34*deposit*(1.-smoothstep(.01,.10,fromKerb));
     trafficWear.y*=1.-.12*deposit;
     tiranaRunoff=max(tiranaRunoff,deposit);
    }`;

// One longitudinal coordinate for the twelve mapped segments between the
// municipal crossing and the turn by Toptani. Small changes in the road
// tangent used to change the phase of the 42 cm pavers and 96 cm kerbs.
// Project onto a straight run and its tangent arc (visual fit to the last
// three segments, not a change to the road, slope or collision geometry).
const length=Math.hypot(308.39-50.51,8.08-38.09);
const east=(308.39-50.51)/length, north=(8.08-38.09)/length;
const bend=308.39*east+8.08*north;
function abdiStation(x:number,z:number){
  const along=x*east+z*north;
  if(along<=bend)return along;
  const across=(z-8.08)*east-(x-308.39)*north;
  return bend+32*Math.atan2(along-bend,32+across);
}

export function abdiPavingAxis<F extends {profile:number;x:number;z:number}>(road:Road,frame:F){
  if(frame.profile!==1||road.name!=='Rruga Abdi Toptani'||!ministryCarriageway(road))return frame;
  return {...frame,x:east,z:north,along:abdiStation};
}
