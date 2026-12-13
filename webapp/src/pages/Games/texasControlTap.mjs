// A chip touched as part of a camera gesture must never change the raise.
// Measure again on release because mobile browsers can coalesce moves.
export function movedOffTexasControl(state, event) {
  return state.dragged || Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > 10;
}

export function finishTexasControlTap(state, event, pick, actions) {
  if (!state.active || !state.target || state.pointerId !== event.pointerId ||
      event.type !== 'pointerup' || movedOffTexasControl(state, event)) return;
  const target = pick(event)?.target;
  if (target !== state.target || target.userData?.enabled === false) return;
  const { type, value, action } = target.userData;
  if (type === 'chip-button') actions.onChip?.(value);
  else if (type === 'button' && action === 'undo') actions.onUndo?.();
}
