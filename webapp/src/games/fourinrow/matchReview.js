import { cloneBoard, getDropRow, getWinningCells, isFull } from '../../utils/fourInRowGame.js';

export const oppositeChip = (chip) => chip === 'player' ? 'ai' : 'player';

// Keep a contiguous run of confirmed positions. After joining mid-game or
// missing several drops, we know the position but cannot infer their order.
export function recordPosition(frames, board) {
  const last = frames.at(-1);
  const previous = last?.board;
  const start = () => [{
    board: cloneBoard(board),
    number: board.flat().filter(Boolean).length,
    move: null
  }];
  if (previous?.length !== board.length || previous[0].length !== board[0].length) return start();
  let move = null;
  for (let row = 0; row < board.length; row++) {
    for (let col = 0; col < board[row].length; col++) {
      const chip = board[row][col];
      if (chip === previous[row][col]) continue;
      if (move || previous[row][col] || !chip || getDropRow(previous, col) !== row ||
          last.move?.chip === chip) return start();
      move = { chip, col, row };
    }
  }
  return move
    ? [...frames, { board: cloneBoard(board), number: last.number + 1, move }]
    : frames;
}

export function trialDrop(frame, col, chip) {
  const row = getDropRow(frame.board, col);
  if (row === -1 || getWinningCells(frame.board, chip) || getWinningCells(frame.board, oppositeChip(chip))) {
    return null;
  }
  const board = cloneBoard(frame.board);
  board[row][col] = chip;
  return { board, number: frame.number + 1, move: { chip, row, col } };
}

// Only consider legal drops. An open space in a diagonal may be unsupported.
function winningColumns(board, chip) {
  const columns = [];
  for (let c = 0; c < board[0].length; c++) {
    const r = getDropRow(board, c);
    if (r < 0) continue;
    const candidate = cloneBoard(board);
    candidate[r][c] = chip;
    if (getWinningCells(candidate, chip)) columns.push(c + 1);
  }
  return columns;
}

function winningSquares(board, columns) {
  return columns.map(number => [getDropRow(board, number - 1), number - 1]);
}

export function explainPosition(frame, previous) {
  const { board, move } = frame;
  if (!move) return {
    title: frame.number ? 'Table restored' : 'Opening position',
    note: frame.number ? 'Review starts from the first confirmed position.' : 'Press play or step through each drop.'
  };
  const { chip, col } = move;
  const rival = oppositeChip(chip);
  const line = getWinningCells(board, chip);
  if (line) {
    const direction = line[0][0] === line[1][0] ? 'horizontal' : line[0][1] === line[1][1] ? 'vertical' : 'diagonal';
    return { title: 'Four connected', note: 'Column ' + (col + 1) + ' completes a ' + direction + ' line.', line, terminal: true };
  }
  if (isFull(board)) return { title: 'Draw', note: 'The last space is filled with no line of four.', terminal: true };
  const missed = winningColumns(previous.board, chip);
  if (missed.length) return { title: 'Missed win', note: 'Column ' + missed[0] + ' would have connected four immediately.' };
  const reply = winningColumns(board, rival);
  if (reply.length) {
    const color = rival === 'player' ? 'Red' : 'Blue';
    return {
      title: 'Winning reply',
      note: color + ' can win next in ' + (reply.length === 1 ? 'column ' : 'columns ') +
        reply.join(' or ') + '.',
      targets: winningSquares(board, reply)
    };
  }
  const options = winningColumns(board, chip);
  if (options.length > 1) return {
    title: 'Double threat',
    note: 'Columns ' + options[0] + ' and ' + options[1] + ' both offer a win next turn.',
    targets: winningSquares(board, options)
  };
  if (winningColumns(previous.board, rival).includes(col + 1)) {
    return { title: 'Win blocked', note: 'Column ' + (col + 1) + ' stops an immediate four.' };
  }
  if (options.length) return {
    title: 'Winning chance',
    note: (chip === 'player' ? 'Red' : 'Blue') + ' threatens to connect four in column ' + options[0] + '.',
    targets: winningSquares(board, options)
  };
  return { title: 'Open position', note: 'Neither side can win in one drop.' };
}
