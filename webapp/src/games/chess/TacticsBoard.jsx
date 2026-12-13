import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  Star,
  X
} from 'lucide-react';
import {
  DRAW_LABELS,
  findKing,
  getBoardState,
  isPlayerInCheck
} from './chessRules.mjs';
import {
  TACTICS,
  awardBadge,
  labelMove,
  legal,
  moveKey,
  readBadges,
  square,
  startTactic,
  tryTactic
} from './tactics.mjs';
import TacticsPiece from './TacticsPiece.jsx';
import './tactics.css';

const pieceNames = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
  P: 'pawn'
};
const color = (white) => (white ? 'White' : 'Black');
const cells = Array.from({ length: 64 }, (_, i) => i);
const number = (i) => String(i + 1).padStart(2, '0');

function coach(state, puzzle, promotion, hints) {
  const { phase, board, remaining, hint, line } = state;
  const player = color(getBoardState(board).turnWhite);
  if (phase === 'won') return ['Checkmate', puzzle.lesson];
  if (phase === 'retry') {
    const reason = remaining ? ' and prevent mate next turn.' : ' to stay in the game.';
    const feedback = state.draw
      ? DRAW_LABELS[state.draw] + '. Find a win instead.'
      : player + ' can play ' + labelMove(state.reply) + reason;
    return ['Try a different move', feedback];
  }
  if (phase === 'reply') return ['Forced reply', player + ' has only one legal move.'];
  if (promotion) return ['Choose a piece', 'Pick the piece that completes the checkmate.'];
  if (hints === 2) {
    const extra = hint[4] ? ' and promote to a ' + pieceNames[hint[4]] : '';
    return ['Hint 2 of 2', 'Play ' + hint.slice(0, 2) + '–' + hint.slice(2, 4) + extra + '.'];
  }
  if (hints) {
    return ['Hint 1 of 2', line.length
      ? 'Look for a check from the piece on ' + hint.slice(0, 2) + '.'
      : puzzle.clue];
  }
  if (line.length) {
    return ['Finish the combination', 'Your opponent played ' + labelMove(line.at(-1)) +
      '. Check the king with no legal reply.'];
  }
  const note = remaining === 2 ? 'Your opponent replies automatically.' : 'You have one move.';
  return ['Find checkmate', puzzle.setup || 'Tap a piece, then a marked square. ' + note];
}

function Tactic({ puzzle, onWin, onNext, final }) {
  const [state, setState] = useState(() => startTactic(puzzle));
  const [picked, setPicked] = useState('');
  const [promotion, setPromotion] = useState(null);
  const [assisted, setAssisted] = useState(false);
  const [hints, setHints] = useState(0);
  const { board, line, phase, hint, remaining } = state;
  const moves = useMemo(() => legal(board), [board]);
  const white = getBoardState(board).turnWhite;
  const flipped = puzzle.fen.split(' ')[1] === 'b';
  const last = line.at(-1);
  const check = isPlayerInCheck(board, white)
    ? square(...findKing(board, white))
    : null;
  const won = phase === 'won';
  const canPlay = phase === 'play';
  const retry = phase === 'retry';

  function reset(next) {
    setPicked('');
    setPromotion(null);
    setHints(0);
    setState(next);
  }
  function restart() {
    reset(startTactic(puzzle));
    setAssisted(false);
  }

  useEffect(() => {
    if (phase !== 'reply') return;
    const timer = setTimeout(() => setState(state.continuation), 850);
    return () => clearTimeout(timer);
  }, [phase, state]);

  function play(move) {
    const next = tryTactic(state, moveKey(move));
    if (next.phase === 'won') onWin(!assisted);
    if (next.phase === 'retry') setAssisted(true);
    reset(next);
  }

  function select(name, piece) {
    if (!canPlay || promotion) return;
    if (piece?.w === white) {
      setPicked(picked === name ? '' : name);
      return;
    }
    if (!picked) return;
    const choices = moves.filter((m) => moveKey(m).startsWith(picked + name));
    if (choices.length > 1) setPromotion(choices);
    else if (choices.length) play(choices[0]);
    else setPicked('');
  }

  const targets = new Set(
    picked
      ? moves
          .filter((m) => moveKey(m).startsWith(picked))
          .map((m) => square(m.toR, m.toC))
      : []
  );
  const [title, feedback] = coach(state, puzzle, promotion, hints);
  return (
    <>
      <div className="ct-turn">
        <span>
          <i className={(won ? !white : white) ? 'white' : ''} />
          {won ? color(!white) + ' wins' : color(white) + ' to move'}
        </span>
        <b>
          {line.map((m) => labelMove(m)).join('  ·  ') ||
            'Mate in ' + remaining}
        </b>
      </div>
      <div className="ct-field">
        <div className="ct-board" role="group" aria-label="Chessboard">
          {cells.map((index) => {
            const pos = flipped ? 63 - index : index;
            const r = Math.floor(pos / 8),
              c = pos % 8,
              name = square(r, c),
              piece = board[r][c];
            const source = picked === name,
              target = targets.has(name);
            const focus =
              hints > 0 &&
              (hint.slice(0, 2) === name ||
                (hints > 1 && hint.slice(2, 4) === name));
            const recent =
              last &&
              (square(last.toR, last.toC) === name ||
                square(last.fromR, last.fromC) === name);
            const classes = [
              (r + c) % 2 ? 'dark' : 'light',
              check === name && 'check',
              focus && 'hint',
              recent && 'recent',
              source && 'source',
              target && (piece ? 'take' : 'to')
            ]
              .filter(Boolean)
              .join(' ');
            const content = piece
              ? color(piece.w) + ' ' + pieceNames[piece.t]
              : 'empty';
            return (
              <button
                type="button"
                key={name}
                className={classes}
                aria-label={
                  name + ', ' + content + (target ? ', legal move' : '')
                }
                aria-pressed={source}
                data-square={name}
                disabled={!canPlay || !!promotion}
                onClick={() => select(name, piece)}
              >
                {index % 8 === 0 && <small>{name[1]}</small>}
                {index >= 56 && <small className="file">{name[0]}</small>}
                {piece && <TacticsPiece piece={piece} />}
              </button>
            );
          })}
        </div>
        {promotion && (
          <div className="ct-promote" role="group" aria-label="Promote pawn">
            <div>
              {promotion.map((m) => (
                <button
                  type="button"
                  key={m.promotion}
                  onClick={() => play(m)}
                  aria-label={'Promote to ' + pieceNames[m.promotion]}
                >
                  <TacticsPiece piece={{ t: m.promotion, w: white }} />
                </button>
              ))}
              <button
                type="button"
                aria-label="Cancel promotion"
                onClick={() => setPromotion(null)}
              >
                <X size={20} />
              </button>
            </div>
          </div>
        )}
      </div>
      <section className={'ct-note ' + phase} aria-live="polite">
        <strong>
          {won &&
            (assisted ? (
              <Check size={18} />
            ) : (
              <Star size={16} fill="currentColor" />
            ))}
          {title}
        </strong>
        <p>{feedback}</p>
      </section>
      <div className="ct-actions">
        <button type="button" onClick={restart}>
          <RotateCcw size={16} />
          Restart
        </button>
        {won ? (
          <button type="button" className="next" onClick={onNext}>
            {final ? 'View results' : 'Next puzzle'}
            <ChevronRight size={17} />
          </button>
        ) : retry ? (
          <button
            type="button"
            className="next"
            onClick={() => reset(state.previous)}
          >
            Try again
            <ChevronRight size={17} />
          </button>
        ) : (
          <button
            type="button"
            className="next"
            disabled={!canPlay || !!promotion || hints === 2}
            onClick={() => {
              setAssisted(true);
              setHints(hints + 1);
              setPicked('');
            }}
          >
            <Lightbulb size={17} />
            {hints ? 'Show move' : 'Hint'}
          </button>
        )}
      </div>
    </>
  );
}

export default function TacticsBoard({ onClose }) {
  const dialog = useRef(null);
  const [badges, setBadges] = useState(readBadges);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      TACTICS.findIndex((p) => !badges[p.id])
    )
  );
  const puzzle = TACTICS[index];
  const count = Object.keys(badges).length;
  const clean = Object.values(badges).filter((n) => n === 2).length;
  useEffect(() => {
    const node = dialog.current;
    if (node.showModal) node.showModal();
    else node.setAttribute('open', '');
    return () => node.close?.();
  }, []);

  return (
    <dialog
      aria-label="Chess tactics"
      ref={dialog}
      className="chess-tactics"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="ct-body">
        <header>
          <div>
            <small>CHESS BATTLE ROYAL</small>
            <h2>Tactics</h2>
          </div>
          <span>
            {count} / {TACTICS.length} solved
          </span>
          <button type="button" onClick={onClose} aria-label="Close tactics">
            <X size={19} />
          </button>
        </header>
        <div className="ct-progress" aria-hidden="true">
          {TACTICS.map((p, i) => (
            <i
              key={p.id}
              data-mark={badges[p.id]}
              className={i === index ? 'current' : ''}
            />
          ))}
        </div>
        {puzzle ? (
          <>
            <nav aria-label="Puzzles">
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                disabled={!index}
                aria-label="Previous puzzle"
              >
                <ChevronLeft size={20} />
              </button>
              <label>
                <b>{number(index)}</b>
                {puzzle.name}
                <ChevronDown size={15} />
                <select
                  value={index}
                  aria-label="Choose puzzle"
                  onChange={(e) => setIndex(Number(e.target.value))}
                >
                  {TACTICS.map((p, i) => (
                    <option key={p.id} value={i}>
                      {number(i)} · {p.name} · Mate in {p.moves}
                      {badges[p.id] ? ' ✓' : ''}
                    </option>
                  ))}
                  <option value={TACTICS.length}>View results</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setIndex(index + 1)}
                aria-label="Next puzzle"
              >
                <ChevronRight size={20} />
              </button>
            </nav>
            <Tactic
              key={puzzle.id}
              puzzle={puzzle}
              final={index === TACTICS.length - 1}
              onWin={(perfect) =>
                setBadges(awardBadge(badges, puzzle.id, perfect))
              }
              onNext={() => setIndex(index + 1)}
            />
          </>
        ) : (
          <section className="ct-results">
            <h3>
              {count === TACTICS.length
                ? 'All puzzles solved'
                : 'Your progress'}
            </h3>
            <p>
              {clean} {clean === 1 ? 'star' : 'stars'} earned. Solve a puzzle
              without hints or retries to earn a star.
            </p>
            {TACTICS.map((p, i) => (
              <button
                type="button"
                key={p.id}
                onClick={() => {
                  setIndex(i);
                  dialog.current.scrollTop = 0;
                }}
              >
                <b>{number(i)}</b>
                {p.name}
                <span>
                  {badges[p.id] === 2 ? (
                    <Star size={17} aria-label="Star" fill="currentColor" />
                  ) : badges[p.id] ? (
                    <Check size={19} aria-label="Solved" />
                  ) : (
                    'Mate in ' + p.moves
                  )}
                </span>
              </button>
            ))}
          </section>
        )}
      </div>
    </dialog>
  );
}
