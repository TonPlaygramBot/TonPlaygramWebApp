// Authored in the Career metre frame. Keep the paths to each entrance clear.
// The short practice court fits the gap between the Frashëri hoop and Laguna.
// Liqeni's full-size clay courts already belong to MappedCourts.
export const WEST_COURT = Object.freeze({ id: 'west', slug: 'tennisroyal', x: 33.5, z: 491.9, yaw: Math.PI / 2, w: 6.6, d: 13, h: .92 });
export const VENUE_SITES = Object.freeze([
  { id: 'rinia', slug: 'murlanroyale', x: -43, z: 261, yaw: 0, w: 1.3, d: 1.3, h: .8 },
  { id: 'rinia', slug: 'domino-royal', x: -40, z: 258, yaw: 0, w: 1.3, d: 1.3, h: .8 },
  { id: 'piramida', slug: 'tabletennisroyal', x: 190, z: 509.6, yaw: .18, w: 1.525, d: 2.74, h: .76 },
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
