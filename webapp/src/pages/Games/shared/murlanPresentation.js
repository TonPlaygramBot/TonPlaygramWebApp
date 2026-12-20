// Presentation only. The public current combo still determines what can beat it.
export function murlanUnderlay(previous, state, existing = []) {
  if (!previous || !state.tableCards.length ||
      (state.lastActionId ?? 0) < (previous.lastActionId ?? 0)) return [];
  const played = state.lastAction?.type === 'PLAY' && state.lastActionId !== previous.lastActionId;
  const oldCards = played ? [...existing, ...previous.tableCards] : existing;
  const discardIds = new Set(state.discardPile.map(({ id }) => id));
  const latestIds = new Set(state.tableCards.map(({ id }) => id));
  const seen = new Set();
  return oldCards.filter(({ id }) => {
    if (!discardIds.has(id) || latestIds.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(-5); // Bound physical pile height; older public cards go to discard.
}

export const MURLAN_LAND_READ_MS = 350;
export const MURLAN_OPPONENT_HEIGHT = 2.63;
export const MURLAN_ANKLE_ADVANCE = .085;

// Damping caps the frame jump after a paused or backgrounded browser.
export function murlanCameraBlend(previousTime, now, reduced) {
  if (reduced) return 1;
  return 1 - Math.exp(-Math.min(50, Math.max(0, now - previousTime)) / 125);
}

export function murlanCameraZoom(focusKind, reduced, portrait) {
  if (reduced) return 1;
  if (focusKind === 'cards') return portrait ? 1.06 : 1.09;
  return focusKind === 'opponent' ? 1.04 : 1;
}
