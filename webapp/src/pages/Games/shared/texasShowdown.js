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

// Visual ownership only: once launched, the same amount is no longer on
// the central stack. Arrival moves that amount from flight to the recipient.
// Never change the evaluated result or the authoritative chip balances.
export function createTexasShowdownVisualLedger(awards) {
  const pending = Object.fromEntries(awards.map(({ seat, amount }) => [seat, amount]));
  const airborne = new Map();
  const launched = new Set();
  let resting = awards.reduce((sum, award) => sum + award.amount, 0);
  let outstanding = resting;
  return {
    pending,
    get resting() { return resting; },
    get outstanding() { return outstanding; },
    launch(seat) {
      if (launched.has(seat)) return 0;
      const amount = pending[seat] ?? 0;
      if (!amount) return 0;
      launched.add(seat);
      airborne.set(seat, amount);
      resting -= amount;
      return amount;
    },
    land(seat, value) {
      const amount = Math.min(airborne.get(seat) ?? 0, Math.max(0, value));
      if (!amount) return 0;
      airborne.set(seat, airborne.get(seat) - amount);
      pending[seat] -= amount;
      outstanding -= amount;
      return amount;
    },
    finishImmediately() {
      resting = 0;
      outstanding = 0;
      airborne.clear();
      for (const seat of Object.keys(pending)) pending[seat] = 0;
    }
  };
}
