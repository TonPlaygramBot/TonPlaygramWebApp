// The march advances along local -Z. Rotate it onto a direction in the shared
// Tirana map, preserving the map's metre scale and rendered surface heights.
function frame(x, y, z, dx, dz) {
  return Object.freeze({ x, y, z, yaw: Math.atan2(-dx, -dz) });
}

const routes = [
  frame(-86, .08, -97, 1, .503),    // Skënderbej paving, facing Et'hem Bey
  frame(38.6, .11, 255, .207, 1),   // Dëshmorët e Kombit beside Rinia
  frame(64.45, .18, 376, .208, 1),  // Lana bridge deck
  frame(109, .08, 521.9, 1, -.209), // Pedestrian approach to the Pyramid
  frame(104.8, .11, 570, .208, 1)   // Boulevard alongside Kryeministria
];

export function routeFor(chapter) {
  return routes[chapter];
}
