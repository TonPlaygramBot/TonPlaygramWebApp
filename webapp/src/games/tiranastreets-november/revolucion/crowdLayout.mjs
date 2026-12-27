import { toptaniFocus, toptaniIndex } from './toptani.mjs';

// The tree at the theatre marks the front limit of the left vehicle bay.
// Move the whole gathering together to keep the same spacing on that street.
export function openingFocus(district,free) {
  if (free && district===toptaniIndex) return toptaniFocus;
  return free && district===3 ? -12.8 : -10;
}

// Fictional crowd mixes in the local game lane. The original square retains
// its seeded slots and cast. Plazas have compact rows and street crowds
// move more freely. These settings are independent of world coordinates.
const square = { share:.30, width:14, aspect:6, step:.91, spacing:1.03, jitter:.10, sway:.24,
  units:['fnsh','fnsh','fnsh','fnsh','fnsh','fnsh','shqiponjat','operacionalja'] };
const plaza = { share:.40, width:9, aspect:2, step:.93, spacing:.98, jitter:.08, sway:.16,
  units:['fnsh','fnsh','fnsh','fnsh','fnsh','fnsh','fnsh','fnsh','shqiponjat','operacionalja'] };
const street = { share:.28, width:11, aspect:3.6, step:1.19, spacing:1.38, jitter:.22, sway:.48,
  units:['fnsh','shqiponjat','operacionalja','shqiponjat','operacionalja'] };

// The larger boulevard has the same lane width and number of officers as
// other streets. Trade one support slot per five for an additional FNSH
// member. The two plazas use a larger share of the selected headcount.
const boulevard = { ...street, units:['fnsh','shqiponjat','operacionalja','fnsh','shqiponjat'] };

// Keep in the order of cityWalk.districts without loading CityRenderer for
// pure simulation or setup counts.
const layouts = [square, boulevard, street, street, plaza, plaza, street];
export function crowdLayout(district) {
  return Number.isInteger(district) && layouts[district] ? layouts[district] : square;
}

export function crowdCount(count = 60) {
  const size = Math.round(count);
  return Number.isNaN(size) ? 60 : Math.min(100, Math.max(30, size));
}

export function officerCount(count, district = 0) {
  return Math.round(crowdCount(count) * crowdLayout(district).share);
}

// The back of the moving gathering will pass the parked vehicle next.
// Release both kinds of temporary bay visit before their walking goals
// would strand somebody in the middle of the march.
export function bayWeight(focus, truck) {
  if (truck.formation && !truck.reserveUnit) return Math.max(0,Math.min(1,(focus.z-truck.z+1.45)/1.5));
  return Math.max(0,Math.min(1,(focus.z-truck.z-.75)/2));
}

// At the junction the nearer attendant stands on the outside of the
// forward cab. The other stays within the walkable lane by the branch.
export function attendantX(truck) {
  if (truck.career) return Math.sign(truck.x)*Math.min(7.9,Math.abs(truck.x)-.55);
  if (truck.fixedPost) return truck.x<0 ? truck.x-2.3 : Math.min(7.9,truck.x-4.7);
  const limit=Math.abs(truck.x)>10 ? 8.1 : 6.02;
  return Math.sign(truck.x)*Math.min(limit,Math.abs(truck.x)-3.04);
}

export function attendantZ(truck) {
  if (truck.career) return truck.z-4.48;
  if (truck.fixedPost && truck.x>0) return truck.z+.82;
  return truck.z-.82;
}

// Moving the initial feet also moves the stride sampler. Keep the original
// row coordinates intact for when the vehicle leaves or the march passes.
function place(a,x,z) {
  a.x=a.nearX=a.goal.x=a.lineGoal.x=a.motion.x=x;
  a.z=a.nearZ=a.goal.z=a.lineGoal.z=a.motion.z=z;
}

export function startAtBay(a,truck,agents) {
  const x=attendantX(truck);
  if (truck.career) {
    for (let dz=0;dz<4;dz+=.86) {
      const z=attendantZ(truck)-dz;
      if (agents.every(b=>b===a || (x-b.x)**2+(z-b.z)**2>.8**2)) return place(a,x,z);
    }
  }
  if (truck.fixedPost) return place(a,x,attendantZ(truck));
  // Prefer a clear flank. In a dense formation the officer occupying
  // the chosen slot can take the attendant's vacated starting place.
  let swap;
  for (const shift of [0,.3,-.3,.15,-.15,-.42]) {
    const side=x+Math.sign(x)*shift;
    if (Math.abs(side)>8.1) continue;
    for (const dz of [-1.32,-.82,-1.82,-.58]) {
      if ((side-truck.x)**2+dz**2>=3.6**2) continue;
      const z=truck.z+dz;
      const occupants=agents.filter(b=>a!==b && (side-b.x)**2+(z-b.z)**2<.81**2);
      if (!occupants.length) return place(a,side,z);
      const [other]=occupants;
      if (!swap && occupants.length===1 && other.side<0 && other.fleetSlot<0 &&
          (side-a.x)**2+(z-a.z)**2>=.81**2)
        swap={other,x:side,z};
    }
  }
  if (swap) {
    place(swap.other,a.x,a.z);
    place(a,swap.x,swap.z);
  }
}

// Keep all original identifiers, headcounts and FNSH totals. Free Protest
// has a separate Operacionalja cast on the walk between gatherings.
export function gatheringUnit(layout, index, free) {
  const unit = layout.units[index % layout.units.length];
  return free && unit === 'operacionalja' ? 'shqiponjat' : unit;
}

// Keep each row's original left-to-right order. A shared local centre lets
// separated members walk back to their own place, even after the focus moves.
export function assignPosts(agents, count, layout) {
  let first = 0;
  while (first < count) {
    const row = Math.round(agents[first].depth / layout.spacing);
    let end = first, members = 0;
    while (end < count && Math.round(agents[end].depth / layout.spacing) === row) {
      if (agents[end].unit === 'fnsh') members++;
      end++;
    }
    let place = 0;
    for (let i = first; i < end; i++) {
      const a = agents[i];
      if (a.unit === 'fnsh') {
        a.postX = (place++ - (members - 1) / 2) * .98;
        a.postDepth = row * 1.05;
      } else if (Math.abs(a.offset) < members * .5 + .5) {
        // Support characters retain space to move without walking across
        // stationary bodies while the row comes together.
        a.postDepth += 1.25;
      }
    }
    first = end;
  }
}
