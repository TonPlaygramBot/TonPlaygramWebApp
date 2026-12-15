import { useCallback, useEffect, useState } from 'react';

// The action index stays on the previous actor while their move is being
// shown. On a new street the very same seat can then act again.
function turnKey(state) {
  const actor = state.players[state.actionIndex];
  if (!actor || actor.folded || actor.allIn || actor.chips <= 0 ||
      state.stage === 'showdown' || state.pendingActionAdvance) return null;
  return JSON.stringify([
    state.handId, state.stage, state.actionIndex, actor.id,
    state.lastActionId, state.currentBet, actor.bet
  ]);
}

export function useTexasTurn(gameState, setGameState, applyAction, duration) {
  const actor = gameState.players[gameState.actionIndex];
  const key = turnKey(gameState);
  const isHumanTurn = key !== null && Boolean(actor?.isHuman);
  const [turnCountdown, setTurnCountdown] = useState(duration);
  const actionOnTimeout = gameState.currentBet > actor?.bet ? 'fold' : 'check';

  const handleAction = useCallback((action, amount) => {
    if (!isHumanTurn) return;
    setGameState(previous => {
      // Two taps (or a timeout and a tap) can queue before React renders.
      // Check the state being updated as well as the displayed controls.
      if (turnKey(previous) !== key || !previous.players[previous.actionIndex]?.isHuman) return previous;
      return applyAction(previous, action, amount);
    });
  }, [isHumanTurn, key, setGameState, applyAction]);

  useEffect(() => {
    if (key == null) return undefined;
    setTurnCountdown(duration);
    const expires = Date.now() + duration * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((expires - Date.now()) / 1000));
      setTurnCountdown(remaining);
      if (!remaining) {
        clearInterval(timer);
        handleAction(actionOnTimeout);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [key, duration, handleAction, actionOnTimeout]);

  return { isHumanTurn, turnKey: key, turnCountdown, handleAction };
}
