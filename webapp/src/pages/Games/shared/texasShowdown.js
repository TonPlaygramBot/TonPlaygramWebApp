// Presentation only: amounts and evaluated five-card hands come from the result.
export function texasShowdownCardKey(card) {
  if (!card || typeof card !== 'object' || card.rank == null || card.suit == null) return '';
  return `${card.rank}${card.suit}`;
}

export function texasShowdownSeats(state) {
  const seats = new Map();
  const contested = state.players.filter((player) => !player.folded && player.hand?.length >= 2).length > 1;
  const board = new Set(state.community.map(texasShowdownCardKey).filter(Boolean));
  for (const pot of state.winners ?? []) {
    for (const winner of pot?.winners ?? []) {
      const seat = winner?.index;
      const player = Number.isInteger(seat) && seat >= 0 ? state.players[seat] : null;
      const amount = Math.max(0, Math.round(winner?.share ?? 0));
      if (!player || player.folded || !Number.isFinite(amount) || amount === 0) continue;
      const existing = seats.get(seat);
      if (existing) {
        existing.amount += amount;
      } else {
        const permitted = new Set([...board, ...(player.hand ?? []).map(texasShowdownCardKey).filter(Boolean)]);
        const keys = new Set((Array.isArray(winner.cards) ? winner.cards : []).map(texasShowdownCardKey));
        const exactHand = contested && keys.size === 5 && [...keys].every((key) => permitted.has(key));
        seats.set(seat, {
          seat,
          amount,
          boardKeys: new Set(exactHand ? [...keys].filter((key) => board.has(key)) : []),
          holeKeys: new Set(exactHand ? [...keys].filter((key) => !board.has(key)) : [])
        });
      }
    }
  }
  return [...seats.values()];
}
