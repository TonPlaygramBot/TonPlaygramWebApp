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
  if (truck.formation && !truck.reserveUnit) return Math.max(0,Math.min(1,(focus.z-truck.z+.5)/1.5));
  return Math.max(0,Math.min(1,(focus.z-truck.z-.75)/2));
}

// At the junction the nearer attendant stands on the outside of the
// forward cab. The other stays within the walkable lane by the branch.
export function attendantX(truck) {
  if (truck.fixedPost) return truck.x<0 ? truck.x-2.3 : Math.min(7.9,truck.x-4.7);
  const limit=Math.abs(truck.x)>10 ? 8.1 : 6.02;
  return Math.sign(truck.x)*Math.min(limit,Math.abs(truck.x)-3.04);
}

export function attendantZ(truck) {
  return truck.z + (truck.fixedPost && truck.x<0 ? 2.5 : .82);
}

// Moving the initial feet also moves the stride sampler. Keep the original
// row coordinates intact for when the vehicle leaves or the march passes.
export function startAtBay(a,truck,agents) {
  const x=attendantX(truck);
  // A cab now shares the depth of the front row. Use the first open
  // place along its side, retaining the same lateral walking clearance.
  const offset=truck.fixedPost ? undefined : [.82,.32,-.18,-.68,-1.18,-1.68,1.32,1.82].find(dz=>
    agents.every(b=>a===b || (x-b.x)**2+(truck.z+dz-b.z)**2>.81**2));
  const z=offset===undefined ? attendantZ(truck) : truck.z+offset;
  a.x=a.nearX=a.goal.x=a.lineGoal.x=a.motion.x=x;
  a.z=a.nearZ=a.goal.z=a.lineGoal.z=a.motion.z=z;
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
