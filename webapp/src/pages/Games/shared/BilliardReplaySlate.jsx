import React from 'react';
import './billiardReplay.css';

export default function BilliardReplaySlate({ slate }) {
  if (!slate) return null;
  return (
    <div className="billiard-replay-slate" key={slate.startedAt} data-accent={slate.accent} aria-hidden="true">
      <span>{slate.label || 'Replay'}</span>
    </div>
  );
}
