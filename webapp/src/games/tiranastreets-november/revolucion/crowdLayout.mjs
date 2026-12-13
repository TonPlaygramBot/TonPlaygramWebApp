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
