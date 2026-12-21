// Presentation only: stable outcome IDs, weights, saved games and points stay in the core.
const gamePieces = Object.freeze({
  chip: Object.freeze({name:'Pool Royale', face:'POOL ROYALE', glyph:'❽', piece:'Topi i zi 8'}),
  bolt: Object.freeze({name:'Domino Royal 3D', face:'DOMINO ROYAL', glyph:'⠶', piece:'Guri i dominosë'}),
  crown: Object.freeze({name:'Chess Battle Royal', face:'CHESS ROYAL', glyph:'♞', piece:'Kali i shahut'}),
  gem: Object.freeze({name:'Murlan Royale', face:'MURLAN ROYALE', glyph:'♠', piece:'Letrat e Murlanit'}),
  star: Object.freeze({name:'Ludo Battle Royal', face:'LUDO ROYAL', glyph:'⚄', piece:'Zari i Ludos'}),
  bonus: Object.freeze({name:'Bowling Royale · Bonus', face:'BOWLING BONUS', glyph:'🎳', piece:'Kunjat dhe topi i Bowling'})
});

export function jackpotGamePiece(id) {
  return Object.hasOwn(gamePieces, id) ? gamePieces[id] : null;
}

export function labelJackpotGameSymbols(symbols) {
  return symbols.map(symbol => {
    const piece = jackpotGamePiece(symbol.id);
    return piece ? {...symbol, label:piece.name, faceLabel:piece.face} : symbol;
  });
}
