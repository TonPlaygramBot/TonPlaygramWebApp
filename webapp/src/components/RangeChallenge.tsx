import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Coins, Timer } from 'lucide-react';
import { post } from '../utils/api.js';
import './rangeChallenge.css';

type Round = {
  roundId: string;
  used: number;
  limit: number;
  reward: number;
  now: number;
  resetsAt: number | null;
};

export type RangeEntry = {
  remaining: number;
  reward: number;
  busy: () => boolean;
  record: () => void;
};

const earnUrl = '/earn#shooting-range';
const rangeUrl = '/games/shootingrange?challenge=earn';

async function requestRound(previous?: Round): Promise<Round> {
  const response = previous
    ? await post('/api/range-challenge/attempt', { roundId: previous.roundId, attempt: previous.used + 1 })
    : await post('/api/range-challenge/status', {});
  if (response?.error) throw new Error(response.error);
  if (!response?.roundId || !Number.isInteger(response.used) || response.limit !== 5 ||
      response.used < 0 || response.used > response.limit || !Number.isFinite(response.now) ||
      !Number.isFinite(response.reward) || (response.used && !Number.isFinite(response.resetsAt))) {
    throw new Error('invalid_status');
  }
  if (previous && (response.roundId !== previous.roundId || response.used !== previous.used + 1)) {
    throw new Error('range_changed');
  }
  return response;
}

function message(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  if (code === 'reauthentication_required') return 'Sign in again with Telegram or Google to earn TPG.';
  if (code === 'range_changed') return 'This round has changed. Check your remaining shots in Earn.';
  return 'Could not sync with Earn. Please try again.';
}

// Only the server can reopen a round. Local time is for the countdown.
function useRound(refreshOnReturn: boolean) {
  const [round, setRound] = useState<Round>();
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion(n => n + 1);
  useEffect(() => {
    let stale = false;
    setError('');
    setRound(undefined);
    requestRound().then(value => {
      if (!stale) setRound(value);
    }).catch(err => {
      if (!stale) setError(message(err));
    });
    return () => { stale = true; };
  }, [version]);
  useEffect(() => {
    if (!refreshOnReturn) return;
    const events = ['pageshow', 'focus', 'accountUpdated', 'googleProfileUpdated'];
    events.forEach(event => window.addEventListener(event, refresh));
    const timer = round?.resetsAt && window.setTimeout(refresh, Math.max(0, round.resetsAt - round.now) + 100);
    return () => {
      events.forEach(event => window.removeEventListener(event, refresh));
      if (timer) clearTimeout(timer);
    };
  }, [round, refreshOnReturn]);
  return { round, error, refresh };
}

function Countdown({ round }: { round: Round }) {
  const [seconds, setSeconds] = useState(Math.ceil((round.resetsAt! - round.now) / 1000));
  useEffect(() => {
    const end = performance.now() + round.resetsAt! - round.now;
    const timer = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [round]);
  return <span className="range-countdown"><Timer size={15} /> Next round in {[
    Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60
  ].map(n => String(n).padStart(2, '0')).join(':')}</span>;
}

export function RangeRewardCard() {
  const { round, error, refresh } = useRound(true);
  const complete = round && round.used === round.limit;
  return <section className="hub-section range-reward" id="shooting-range" aria-labelledby="range-name">
    <div className="range-heading">
      <img src="/assets/icons/shooting-range.svg" width="52" height="52" alt="" />
      <div><span>Turi · Every 6 hours</span><h2 id="range-name">Shooting Range</h2></div>
      {round && <strong><Coins size={15} /> {round.reward} TPG</strong>}
    </div>
    {round ? <>
      <p>{complete ? 'Round complete. Your TPG is in your balance.' : 'Take all 5 free shots to collect the reward. No stake required.'}</p>
      <div className="range-slots" aria-label={round.used + ' of 5 shots taken'} role="img">
        {Array.from({length: round.limit}, (_, i) => <i key={i} data-used={i < round.used} />)}
      </div>
      {!complete && <Link className="range-cta" to={rangeUrl}>
        {round.used ? 'Resume · ' + (round.limit - round.used) + ' left' : 'Play 5 free shots'} <ChevronRight size={17} />
      </Link>}
      {round.resetsAt && <Countdown round={round} />}
    </> : error ? <><p role="alert">{error}</p><button className="range-cta" onClick={refresh}>Check again</button></>
      : <p role="status">Checking free shots…</p>}
  </section>;
}

// Keep the first snapshot stable for the lifetime of the Three.js scene.
// A retry refers to the same ordinal, even when the POST response was lost.
function ActiveRound({ initial, Game }: { initial: Round; Game: React.ComponentType<{ entry: RangeEntry }> }) {
  const saved = useRef(initial);
  const sending = useRef(false);
  const blocked = useRef(false);
  const [state, setState] = useState<'playing' | 'saving' | 'saved' | 'error' | 'expired'>('playing');
  const [error, setError] = useState('');
  async function record() {
    if (sending.current || saved.current.used >= initial.limit) return;
    blocked.current = sending.current = true;
    setState('saving');
    try {
      const next = await requestRound(saved.current);
      saved.current = next;
      if (next.used === next.limit) {
        setState('saved');
        window.dispatchEvent(new Event('tpgBalanceUpdated'));
      } else {
        blocked.current = false;
        setState('playing');
      }
    } catch (err) {
      setError(message(err));
      setState(err instanceof Error && err.message === 'range_changed' ? 'expired' : 'error');
    } finally {
      sending.current = false;
    }
  }
  const complete = state === 'saved';
  const confirming = state === 'saving' && saved.current.used + 1 === initial.limit;
  const dialog = complete || confirming || state === 'expired' || state === 'error';
  return <>
    <div {...(dialog ? { inert: '' } : {})}>
      <Game entry={{ remaining: initial.limit - initial.used, reward: initial.reward, busy: () => blocked.current, record }} />
    </div>
    {dialog && <div className="range-overlay">
      <section role="dialog" aria-modal="true" aria-label="Shooting Range reward">
        <Coins size={30} />
        {complete ? <>
          <h2>+{initial.reward} TPG collected</h2>
          <p>All five shots saved. Your balance has been credited.</p>
          <Countdown round={saved.current} />
        </> : confirming ? <p role="status">Confirming your reward…</p> : <>
          <p role="alert">{error}</p>
          {state === 'error' && <button className="range-cta" onClick={record}>Retry save</button>}
        </>}
        {!confirming && <Link className="range-return" to={earnUrl} replace>Back to Earn</Link>}
      </section>
    </div>}
  </>;
}

export function RangeChallenge({ Game }: { Game: React.ComponentType<{ entry: RangeEntry }> }) {
  const { round, error, refresh } = useRound(false);
  if (round && round.used < round.limit) return <ActiveRound initial={round} Game={Game} />;
  return <div className="range-overlay"><section>
    <h2>Shooting Range</h2>
    {round ? <><p>You have already collected this round.</p><Countdown round={round} /></>
      : error ? <><p role="alert">{error}</p><button className="range-cta" onClick={refresh}>Check again</button></>
      : <p role="status">Checking free shots…</p>}
    <Link className="range-return" to={earnUrl} replace>Back to Earn</Link>
  </section></div>;
}
