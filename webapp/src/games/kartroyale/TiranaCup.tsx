import { ArrowRight, ChevronRight, CloudRain, Flag, Moon, Sun, Trophy } from 'lucide-react';
import { CUP_POINTS, CUP_STAGES, cupGrid, cupStandings, type Round } from './tiranaCup.mjs';
import { CUP_STREETS } from './tiranaCupStreets.mjs';
import { formatTime } from './career';
import type { Result } from './renderer';

const icons = [Sun, CloudRain, Moon];
const progress = (rounds: Round[]) => rounds.length === CUP_STAGES.length ? 0 : rounds.length;

// Fit the original road points into a thumbnail without preparing the 3D course.
function CourseShape({ index }: {index:number}) {
  const {points} = CUP_STREETS[index];
  const x = points.map(p => p[0]), z = points.map(p => p[1]);
  const left = Math.min(...x), top = Math.min(...z);
  const width = Math.max(...x)-left, height = Math.max(...z)-top;
  const ratio = 40 / Math.max(width,height);
  const scaled = points.map(([a,b]) =>
    [24+(a-left-width/2)*ratio,24+(b-top-height/2)*ratio]);
  return <svg width="44" height="44" viewBox="0 0 48 48" aria-hidden="true">
    <polygon points={scaled.join(' ')} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round"/>
    <circle cx={scaled[0][0]} cy={scaled[0][1]} r="3" fill="#b8fa43" stroke="#101e29"/>
  </svg>;
}

export function CupEntry({ rounds, open, disabled }: {
  rounds: Round[]; open: () => void; disabled: boolean
}) {
  const index = progress(rounds);
  return <button type="button" className="rr-cup-entry" onClick={open} disabled={disabled} aria-haspopup="dialog">
    <Trophy size={24} aria-hidden/>
    <span>Tirana Cup<small>{index ? 'Resume · Round '+(index + 1)+' of 3' : '3 sprints · 1 trophy'}</small></span>
    <ChevronRight size={16} aria-hidden/>
  </button>;
}

function Table({ rounds }: { rounds: Round[] }) {
  return <table className="rr-points">
    <caption>Championship standings</caption>
    <thead><tr><th scope="col">#</th><th scope="col">Driver</th>
      {CUP_STAGES.map((s,i) => <th scope="col" key={s.id}>R{i+1}</th>)}
      <th scope="col">PTS</th></tr></thead>
    <tbody>{cupStandings(rounds).map((r,i) =>
      <tr key={r.id} data-me={r.id==='you'}>
        <td>{i+1}</td><th scope="row">{r.name}</th>
        {CUP_STAGES.map((s,j) => <td key={s.id}>{r.points[j] ?? '–'}</td>)}
        <td>{r.total}</td>
      </tr>)}</tbody>
  </table>;
}

export function CupBrief({ rounds, launch, disabled }: {
  rounds: Round[]; launch: () => void; disabled: boolean
}) {
  const index = progress(rounds);
  return <div className="rr-cup-brief">
    <p>Six drivers. One lap per circuit. Most points wins the cup.</p>
    <ol>{CUP_STAGES.map((s,i) => {
      const Icon=icons[i];
      return <li key={s.id} aria-current={index===i?'step':undefined}>
        <CourseShape index={i}/>
        <span>{s.name}<small><Icon size={13} aria-hidden/>{s.theme} · {s.length} m</small></span>
        <b>{i<index?'✓':'0'+(i+1)}</b>
      </li>;
    })}</ol>
    <button className="kr-start rr-cup-go" disabled={disabled} onClick={launch}>
      <Flag size={20}/>{index?'RESUME ROUND '+(index+1):'START CUP'}<ArrowRight size={20}/>
    </button>
    <p>{CUP_STAGES[index].goal}</p>
    {!!rounds.length && <Table rounds={rounds}/>}
    <details className="rr-fold">
    <summary>Scoring &amp; starting order</summary>
    <p>Points by place · {CUP_POINTS.join(' / ')}. When you finish, rivals still racing are ranked by distance. Retirements score zero.</p>
    <p>The standings set the next grid in reverse order. The most recent finish breaks ties. Progress saves locally after each round.</p>
    </details>
  </div>;
}

export function CupFinish({ rounds, result, saved, launch, leave }: {
  rounds: Round[]; result: Result; saved: boolean; launch: () => void; leave: () => void
}) {
  const rows = cupStandings(rounds);
  const stage = CUP_STAGES[rounds.length - 1];
  const index = rows.findIndex(r => r.id === result.playerId);
  const me = rows[index];
  const points = me.points[rounds.length - 1];
  const next = CUP_STAGES[rounds.length];
  const gap = rows[0].total - me.total;
  const ahead = rows[0].total - rows[1].total;
  const place = me.ranks[rounds.length - 1];
  const winner = !next && index===0 && me.total>0;
  const headline = !next ? winner ? 'Cup winner!' : 'Cup complete' :
    points ? 'P'+place+' · +'+points+' pts' : 'No finish';
  const summary = gap ? gap+' pts behind '+rows[0].name : index===0 && ahead ?
    'Leading by '+ahead+' pts' : 'Tied on points';
  return <section className="kr-results rr-cup-finish" aria-label="Tirana Cup results">
    <div className="kr-eyebrow"><Trophy size={18}/> TIRANA CUP · {rounds.length} / 3</div>
    <h2>{headline}</h2>
    <p>{stage.name} · {formatTime(result.elapsed)} · {summary}</p>
    <Table rounds={rounds}/>
    {next && <p className="rr-next-leg"><b>{next.name} · {next.theme}</b>
      <span>Start P{cupGrid(rounds).indexOf(result.playerId)+1} · {next.goal}</span></p>}
    {!next && <p>{rows[0].total>0 ? (winner?'You win':rows[0].name+' wins')+' with '+rows[0].total+' pts.' : 'No classified drivers.'}</p>}
    {!saved && <p role="alert">Device storage unavailable. Continue in this session.</p>}
    <button className="kr-start rr-cup-go" onClick={launch}>{next?'NEXT ROUND':'RACE ANOTHER CUP'}<ArrowRight size={21}/></button>
    <button className="kr-secondary kr-full" onClick={leave}>{next?'RETURN TO GARAGE':'BACK TO GARAGE'}</button>
  </section>;
}
