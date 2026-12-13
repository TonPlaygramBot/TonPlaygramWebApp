import { WORLD } from '../shared/centralWorld.mjs';
import { districts } from './cityWalk.mjs';

// The sheet fits all seven gatherings and the entire selected route.
// Keep world coordinates in metres, with north at the top.
export const width=320, height=252;

export function mapLayout(points) {
  const extent=[...districts,...points];
  const xs=extent.map(p=>p.x), zs=extent.map(p=>p.z);
  const left=Math.min(...xs), top=Math.min(...zs);
  const w=Math.max(...xs)-left, h=Math.max(...zs)-top;
  const scale=Math.min((width-66)/w,(height-62)/h);
  const x=(width-w*scale)/2-left*scale;
  const y=(height-h*scale)/2-top*scale;
  const project=p=>({x:p.x*scale+x,y:p.z*scale+y});
  const player=project(points[0]);

  // Separate the touch areas of neighbouring sites without moving the
  // actual destination dots. A leader joins each label to its true point.
  const labels=[];
  for (const district of districts) {
    const dot=project(district);
    let best=Infinity, pin;
    for (let px=27;px<=width-27;px+=6) {
      for (let py=27;py<=height-27;py+=6) {
        const d=(px-dot.x)**2+(py-dot.y)**2;
        if (d>=best || (px-player.x)**2+(py-player.y)**2<32**2) continue;
        if (labels.some(p=>Math.abs(px-p.x)<54 && Math.abs(py-p.y)<54)) continue;
        pin={x:px,y:py,dot};
        best=d;
      }
    }
    // Keep the list usable even if a future district exhausts the grid.
    labels.push(pin ?? {...dot,dot});
  }
  return {scale,x,y,player,labels};
}

// All four SVG layers are static and created once on opening the sheet.
// Round background linework only. Gameplay positions keep full precision.
let paper;
export function mapPaper() {
  if (paper) return paper;
  const line=points=>'M'+points.map(([x,z])=>Math.round(x)+' '+Math.round(z)).join('L');
  const major=[],minor=[];
  for (const road of WORLD.roads) {
    if (road.walk) continue;
    (road.w>=8 ? major : minor).push(line([road.a,road.b]));
  }
  const water=[],streams=[];
  for (const area of WORLD.water) {
    if (Array.isArray(area)) water.push(line(area)+'Z');
    else streams.push(line(area.line));
  }
  return paper={
    parks: WORLD.parks.map(ring=>line(ring)+'Z').join(''),
    water:water.join(''),streams:streams.join(''),minor:minor.join(''),major:major.join('')
  };
}
