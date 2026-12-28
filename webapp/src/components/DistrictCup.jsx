import { useEffect, useState } from 'react';
import { Check, Medal, RefreshCw, Trophy } from 'lucide-react';
import { get, post } from '../utils/api.js';
import { getGameThumbnail } from '../config/gameAssets.js';

const endpoint = '/api/district-cup';
const events = [
  { slug: 'domino-royal', name: 'Domino', venue: 'Pazari i Ri' },
  { slug: 'murlanroyale', name: 'Murlan', venue: 'Pazari i Ri' },
  { slug: 'poolroyale', name: 'Nine-ball', venue: 'Bllok' }
];
const panel = 'rounded-2xl border border-border bg-surface/90 p-4';
const button = 'min-h-11 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary disabled:opacity-60';
const date = day => new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', timeZone: 'Europe/Tirane'
});

function JoinTeam({ districts, submit, busy }) {
  const [code, setCode] = useState('');
  return (
    <section className={panel}>
      <h3 className="font-semibold">Represent your district</h3>
      <p className="mb-3 mt-1 text-subtext">Create a team or join by invitation. Your team stays the same for this pilot.</p>
      <div className="grid grid-cols-2 gap-2">
        {districts.map(({ name }) => (
          <button key={name} type="button" className={button} disabled={busy}
            onClick={() => submit('join', { district: name })}>Create · {name}</button>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={event => {
        event.preventDefault();
        submit('join', { code: code.trim() });
      }}>
        <input className="min-w-0 flex-1 rounded-xl border border-border bg-transparent px-3"
          value={code} aria-label="Team invite code" placeholder="Team invite code" autoComplete="off"
          onChange={event => setCode(event.target.value)} />
        <button type="submit" className={button} disabled={busy || !code.trim()}>Join</button>
      </form>
    </section>
  );
}

function Challenge({ event, round, answer, disabled }) {
  const done = round?.choice != null;
  return (
    <article className={panel}>
      <header className="flex items-center gap-3">
        <img className="h-12 w-16 rounded-lg object-cover" width="64" height="48"
          src={getGameThumbnail(event.slug)} alt="" />
        <div className="flex-1">
          <p className="text-xs text-subtext">{event.venue}</p>
          <h3 className="text-base font-semibold">{event.name}</h3>
        </div>
        {done && <span className="text-sm font-semibold" role="status">
          {round.choice === round.correct ? '+1 point' : '0 points'}
        </span>}
      </header>
      {round && (
        <fieldset className="mt-3 grid gap-2">
          <legend className="mb-2">{round.prompt}</legend>
          {round.options.map((text, index) => {
            const correct = done && index === round.correct;
            return (
              <button key={index} type="button" disabled={done || disabled} onClick={() => answer(index)}
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left ${
                  correct ? 'border-emerald-400 bg-emerald-500/15' : 'border-border'
                }`}>
                {correct && <Check size={16} aria-label="Correct answer" />}
                {text}
                {index === round.choice && <span className="ml-auto text-xs">Your pick</span>}
              </button>
            );
          })}
        </fieldset>
      )}
    </article>
  );
}

export default function DistrictCup() {
  const [data, setData] = useState();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [reload, setReload] = useState(0);
  const { calendar, team, board } = data || {};

  function receive(result) {
    if (result?.calendar) {
      setData(result);
      setError('');
    } else {
      const auth = result?.error === 'reauthentication_required';
      if (auth) setData(undefined);
      setError(auth ? 'Sign in with Telegram or Google to join the Cup.' :
        result?.error || 'Cup unavailable. Refresh to try again.');
    }
    setBusy(false);
  }
  useEffect(() => {
    let active = true;
    get(endpoint + '/status').then(result => { if (active) receive(result); })
      .catch(() => { if (active) receive(null); });
    return () => { active = false; };
  }, [reload]);

  async function submit(path, body = {}) {
    if (busy) return;
    setBusy(true);
    try { receive(await post(endpoint + '/' + path, body)); }
    catch { receive(null); }
  }

  return (
    <section aria-labelledby="district-cup-title" aria-busy={busy} className="space-y-3 text-sm font-normal leading-5 text-text"
      style={{ fontFamily: 'system-ui, sans-serif', WebkitTextStroke: 0, textShadow: 'none' }}>
      <div className="rounded-2xl border border-amber-300/30 bg-amber-300/5 p-4">
        <div className="flex items-center gap-3">
          <Trophy size={26} className="shrink-0 text-amber-400" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-subtext">Free weekend pilot</p>
            <h2 className="text-xl font-bold" id="district-cup-title">Kupa e Lagjeve</h2>
          </div>
          <button type="button" aria-label="Refresh Cup" disabled={busy} className="p-3"
            onClick={() => { setBusy(true); setReload(n => n + 1); }}><RefreshCw size={18} /></button>
        </div>
        <p className="mt-3">Three rules challenges every Saturday and Sunday, Tirana time. One answer per player in each event. Each correct answer scores one district point and the first earns your team a seasonal badge.</p>
        <p className="mt-2 text-subtext">Only answers checked here count. Full matches and practice results are separate.</p>
        {calendar && (
          <>
            <p className="mt-4 font-semibold">{calendar.open ? 'Open now' : 'Final scores'} · {date(calendar.week)}
              {!calendar.open && ` · Next Cup ${date(calendar.next)}`}</p>
            <div className="my-2 grid grid-cols-2 gap-3">
              {data.districts.map(({ name, points }) => (
                <div key={name} className="rounded-xl bg-surface/80 px-3 py-2">
                  <div className="text-subtext">{name}</div>
                  <strong className="text-2xl tabular-nums">{points}</strong> pts
                </div>
              ))}
            </div>
            {data.previousTeams > 0 && <p className="text-xs text-subtext">
              {data.returningTeams} of {data.previousTeams} teams from last weekend returned.
            </p>}
          </>
        )}
      </div>
      {error && <p className={panel} role="alert">{error}</p>}
      {!data && busy && <p role="status">Loading standings…</p>}
      {data && !team && <JoinTeam districts={data.districts} submit={submit} busy={busy} />}
      {team && (
        <section className={panel}>
          <h3 className="font-semibold">Your team · {team.district} · {data.teamPoints} pts</h3>
          {team.badge && <p className="mt-2 flex items-center gap-2 text-primary"><Medal size={19} /> {calendar.season} District Cup badge</p>}
          <details className="mt-2">
            <summary className="cursor-pointer text-subtext">Private invite code</summary>
            <code className="block select-all pt-2 tracking-wide">{team.code}</code>
          </details>
          {calendar.open && !board &&
            <button type="button" className={button + ' mt-3 w-full'} disabled={busy}
              onClick={() => submit('begin')}>Start free challenges</button>}
        </section>
      )}
      {events.map(event => (
        <Challenge key={event.slug} event={event} round={board?.games.find(game => game.game === event.slug)}
          disabled={busy || !calendar?.open}
          answer={choice => submit('answer', { ticket: board.ticket, game: event.slug, choice })} />
      ))}
    </section>
  );
}
