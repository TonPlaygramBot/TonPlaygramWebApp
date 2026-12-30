// Authored in the Career metre frame. Keep the paths to each entrance clear.
// The short practice court fits the gap between the Frashëri hoop and Laguna.
// Liqeni's full-size clay courts already belong to MappedCourts.
export const WEST_COURT = Object.freeze({ id: 'west', slug: 'tennisroyal', x: 33.5, z: 491.9, yaw: Math.PI / 2, w: 6.6, d: 13, h: .92 });
// © OpenStreetMap contributors, ODbL. Park rings from localLifeData.
// Authored play sites in metres. Route to the path between the two seats,
// keep the actual tables off that path. Never refit the city at startup.
export const PARK_GAMES = Object.freeze([
  [248355616, "Parku i Galerisë Kombëtare të Arteve", 50.24, 194.065, 55.246, 195.171, 54.315, 190.953, 1.788],
  [248993659, "Parku Ali Demi", 1472.26, -0.55, 1476.197, -0.312, 1473.617, 3.153, -2.211],
  [379558197, "Parku 1 Kilometër", -2226.44, -619.72, -2222.742, -621.09, -2226.216, -623.658, 2.505],
  [543914248, "Panorama", -695.03, -951.06, -691.435, -952.682, -695.078, -955.004, 2.574],
  [657646043, "Lulishtja Fan Stilian Noli", 412.705, 115.65, 413.359, 119.797, 409.354, 118.179, 2.758],
  [672484138, "Sheshi Rekreativ Tika", 395.6, 2440.94, 399.473, 2441.685, 397.833, 2437.689, 1.96],
  [672493814, "Sheshi Rekreativ tek Sitki Çiço", 1733.195, -627.17, 1731.352, -623.683, 1729.262, -627.464, 2.076],
  [836446505, "Parku Gintash", -2319.445, -1253.74, -2315.571, -1254.479, -2317.218, -1250.485, -1.962],
  [964246668, "Parku i Artit", 2597.53, -1970.375, 2593.65, -1971.081, 2595.33, -1967.102, -1.171],
  [1153248057, "Tre Manjolat", 1423.158, 700.633, 1420.587, 703.624, 1424.87, 704.186, -0.131],
  [1291703569, "American Corner", 552.205, 151.555, 556.208, 148.352, 557.235, 152.548, -1.331]
].map(([way,name,x,z,mx,mz,dx,dz,yaw])=>Object.freeze({
  id:'park-'+way, name, way, x, z, mx, mz, dx, dz, yaw
})));
export const VENUE_SITES = Object.freeze([
  { id: 'rinia', slug: 'murlanroyale', x: -43, z: 261, yaw: 0, w: 1.3, d: 1.3, h: .8 },
  { id: 'rinia', slug: 'domino-royal', x: -40, z: 258, yaw: 0, w: 1.3, d: 1.3, h: .8 },
  { id: 'piramida', slug: 'tabletennisroyal', x: 190, z: 509.6, yaw: .18, w: 1.525, d: 2.74, h: .76 },
  ...PARK_GAMES.flatMap(({id,mx,mz,dx,dz,yaw})=>[
    {id,slug:'murlanroyale',x:mx,z:mz,yaw,w:1.3,d:1.3,h:.8},
    {id,slug:'domino-royal',x:dx,z:dz,yaw,w:1.3,d:1.3,h:.8}
  ]),
  WEST_COURT,
  { id: 'skenderbej', slug: 'kartroyale', x: -48, z: 56, yaw: .28, w: .52, d: .52, h: 2.6 },
  { id: 'mother', slug: 'kartroyale', x: 254, z: 1051, yaw: .18, w: .52, d: .52, h: 2.6 }
].map(Object.freeze));

export function venueObstacles(ground) {
  return VENUE_SITES.map(({id, slug, x, z, yaw, w, d, h}) => {
    const net = slug === 'tennisroyal';
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const p = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v]) => {
      const dx = u * w * (net ? .425 : .5), dz = v * (net ? .035 : d / 2);
      return [x + dx*c + dz*s, z - dx*s + dz*c];
    });
    return {id:'venue-'+id+'-'+slug, fixture:true, baseY:ground(x,z)+.08, h, minY:0, p};
  });
}
