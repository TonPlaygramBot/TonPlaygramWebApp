// © OpenStreetMap contributors, ODbL 1.0. Albania 2026-12-12.
// Existing game edges only. A nearby parallel line may be a different
// surface or a road. Never classify by the nearest deck or street name.
// [way, version, ax, az, bx, bz, surface, lit=yes]
const crossings=[
  [458895694, 2, -1376.23, 731.11, -1382.89, 701.76, 'asphalt', true],
  [727026017, 1, -1131.89, 679.88, -1141.6, 650.03, 'paving_stones', true],
  [727026018, 1, -1114.08, 675.38, -1122.89, 648.88, 'asphalt', true],
  [176211261, 3, -891.25, 601.22, -885.25, 627.98, 'paved', true],
  [459034652, 3, -649.09, 546.31, -642.84, 579.71, 'wood', true],
  [727041333, 2, -469.72, 511.07, -463.54, 539.72, 'asphalt', true],
  [666339402, 3, -451.69, 507.36, -445.78, 536.56, 'asphalt', true],
  [734850674, 3, 57.45, 400.4, 63.1, 427.89, 'asphalt', true],
  [734635057, 1, 59.6, 428.69, 53.76, 401.07, 'asphalt', true],
  [733085215, 4, 82.12, 395.03, 87.67, 421.97, 'paving_stones', true],
  [733085213, 2, 85.53, 422.55, 79.98, 395.54, 'asphalt', true],
  [176211265, 8, 278.87, 351.56, 286.28, 384.99, 'paving_stones', true],
  [666339412, 3, 523.55, 281.47, 515.2, 249.79, 'paving_stones', true],
  [1225086400, 2, 544.34, 260.4, 536.01, 227.73, 'paving_stones', false],
  [672845651, 7, 637.77, 121.26, 655.04, 131.47, 'paving_stones', true],
  [1225086410, 3, 761.82, -24.08, 778.65, -8.26, 'concrete', false],
  [1225086411, 4, 768.85, -31.61, 785.56, -15.3, 'concrete', false],
  [467765580, 3, 1096.61, -193.25, 1081.72, -219.0, 'concrete', true],
  [1225086421, 2, 1292.7, -335.21, 1297.33, -307.0, 'paving_stones', false],
  [1225086425, 2, 1314.55, -316.54, 1310.35, -340.85, 'paving_stones', false],
];
const byEndpoints=new Map();
function edge(ax,az,bx,bz){return ax<bx||ax===bx&&az<bz?`${ax},${az}:${bx},${bz}`:`${bx},${bz}:${ax},${az}`;}
for(const [way,version,ax,az,bx,bz,surface,lit] of crossings){
  byEndpoints.set(edge(ax,az,bx,bz),Object.freeze({way,version,surface,lit}));
}

export function lanaBridgeDeck(road){
  if(!road.walk||!road.bridge||road.tunnel)return;
  return byEndpoints.get(edge(road.a[0],road.a[1],road.b[0],road.b[1]));
}
