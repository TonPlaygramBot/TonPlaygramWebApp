import React, { useEffect, useRef, useState } from 'react';
import { HALF_WIDTH, SERVICE } from './engine';
import { BULL, OUTER, SERVES, type ServeChallenge } from './serveChallenge';
import type { Point } from './courtRead';

const W = HALF_WIDTH * 2;
const pointColor = (score: number) =>
  score === 100
    ? '#deff50'
    : score === 50
      ? '#ffe195'
      : score === 10
        ? '#75e3ed'
        : '#ff927a';

function Map({
  run,
  aim
}: {
  run: ServeChallenge;
  aim(x: number, z: number): void;
}) {
  const drag = useRef<number | null>(null);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W - HALF_WIDTH;
    const z = ((e.clientY - r.top) / r.height) * SERVICE - SERVICE;
    aim(x, Math.min(-0.75, z));
  };
  return (
    <svg
      className="tr-serve-map"
      role="img"
      aria-label={
        run.done
          ? 'First bounces across both service boxes'
          : 'Aim in the highlighted service box'
      }
      viewBox={[-HALF_WIDTH, -SERVICE, W, SERVICE].join(' ')}
      preserveAspectRatio="none"
      onPointerDown={(e) => {
        if (!run.ready || !e.isPrimary || e.button !== 0) return;
        drag.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={(e) => {
        move(e);
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      {!run.done && (
        <rect
          fill="#205863"
          x={run.target.x < 0 ? -HALF_WIDTH : 0}
          y={-SERVICE}
          width={HALF_WIDTH}
          height={SERVICE}
        />
      )}
      <path stroke="#b4d4cf" strokeWidth=".055" d="M0 -6.4V0" />
      {!run.done && (
        <>
          <circle
            cx={run.target.x}
            cy={run.target.z}
            r={OUTER}
            stroke="#ffdf93"
            strokeWidth=".085"
            fill="#ffba3444"
          />
          <circle cx={run.target.x} cy={run.target.z} r={BULL} fill="#ffcd62" />
        </>
      )}
      {run.results.map(
        ({ mark, points }, i) =>
          mark && (
            <circle
              key={i}
              cx={mark.x}
              cy={Math.max(-6.2, mark.z)}
              r=".205"
              stroke="#0b2a35"
              strokeWidth=".05"
              fill={pointColor(points)}
            />
          )
      )}
      {!run.done && run.ready && (
        <g transform={'translate(' + run.aim.x + ' ' + run.aim.z + ')'}>
          <circle r=".29" fill="none" stroke="white" strokeWidth=".075" />
          <path d="M-.47 0H.47M0 -.47V.47" stroke="#fff" strokeWidth=".075" />
        </g>
      )}
    </svg>
  );
}

export function ServeSchool({
  run,
  best,
  place,
  update,
  close,
  retry
}: {
  run: ServeChallenge;
  best: number;
  place(x: number, y: number): Point | null;
  update(): void;
  close(): void;
  retry(): void;
}) {
  const pointer = useRef<number | null>(null);
  const meter = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);
  const aim = (x: number, z: number) => {
    if (run.aimAt(x, z)) update();
  };
  const cancel = () => {
    run.cancel();
    pointer.current = null;
    setActive(false);
  };
  const press = (id: number) => {
    if (run.begin(performance.now())) {
      pointer.current = id;
      setActive(true);
    }
  };
  const release = (id: number) => {
    if (pointer.current !== id) return;
    run.release(performance.now());
    cancel();
    update();
  };
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const tick = () => {
      if (!run.holding) {
        cancel();
        return;
      }
      if (meter.current)
        meter.current.style.left = 100 * run.meter(performance.now()) + '%';
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [active, run]);
  const hit = run.feedback;
  const number = Math.min(
    SERVES,
    run.results.length + (hit && hit.kind !== 'Let' ? 0 : 1)
  );
  const onTarget = run.results.filter((r) => r.points >= 50).length;
  const onCourt = run.results.filter((r) => r.points > 0).length;
  return (
    <div
      className="tr-modal tr-school"
      role="dialog"
      aria-modal="true"
      aria-label="Serve challenge"
    >
      {run.done || run.paused ? (
        <div className="tr-modal-card tr-serve-summary">
          <span className="tr-eyebrow">
            SERVE CHALLENGE · {run.surface.toUpperCase()}
          </span>
          <h2>{run.done ? run.score + ' / 800' : 'Practice paused'}</h2>
          {!run.done && (
            <p>
              Aim for the gold circle. Release in the middle of the green band
              for the intended depth. Each pair of serves speeds up the meter.
              <br />
              Centre 100 · Ring 50 · In 10
            </p>
          )}
          {run.done && (
            <>
              <Map run={run} aim={aim} />
              <div className="tr-result-stats">
                <div>
                  <b>
                    {onCourt}/{SERVES}
                  </b>
                  <span>Serves in</span>
                </div>
                <div>
                  <b>{onTarget}</b>
                  <span>On target</span>
                </div>
                <div>
                  <b>{run.bestStreak}</b>
                  <span>Best streak</span>
                </div>
              </div>
              <p>
                {run.results.filter((r) => r.points === 100).length} bullseyes ·
                Session best {Math.max(run.score, best)}
              </p>
            </>
          )}
          <button
            className="tr-primary"
            onClick={() => {
              if (run.done) retry();
              else {
                run.paused = false;
                update();
              }
            }}
          >
            {run.done ? 'PLAY AGAIN' : 'RESUME PRACTICE'}
          </button>
          <button className="tr-secondary" onClick={close}>
            BACK
          </button>
        </div>
      ) : (
        <>
          <div className="tr-serve-top">
            <div className="tr-serve-bar">
              <button onClick={close}>Back</button>
              <b>SERVE CHALLENGE</b>
              <button
                onClick={() => {
                  cancel();
                  run.suspend();
                  update();
                }}
              >
                Pause
              </button>
            </div>
            <div className="tr-serve-row">
              <div>
                <span>
                  Serve {number}/{SERVES}
                </span>
                <strong>
                  {run.target.name} · {run.target.x < 0 ? 'left' : 'right'}
                </strong>
              </div>
              <div>
                <span>{run.streak} in a row</span>
                <strong>{run.score} pts</strong>
              </div>
            </div>
            <div className="tr-serve-progress" aria-label="Serve history">
              {Array.from({ length: SERVES }, (_, i) => (
                <span
                  key={i}
                  style={{
                    background: run.results[i]
                      ? pointColor(run.results[i].points)
                      : undefined
                  }}
                />
              ))}
            </div>
          </div>
          <div
            className="tr-serve-aim"
            role="group"
            aria-label="Tap the court to aim"
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              const p = place(e.clientX, e.clientY);
              if (p) aim(p.x, p.z);
            }}
          >
            <div role="status" className="tr-serve-feedback">
              {hit ? (
                <>
                  <b style={{ color: pointColor(hit.points) }}>
                    {hit.kind}
                    {hit.points ? ' +' + hit.points : ''}
                  </b>{' '}
                  · {hit.tip}
                </>
              ) : run.ready ? (
                'Tap the court or the map to aim'
              ) : run.speed ? (
                run.speed + ' km/h'
              ) : (
                'Ball toss'
              )}
            </div>
          </div>
          <div className="tr-serve-footer">
            <Map run={run} aim={aim} />
            <div>
              <p>{active ? 'Release in green' : 'Hold and release in green'}</p>
              <div className="tr-serve-meter">
                <div />
                <span ref={meter} style={{ left: active ? undefined : '0%' }} />
              </div>
              <button
                className="tr-serve-hold"
                disabled={!run.ready}
                onPointerDown={(e) => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  press(e.pointerId);
                }}
                onPointerUp={(e) => release(e.pointerId)}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
                onContextMenu={(e) => e.preventDefault()}
                onBlur={cancel}
                aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Space Enter"
                onKeyDown={(e) => {
                  if (
                    [
                      'ArrowLeft',
                      'ArrowRight',
                      'ArrowUp',
                      'ArrowDown'
                    ].includes(e.key)
                  ) {
                    e.preventDefault();
                    const dx =
                      e.key === 'ArrowLeft'
                        ? -0.15
                        : e.key === 'ArrowRight'
                          ? 0.15
                          : 0;
                    const dz =
                      e.key === 'ArrowUp'
                        ? -0.15
                        : e.key === 'ArrowDown'
                          ? 0.15
                          : 0;
                    aim(run.aim.x + dx, run.aim.z + dz);
                  }
                  if (['Enter', ' '].includes(e.key) && !e.repeat) {
                    e.preventDefault();
                    press(-1);
                  }
                }}
                onKeyUp={(e) => {
                  if (['Enter', ' '].includes(e.key)) {
                    e.preventDefault();
                    release(-1);
                  }
                }}
              >
                {active ? 'Release' : run.ready ? 'Hold to serve' : 'In play'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
