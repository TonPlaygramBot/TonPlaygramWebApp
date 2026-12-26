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

// A PASS advances the authoritative action id, but it does not replace the
// public combo. The current card flight and read window must survive it.
// A new play, cleared trick or backwards/reconnected state invalidates it.
export function murlanSamePublicPlay(previous, state) {
  const before = previous?.tableCards;
  const after = state?.tableCards;
  const last = previous?.lastActionId;
  const next = state?.lastActionId;
  return Number.isInteger(last) && Number.isInteger(next) && next >= last &&
    (next === last || state.lastAction?.type === 'PASS') &&
    Array.isArray(before) && Array.isArray(after) && before.length > 0 &&
    before.length === after.length && before.every((card, i) =>
      card?.id != null && card.id === after[i]?.id);
}

export function murlanReadingPlay(focus, state, now) {
  if (!focus || !(now < focus.until)) return false;
  return murlanSamePublicPlay({
    lastActionId: focus.actionId,
    tableCards: focus.cards
  }, state);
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

// Collected cards are a flat physical stack, in separate stable slots on the
// felt. Use a thinner profile only for stored cards; the played and held cards
// regain their original full three-dimensional scale through their own paths.
export function murlanPileLayout(cardWidth, cardHeight, cardDepth, publicScale, modelScale = 1) {
  const depthScale = .18;
  const thickness = cardDepth * depthScale;
  const gap = .00015 * modelScale;
  // Longitudinal clearance remains valid even for the widest public combo.
  const side = Math.max(.56 * modelScale, cardWidth * .85);
  const setback = cardHeight * (publicScale + 1) * .5 + .12 * modelScale;
  return {
    side, setback, depthScale, thickness,
    height(index) { return thickness * .5 + gap + index * (thickness + gap); }
  };
}
