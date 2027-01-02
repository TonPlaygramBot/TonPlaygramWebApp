import React from 'react';
import { HALF_LENGTH, HALF_WIDTH } from './engine';
import { FEEDS, RADIUS, type Pace, type ReturnLab } from './returnLab';

const x = (value: number) => 100 * (value + HALF_WIDTH);
const y = (value: number) => 100 * (HALF_LENGTH + value);

function PlacementMap({ lab }: { lab: ReturnLab }) {
  const summary = lab.stage === 'complete';
  const ring = lab.feed.ring;
  return (
    <svg
      viewBox="0 0 152.5 137"
      aria-label={summary ? 'Return placements' : 'Far half of the table'}
      role="img"
    >
      {/* Keep the full touch map and ring, but let the court show beneath it.
          The completed review is opaque, since gameplay is no longer active. */}
      <rect width="152.5" height="137" rx="4" fill="#176881" fillOpacity={summary ? 1 : 0.76} />
      <path
        d="M2 135V2h148.5v133M76.25 2v133"
        fill="none"
        stroke={summary ? "#a5d4df" : "#e8f5f7"}
        strokeWidth="1.4"
      />
      <path d="M1 134h150" stroke="white" strokeWidth="4" />
      {!summary && (
        <circle
          cx={x(ring.x)}
          cy={y(ring.z)}
          r={100 * RADIUS}
          fill="#d5ff892c"
          stroke="#d5ff89"
          strokeWidth="3"
        />
      )}
      {lab.attempts.map((attempt, i) => {
        if (
          !attempt.bounce ||
          (!summary &&
            (lab.stage !== 'result' || i !== lab.attempts.length - 1))
        )
          return null;
        return (
          <circle
            key={i}
            cx={x(attempt.bounce.x)}
            cy={y(attempt.bounce.z)}
            r="5"
            fill={attempt.score === 3 ? '#d5ff89' : 'white'}
            stroke="#052133"
            strokeWidth="1.5"
          />
        );
      })}
    </svg>
  );
}

type Props = {
  lab: ReturnLab;
  start: (pace: Pace, retry?: boolean) => void;
  leave: () => void;
  aim: (point: { x: number; z: number }) => void;
};
export function ReturnPanel({ lab, start, leave, aim }: Props) {
  const last = lab.attempts.at(-1);
  const complete = lab.stage === 'complete';
  const hits = lab.attempts.filter((a) => a.score === 3).length;
  const landed = lab.attempts.filter((a) => a.bounce).length;
  const ball = lab.attempts.length + Number(lab.stage !== 'result');
  const label =
    lab.stage === 'preview'
      ? 'Get ready'
      : lab.stage === 'result'
        ? last?.feedback
        : lab.stage === 'outgoing'
          ? 'Return in flight'
          : 'Tap the ring now';

  if (lab.menu)
    return (
      <section className="tt-lab-sheet">
        <div className="tt-lab-header">
          <span>RETURN LAB</span>
          <button type="button" onClick={leave}>
            Lobby
          </button>
        </div>
        <div className="tt-lab-card">
          {!complete ? (
            <>
              <div className="tt-lab-tag">8 BALLS · SOLO</div>
              <h2>Read the spin</h2>
              <p>
                Watch the feed. Tap the ring on the table or diagram, or swipe
                to return. The paddle waits for the bounce.
              </p>
              <div className="tt-lab-legend">
                <b>+3</b> On target <b>+1</b> In play
              </div>
            </>
          ) : (
            <>
              <div className="tt-lab-tag" role="status">
                {lab.pace === 'guided' ? 'GUIDED' : 'MATCH PACE'} ·{' '}
                {lab.order.length === FEEDS.length
                  ? 'ROUND COMPLETE'
                  : 'RETRY COMPLETE'}
              </div>
              <h2>
                {lab.total} / {lab.order.length * 3} pts
              </h2>
              <div className="tt-lab-review">
                <PlacementMap lab={lab} />
                <div>
                  <strong>{hits} on target</strong>
                  <span>{landed - hits} in play</span>
                  <span>{lab.attempts.length - landed} missed</span>
                </div>
              </div>
              {lab.misses.length > 0 && (
                <button
                  type="button"
                  className="tt-lab-retry"
                  onClick={() => start(lab.pace, true)}
                >
                  Retry off-target balls ({lab.misses.length})
                </button>
              )}
            </>
          )}
          <div className="tt-lab-options">
            <button type="button" onClick={() => start('guided')}>
              Guided <small>8 balls · 0.4×</small>
            </button>
            <button type="button" onClick={() => start('match')}>
              Match pace <small>8 balls · 1×</small>
            </button>
          </div>
        </div>
      </section>
    );
  return (
    <>
      <section className="tt-lab-status">
        <div className="tt-lab-tag">
          RETURN LAB · {lab.pace === 'guided' ? '0.4×' : '1×'} · BALL {ball}/
          {lab.order.length}
        </div>
        <div className="tt-lab-count">
          <strong>{lab.feed.shot}</strong>
          <b>{lab.total} pts</b>
        </div>
        <div className="tt-lab-progress">
          {lab.order.map((idx, i) => (
            <span
              key={idx}
              data-score={lab.attempts[i]?.score}
              data-current={i === ball - 1}
            />
          ))}
        </div>
      </section>
      <div className="tt-lab-tip" data-stage={lab.stage} role="status">
        {label}
      </div>
      <button
        type="button"
        className="tt-lab-map"
        aria-label="Aim on the far half"
        disabled={lab.stage !== 'incoming'}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          if (e.detail === 0) {
            aim({ x: 0, z: -HALF_LENGTH / 2 });
            return;
          }
          const u = (e.clientX - box.left) / box.width;
          const v = (e.clientY - box.top) / box.height;
          if (u < 0 || u > 1 || v < 0 || v > 1) return;
          aim({
            x: (u * 2 - 1) * HALF_WIDTH,
            z: -Math.max(0.03, 1 - v) * HALF_LENGTH
          });
        }}
      >
        <PlacementMap lab={lab} />
      </button>
    </>
  );
}
