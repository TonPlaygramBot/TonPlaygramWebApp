// Keep the free local match playable even if the preferred models are stalled.
export async function resolveLocalChessInitialSet(preferred, buildFallback, timeoutMs = 9000) {
  let timer;
  try {
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    const set = await Promise.race([Promise.resolve(preferred).catch(() => null), deadline]);
    return set ?? buildFallback();
  } finally {
    clearTimeout(timer);
  }
}

// Preserve each live holder (selection, replay and captured pieces all point
// at it). Only the temporary procedural children are replaced. Build all
// twelve prototypes first so a partial download can never erase a piece.
export function restoreOriginalPieces(holders, originals, { clone, swap, dispose }) {
  if (!holders.length || holders.some((holder) => !holder.isGroup)) return null;
  const prepared = { white: {}, black: {} };
  for (const type of ['P', 'R', 'N', 'B', 'Q', 'K']) {
    for (const color of ['white', 'black']) {
      const source = originals?.[color]?.[type];
      if (!source) return null;
      const model = clone(source);
      model.position.set(0, 0, 0);
      prepared[color][type] = model;
    }
    // Match the original opening's material swap even if the player has
    // already moved a home-rank piece away from its starting square.
    if (type !== 'P') swap(prepared.white[type], prepared.black[type]);
  }
  const replacements = holders.map(({ userData: { w, t } }) => {
    const color = w ? 'white' : 'black';
    const model = prepared[color][t]?.clone(true);
    model?.traverse((child) => {
      if (child.isMesh) child.userData.__pieceColor = color;
    });
    return model;
  });
  if (replacements.some((model) => !model)) return null;
  holders.forEach((holder, index) => {
    dispose(holder);
    holder.clear();
    holder.add(replacements[index]);
  });
  return prepared;
}
