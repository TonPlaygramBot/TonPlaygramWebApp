import React, { useState } from 'react';
import {
  careerDrill,
  careerTaskIndex,
  DRILL_COUNT,
  DRILLS_PER_STOP
} from '../../../shared/racketDrills.js';

type CareerProgress = {
  completed: boolean;
  tour: number;
  round: number;
  credits: number;
};

export function ArcadeCareer({
  career,
  stops,
  theme,
  disabled,
  onPlay
}: {
  career: CareerProgress;
  stops: { place: string }[];
  theme: 'tt' | 'tr';
  disabled: boolean;
  onPlay: (index: number) => void;
}) {
  const [selection, setSelection] = useState<number | null>(null);
  const current = careerTaskIndex(career);
  const selected = Math.min(selection ?? current, current);
  const drill = careerDrill(career, selected);
  const replay = career.completed || selected < current;
  const completed = career.completed ? DRILL_COUNT : current;
  const goalUnit = {
    target: 'target hits',
    defend: 'legal returns',
    score: 'points won'
  }[drill.kind];
  return (
    <section className="racket-career">
      <span className={theme + '-eyebrow'}>Arcade career</span>
      <h2>{career.completed ? 'Circuit complete' : stops[drill.tour].place}</h2>
      <p>
        {completed} of {DRILL_COUNT} drills cleared · {career.credits} skill
        points
      </p>
      <label>
        Choose a drill
        <select
          value={selected}
          onChange={(event) => setSelection(Number(event.target.value))}
        >
          {stops.map((stop, tour) => (
            <optgroup key={stop.place} label={stop.place}>
              {Array.from({ length: DRILLS_PER_STOP }, (_, round) => {
                const index = tour * DRILLS_PER_STOP + round;
                const cleared = career.completed || index < current;
                return (
                  <option key={index} value={index} disabled={index > current}>
                    {careerDrill(career, index).name}
                    {cleared
                      ? ' · Cleared'
                      : index > current
                        ? ' · Locked'
                        : ''}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
      </label>
      <h3>
        {drill.goal} {goalUnit} in {drill.attempts} attempts
      </h3>
      <p>{drill.detail}</p>
      <button
        type="button"
        className={theme + '-primary'}
        disabled={disabled}
        onClick={() => onPlay(selected)}
      >
        {replay ? 'Replay drill' : 'Start drill'}{' '}
        <span aria-hidden="true">↗</span>
      </button>
    </section>
  );
}
