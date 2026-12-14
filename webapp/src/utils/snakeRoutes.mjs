// Local generation places the drops first. If those ranges occupy the board,
// turn alternating drops into climbs without moving either end of a route.
// Existing matches and server boards never enter this function.
export function balanceLocalRoutes(snakes, ladders) {
  const drops = Object.keys(snakes).map(Number);
  const climbs = Object.keys(ladders).length;
  const reverse = Math.floor((drops.length - climbs) / 2);
  for (let i = 0; i < reverse; i++) {
    const high = drops[2 * i + 1];
    ladders[snakes[high]] = high;
    delete snakes[high];
  }
}
