// Shared calibrated starting point for the two Tirana renderers.
// Preserve local base colors; adjust light and dielectric material response.
const unit = n => Number.isFinite(n) ? Math.max(0, Math.min(1,n)) : 0;
export const CLEAR_URBAN_DAY = Object.freeze({daylight:1,cloud:.1,golden:0,night:0});
export const URBAN_DAY_COLORS = Object.freeze({sun:'#fff7ec',ground:'#77716a',skyFill:'#e2e9ec'});
export const URBAN_ASPHALT = Object.freeze({roughness:.95,metalness:0,normalStrength:.29,repeatMetres:5});
export const URBAN_GLAZING = Object.freeze({roughness:.37,metalness:0});
export function urbanDaylight({daylight,cloud,golden,night}) {
  daylight=unit(daylight);cloud=unit(cloud);golden=unit(golden);night=unit(night);
  return {
    skyFill:.42+night*.46+daylight*(.82+cloud*.52),
    direct:.08+daylight*3.12*(1-cloud*.82),
    exposure:.96+golden*.07+night*.14,
    environment:.23+daylight*.31+night*.16
  };
}
