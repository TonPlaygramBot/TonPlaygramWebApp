export const ROYALE_PREVIEW_GAMES = Object.freeze([
  Object.freeze({ id: 'bowling-royale', route: '/games/bowling-royale', title: 'Bowling Royale', image: '/assets/icons/bowling-royale-preview.svg', description: 'Free local ten-pin matches and Career challenges.' }),
  Object.freeze({ id: 'rooftop-royale', route: '/games/rooftop-royale', title: 'Rooftop Royale', image: '/assets/icons/rooftop-royale-preview.svg', description: 'Free local rooftop races and Career challenges.' })
]);

export function resolveRoyalePreview(gates = {}, isNative = false) {
  return isNative ? [] : ROYALE_PREVIEW_GAMES.filter(({ id }) => gates[id] === 'true');
}
