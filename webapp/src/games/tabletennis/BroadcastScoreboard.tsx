import React, { useState } from 'react';
import type { MatchState, Seat } from './engine';
import { matchTotals, pointContext } from './matchReadout';

export type PlayerIdentity = { name: string; avatar?: string };
function Avatar({ player }: { player: PlayerIdentity }) {
  const [failed, setFailed] = useState('');
  return (
    <span className="tt-avatar" aria-hidden="true">
      {player.avatar && failed !== player.avatar ? (
        <img
          src={player.avatar}
          alt=""
          onError={() => setFailed(player.avatar!)}
        />
      ) : (
        player.name.replace(/^@/, '').slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

export function BroadcastScoreboard({
  state,
  players,
  seat,
  label
}: {
  state: MatchState;
  players: [PlayerIdentity, PlayerIdentity];
  seat: Seat;
  label: string;
}) {
  const { score, config } = state;
  const { game, call, serve } = pointContext(state,seat);
  return (
    <section className="tt-broadcast" aria-label="Match score">
      <div className="tt-broadcast-heading">
        <span data-key-point={!!call} aria-live="polite">
          <i /> {call || `${label} · SINGLES`}
        </span>
        <span>BEST OF {config.gamesToWin * 2 - 1}</span>
      </div>
      <div className="tt-score-columns" aria-hidden="true">
        <span>GAME {game}{serve && ` · ${serve}`}</span>
        <span>GAMES</span>
        <span>PTS</span>
      </div>
      {[seat, (1 - seat) as Seat].map((n) => (
        <div
          className="tt-score-row"
          key={n}
          data-seat={n}
          data-leading={score.points[n] > score.points[1 - n]}
        >
          <div className="tt-score-player">
            <Avatar player={players[n]} />
            <span title={players[n].name}>{players[n].name}</span>
            <i
              className="tt-server"
              data-serving={!!serve && score.server === n}
              aria-label={serve && score.server === n ? `Serving · ${serve}` : undefined}
            />
          </div>
          <span
            className="tt-game-count"
            aria-label={`${score.games[n]} games`}
          >
            {score.games[n]}
          </span>
          <strong aria-label={`${score.points[n]} points`}>
            {score.points[n]}
          </strong>
        </div>
      ))}
    </section>
  );
}

export function MatchReport({ state, seat }: { state: MatchState; seat: Seat }) {
  const { games, totals, partial } = matchTotals(state);
  if (!games.length) return null;
  return <>
    <table className="tt-match-report" aria-label="Points by game">
      <thead><tr>
        <th scope="col">Player</th>
        {games.map((_,i) => <th key={i} scope="col">G{i+1}{partial && i === games.length-1 && '*'}</th>)}
        <th scope="col">Pts</th>
      </tr></thead>
      <tbody>
        {[seat, 1-seat].map(n => <tr key={n}>
          <th scope="row">{n === seat ? 'You' : 'Rival'}</th>
          {games.map((game,i) => <td key={i}
            data-won={i < state.score.history.length && game[n] > game[1-n]}>{game[n]}</td>)}
          <td>{totals[n]}</td>
        </tr>)}
      </tbody>
    </table>
    {partial && <small>* Unfinished game</small>}
    <p>Best rally <b>{state.bestRally}</b></p>
  </>;
}
