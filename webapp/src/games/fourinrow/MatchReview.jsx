import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Undo2, X } from 'lucide-react';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import { explainPosition, oppositeChip, trialDrop } from './matchReview.js';
import './match-review.css';

const chipName = chip => chip === 'player' ? 'Red' : 'Blue';

export default function MatchReview({ frames, onClose }) {
  const dialog = useRef(null);
  const end = frames.length - 1;
  const [index, setIndex] = useState(end);
  const [playing, setPlaying] = useState(false);
  // null shows recorded play. [] starts a branch just before the selected drop.
  const [variation, setVariation] = useState(null);
  const selected = frames[index];
  const frame = variation ? variation.at(-1) ?? frames[index - 1] : selected;
  const previous = variation ? variation.at(-2) ?? frames[index - 1] : frames[index - 1];
  const { board, move } = frame;
  const turn = variation?.length ? oppositeChip(move.chip) : selected.move?.chip;
  const review = variation?.length === 0 ? {
    title: 'Try another column',
    note: chipName(turn) + ' played column ' + (selected.move.col + 1) + '. Tap a column, then play the reply.'
  } : explainPosition(frame, previous);

  useTelegramBackButton(onClose);
  useEffect(() => {
    const node = dialog.current;
    if (node.showModal) node.showModal();
    else node.setAttribute('open', '');
    return () => node.close?.();
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (index >= end) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setIndex(index + 1), 1350);
    return () => window.clearTimeout(timer);
  }, [index, playing, end]);

  function seek(position) {
    setPlaying(false);
    setIndex(position);
  }
  function drop(col) {
    const result = trialDrop(frame, col, turn);
    if (result) setVariation([...variation, result]);
  }

  return (
    <dialog className="four-review" aria-label="Match review" ref={dialog}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="four-review-heading">
        <div>
          <small>{variation ? 'Practice' : 'Match review'}</small>
          <h2>{variation ? 'What if?' : 'Move ' + frame.number + ' of ' + frames[end].number}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close review"><X /></button>
      </div>
      <div className="four-review-sides">
        <span><i className="four-review-chip player" />You</span>
        <span><i className="four-review-chip ai" />Rival</span>
        <strong aria-live="polite">
          {variation && !review.terminal ? chipName(turn) + ' to drop'
            : move ? chipName(move.chip) + ' · Column ' + (move.col + 1) : 'Start'}
        </strong>
      </div>

      <div className="four-review-board" role="group" aria-label={variation ? 'Practice board' : 'Recorded board'}>
        {board[0].map((_, col) => {
          const column = <>
            <b>{col + 1}</b>
            {board.map((row, r) => {
              const latest = move?.row === r && move.col === col;
              const connected = review.line?.some(([y, x]) => y === r && x === col);
              const target = review.targets?.some(([y, x]) => y === r && x === col);
              return (
                <span key={r} className="four-review-hole" aria-hidden="true">
                  {target && <i className="four-review-target" />}
                  {row[col] && <i className={'four-review-chip ' + row[col] + (latest ? ' latest' : '') + (connected ? ' connected' : '')} />}
                </span>
              );
            })}
          </>;
          const stack = board.map(row => row[col]).filter(Boolean).reverse().map(chipName);
          const label = 'Column ' + (col + 1) + ', ' + (stack.length ? 'bottom to top ' + stack.join(', ') : 'empty');
          return variation ? (
            <button key={col} type="button" aria-label={'Practice drop. ' + label}
              disabled={Boolean(board[0][col]) || review.terminal} onClick={() => drop(col)}>
              {column}
            </button>
          ) : <div key={col} role="img" aria-label={label}>{column}</div>;
        })}
      </div>

      <div className="four-review-insight" aria-live="polite">
        <strong>{review.title}</strong>
        <p>{review.note}</p>
      </div>

      {variation ? (
        <div className="four-review-practice">
          <button type="button" disabled={!variation.length} onClick={() => setVariation(variation.slice(0, -1))}>
            <Undo2 size={18} />Undo
          </button>
          <button type="button" onClick={() => setVariation(null)}>Back to review</button>
        </div>
      ) : <>
        <input type="range" min="0" max={end} step="1" value={index}
          aria-label="Review move" aria-valuetext={'Move ' + frame.number}
          onChange={event => seek(Number(event.currentTarget.value))} />
        <div className="four-review-nav">
          <button type="button" disabled={index === 0} aria-label="Previous move" onClick={() => seek(index - 1)}>
            <ChevronLeft />
          </button>
          <button type="button" onClick={() => {
            if (index === end) setIndex(0);
            setPlaying(!playing);
          }}>
            {playing ? <><Pause size={17} />Pause</> : index === end ? <><RotateCcw size={17} />Replay</> : <><Play size={17} />Play</>}
          </button>
          <button type="button" disabled={index === end} aria-label="Next move" onClick={() => seek(index + 1)}>
            <ChevronRight />
          </button>
        </div>
        <button className="four-review-branch" type="button" disabled={playing || index === 0} onClick={() => setVariation([])}>
          Try a different move
        </button>
      </>}
    </dialog>
  );
}
