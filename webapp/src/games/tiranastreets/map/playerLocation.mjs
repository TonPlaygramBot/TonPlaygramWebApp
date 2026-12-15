import {streetLabel} from '../../tirana-city-source/streetAtlas.mjs';

// A street name describes a nearby mapped line, not an inferred address.
// Projection is clamped to the actual segment; an extension across a gap
// could otherwise win over the street beside the player.
export const STREET_RANGE=60;

export function nearbyStreet(segments,player){
  let nearest;
  for(const segment of segments){
    const {a,b}=segment;
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const length2=dx*dx+dz*dz;
    if(!length2)continue;
    const t=Math.max(0,Math.min(1,((player.x-a[0])*dx+(player.z-a[1])*dz)/length2));
    const distance=Math.hypot(player.x-a[0]-dx*t,player.z-a[1]-dz*t);
    if(distance<=STREET_RANGE&&(!nearest||distance<nearest.distance))nearest={name:streetLabel(segment),distance};
  }
  return nearest;
}

// The game's heading is counterclockwise from north. Match the arrow
// rotation used on the north-up map in both walking and racing modes.
export function compassHeading(heading){
  if(!Number.isFinite(heading))return;
  const direction=Math.round(-heading*4/Math.PI);
  return ['N','NE','E','SE','S','SW','W','NW'][(direction%8+8)%8];
}
