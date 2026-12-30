// Virtual club doors fitted offline against the Career footprints.
// © OpenStreetMap contributors, ODbL. These are fictional businesses.
// id, shell, wall centre x/z, outward yaw, tested pedestrian route endpoint x/z.
// The original meeting points remain authoritative for jobs and old saves.
export const CLUB_DOORS = Object.freeze(Object.fromEntries([
  ['blloku', '400645219', -192.109, 831.224, -2.936172, -194.54, 822.7],
  ['pazari', '682795143', 447.598, -271.061, -1.444164, 443.467, -270.565],
  ['liqeni', '405363900', -528.398, 1740.27, 1.551656, -517.536, 1736.23],
  ['lounge', '405309607', -151.087, 305.865, 1.787416, -146.358, 304.789],
  ['racing', '396721649', -691.223, 116.377, 1.848703, -688.222, 120.449],
  ['ali', '1188700735', 1522.887, -108.188, -2.396512, 1518.918, -106.552],
  ['todi', '548613540', 1546.015, 421.373, 1.018107, 1551.26, 424.65],
  ['komuna', '416591334', -857.476, 864.876, 0.992118, -860.963, 873.395],
  ['kodra', '1184089138', -1461.834, 1507.015, -0.338698, -1464.105, 1515.907],
  ['sauk', '1132731116', 1647.557, 2236.431, -2.643607, 1647.109, 2227.505],
  ['fuat', '547531526', 2431.217, 969.872, 2.020681, 2437.127, 967.087],
  ['shkoze', '1305647311', 2944.557, -832.554, 2.549643, 2954.4, -836.02],
  ['fresku', '725919733', 3153.53, -1901.104, 0.169928, 3154.05, -1898.053],
  ['kinostudio', '472066303', 2343.02, -2113.375, 1.137476, 2350.663, -2109.776],
  ['maji', '1265498769', 456.659, -1789.011, -1.434657, 454.635, -1788.74],
  ['bulevardi', '1222816990', -347.345, -1887.219, 0.281428, -346.94, -1885.818],
  ['bosko', '449517261', -1325.405, -1317.906, -1.095213, -1330.804, -1315.202],
  ['lapraka', '655089650', -2430.162, -1444.307, 2.497012, -2428.1, -1446.6],
  ['kastriotet', '1204124025', -3937.641, -2493.909, -2.740279, -3930.009, -2499.993],
  ['mezez', '1162616550', -4277.143, -1676.575, 2.588912, -4273.819, -1682.343],
  ['astir', '1162063828', -2923.065, -423.526, 2.496857, -2920.009, -425.792],
  ['yzberisht', '810766982', -3385.519, 371.702, 1.240555, -3383.081, 372.558],
  ['kombinat', '968587403', -4339.056, 1551.079, -2.653001, -4342.3, 1544.932]
].map(([id,building,x,z,yaw,routeX,routeZ])=>[id,Object.freeze({
  id, building, x, z, yaw, routeX, routeZ, nx:Math.sin(yaw), nz:Math.cos(yaw)
})])));

export function atClubDoor(door, person) {
  if (!door || !person || person.carId || person.aircraftId) return false;
  const x=person.x-door.x, z=person.z-door.z;
  if (Math.abs(x)>4.2 || Math.abs(z)>4.2) return false;
  const depth=x*door.nx+z*door.nz;
  return depth>.15 && depth<3.7 && Math.abs(x*door.nz-z*door.nx)<1.9;
}
