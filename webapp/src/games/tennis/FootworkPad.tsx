import React from 'react';
import { HALF_LENGTH, HALF_WIDTH, SERVICE, type Input, type MatchState, type Seat } from './engine';
import { incomingBounce, type Point } from './courtRead';
import {
  BACK_LIMIT, LATERAL_LIMIT, canRun, runLocation, runTarget, type Footwork
} from './footwork';

type Props = {
  state: MatchState;
  seat: Seat;
  input: { current: Input };
  frame: { current: MatchState };
  control: Footwork;
  hints: boolean;
  enabled: boolean;
};

export function FootworkPad({ state, seat, input, frame, control, hints, enabled }: Props) {
  const mark = (point: Point) => {
    const { u, v } = runLocation(seat, point);
    return { left: u * 100 + '%', top: v * 100 + '%' };
  };
  const position = state.players[seat];
  const target = control.target(state, seat);
  const bounce = hints ? incomingBounce(state, seat) : null;
  const ready = enabled && canRun(state, seat);
  const read = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return runTarget(seat, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  const update = (e: React.PointerEvent<HTMLButtonElement>, release: boolean) => {
    control.update(frame.current, seat, input.current, e.pointerId, read(e), release);
  };
  const cancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    control.cancel(frame.current, seat, input.current, e.pointerId);
  };
  function step(point: Point | null) {
    if (ready && control.start(frame.current, seat, input.current, -1, point))
      control.update(frame.current, seat, input.current, -1, point, true);
  }
  return (
    <button type="button" className="tr-footwork" disabled={!ready}
      aria-label="Move on your half. Tap or drag to run. Arrow keys move, Enter returns to the baseline."
      onPointerDown={e => {
        if (!ready || e.button !== 0 || !control.start(frame.current, seat, input.current, e.pointerId, read(e))) return;
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); }
        catch { update(e, true); }
      }}
      onPointerMove={e => update(e, false)}
      onPointerUp={e => update(e, true)}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClick={e => {
        if (e.detail === 0) step(runTarget(seat, .5, .8));
      }}
      onKeyDown={e => {
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
        const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
        if (!dx && !dy) return;
        e.preventDefault();
        const { u, v } = runLocation(seat, control.target(frame.current, seat) ?? position);
        step(runTarget(seat, u + dx * .1, v + dy * .08));
      }}>
      <i className="tr-near-lines" style={{
        height: HALF_LENGTH / BACK_LIMIT * 100 + '%', width: HALF_WIDTH / LATERAL_LIMIT * 100 + '%'
      }}>
        <i style={{ height: SERVICE / HALF_LENGTH * 100 + '%' }} />
      </i>
      <span>{ready ? 'MOVE' : 'WAIT'}</span>
      {bounce && Math.abs(bounce.x) <= LATERAL_LIMIT && Math.abs(bounce.z) <= BACK_LIMIT &&
        <i className="tr-run-bounce" style={mark(bounce)} />}
      {target && <i className="tr-run-target" style={mark(target)} />}
      <i className="tr-run-player" style={mark(position)} />
    </button>
  );
}
