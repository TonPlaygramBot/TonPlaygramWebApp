import React, { useMemo } from 'react';
import { CAMERA_VIEWS, type CameraView } from './camera';
import type { Seat } from './engine';
import { overhead, type RallyPlayback } from './replay';

/** The itinerary uses the same samples as the animated ball, with the
 * local baseline on the right. Only the part already watched is highlighted. */
function RallyMap({ replay, own }: { replay: RallyPlayback; own: Seat }) {
  const points = useMemo(
    () =>
      replay.clip.frames.map(({ ball }) => {
        const p = overhead(ball.x, ball.z, own);
        return p.x.toFixed(2) + ',' + p.y.toFixed(2);
      }),
    [replay.clip, own]
  );
  const ball = overhead(replay.state.ball.x, replay.state.ball.z, own);
  return (
    <svg
      className="tr-mini-court"
      viewBox="0 0 64 32"
      role="img"
      aria-label="Rally track, your side on the right"
    >
      <rect width="64" height="32" rx="3" fill="#13525d" />
      <g fill="none" stroke="#8ebcc3" strokeWidth=".42">
        <path d="M8.23 5.03H55.77V26.97H8.23Z M8.23 7.77H55.77M8.23 24.23H55.77M19.2 7.77V24.23M44.8 7.77V24.23M19.2 16H44.8M32 3V29" />
      </g>
      <polyline
        points={points.slice(0, replay.index + 1).join(' ')}
        fill="none"
        stroke="#dfff4f"
        strokeWidth=".53"
      />
      {replay.state.players.map((p, i) => {
        const pos = overhead(p.x, p.z, own);
        return (
          <circle
            key={i}
            cx={pos.x}
            cy={pos.y}
            r="1.48"
            stroke="#12343a"
            strokeWidth=".4"
            fill={i === own ? '#dfff4f' : '#ff906a'}
          />
        );
      })}
      <circle
        cx={ball.x}
        cy={ball.y}
        r="1.2"
        fill="white"
        stroke="#102f39"
        strokeWidth=".4"
      />
    </svg>
  );
}

export function RallyReplay({
  replay,
  own,
  view,
  setView,
  close,
  refresh,
  result
}: {
  replay: RallyPlayback;
  own: Seat;
  view: CameraView;
  setView(view: CameraView): void;
  close(): void;
  refresh(): void;
  result: boolean;
}) {
  const { clip, sample } = replay;
  const contact = sample.ball.last === own ? 'You' : 'Opponent';
  const winner = clip.winner === own ? 'You won' : 'Opponent won';
  return (
    <div
      className="tr-modal tr-replay"
      role="dialog"
      aria-modal="true"
      aria-label="Rally replay"
    >
      <div className="tr-replay-head">
        <div className="tr-replay-title">
          <span>RALLY REPLAY</span>
          <button onClick={close}>
            {result ? 'Back to results' : 'Back to pause'}
          </button>
        </div>
        <div className="tr-replay-details">
          <div>
            <strong>
              Point {clip.point} · {clip.shots}{' '}
              {clip.shots === 1 ? 'shot' : 'shots'}
            </strong>
            <small>
              {winner} · {clip.reason}
            </small>
          </div>
          <RallyMap replay={replay} own={own} />
        </div>
      </div>
      <div className="tr-replay-label">
        {contact} · {sample.stroke}
        {sample.speed ? ' · ' + sample.speed + ' km/h' : ''}
      </div>
      <div className="tr-replay-panel">
        <div className="tr-timeline">
          <span>{replay.elapsed.toFixed(1)}s</span>
          <input
            aria-label="Rally position"
            type="range"
            min="0"
            max={clip.duration}
            step="any"
            value={replay.elapsed}
            onPointerDown={() => {
              replay.playing = false;
              refresh();
            }}
            onChange={(e) => {
              replay.playing = false;
              replay.seek(Number(e.currentTarget.value));
              setView(view);
              refresh();
            }}
          />
          <span>{clip.duration.toFixed(1)}s</span>
        </div>
        <div className="tr-replay-buttons">
          <button
            onClick={() => {
              if (replay.done) setView(view);
              replay.toggle();
              refresh();
            }}
          >
            {replay.done ? 'Replay' : replay.playing ? 'Pause' : 'Play'}
          </button>
          <select
            aria-label="Replay speed"
            value={replay.rate}
            onChange={(e) => {
              replay.rate = Number(e.currentTarget.value);
              refresh();
            }}
          >
            {[0.25, 0.5, 1].map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
          <select
            aria-label="Replay camera"
            value={view}
            onChange={(e) => setView(e.currentTarget.value as CameraView)}
          >
            {Object.entries(CAMERA_VIEWS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
