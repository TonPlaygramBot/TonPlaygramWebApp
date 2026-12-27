import React from 'react';
import { useNavigate } from 'react-router-dom';
import { readVisit, visitAdvice } from './cuePractice.js';

export function CareerPractice({ game }) {
  const navigate = useNavigate();
  const last = readVisit(game, 'career');
  const practice = readVisit(game, 'training');
  return (
    <section aria-label="Practice room" className="my-3 rounded-2xl border border-emerald-300/20 bg-emerald-950/60 p-4 text-sm text-white">
      <h2 className="font-semibold">Practice room</h2>
      {last && <p className="my-1">Last career frame · {last.scoringShots}/{last.shots} scoring shots · Best run {last.best}</p>}
      {practice && <p className="my-1">Last practice · {practice.pots} potted · Best run {practice.best}</p>}
      <p className="my-2 text-emerald-100">{visitAdvice(last || practice || {shots: 0})}</p>
      <button type="button" className="min-h-[44px] rounded-xl bg-emerald-200 px-4 font-semibold text-emerald-950"
        onClick={() => navigate('/games/' + game + '?mode=ai&type=training&from=career')}>
        Free warm-up
      </button>
      <p className="mt-2 text-xs text-white/75">Your competition stays saved. No stake or career attempts required.</p>
    </section>
  );
}

export function PracticeReadout({ stats, game, title, onReview }) {
  const navigate = useNavigate();
  const fromCareer = new URLSearchParams(window.location.search).get('from') === 'career';
  return (
    <div className="pointer-events-none flex max-w-[55vw] flex-col items-end gap-1 text-right text-xs text-white">
      <div role="status" className="rounded-xl border border-emerald-300/30 bg-slate-950/85 px-3 py-2">
        {title && <p className="font-semibold text-emerald-200">{title}</p>}
        <p>{stats.pots} potted · Run {stats.run} · Best {stats.best}</p>
        {onReview && (
          <button type="button" aria-label="Review last shot" onClick={onReview}
            className="pointer-events-auto -mb-1 min-h-[44px] rounded-lg px-2 font-semibold text-emerald-200 hover:bg-emerald-300/10">
            <span aria-hidden="true">▶</span> Review last shot
          </button>
        )}
      </div>
      {fromCareer && <button type="button" className="pointer-events-auto min-h-[44px] rounded-xl bg-emerald-950/90 px-3"
        onClick={() => navigate('/games/' + game + '/career', {replace: true})}>‹ Career</button>}
    </div>
  );
}
