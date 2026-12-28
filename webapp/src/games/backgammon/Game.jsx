import React, { useEffect, useMemo, useRef, useState } from 'react';
import useQuickPractice from '../../hooks/useQuickPractice.js';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, ChevronLeft, Copy, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6, Dices, Menu, Trophy, Volume2, VolumeX } from 'lucide-react';
import { getTelegramFirstName } from '../../utils/telegram.js';
import { getGameVolume, isGameMuted, toggleGameMuted } from '../../utils/sound.js';
import { socket } from '../../utils/socket.js';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import GameLiveAvatarOverlay from '../../components/GameLiveAvatarOverlay.jsx';
import { preferences, remember, levels } from './settings.mjs';
import { createGame, roll, move, legalMoves, chooseMove, pipCount } from './rules.mjs';
import { connectBackgammon } from './online.mjs';
import { FINISHES, labelPoint, matchTarget } from './layout.mjs';
import Table, { MOVE_TIME, ROLL_TIME } from './Table.jsx';
import './backgammon.css';

const effects = {
  roll: 'u_qpfzpydtro-dice-142528.mp3',
  move: 'domino-pieces-1-32112 (mp3cut.net).mp3',
  win: 'successful.mp3'
};
const none = [];
const faces = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
function DieFace({value}) {
  const Icon=faces[value-1];
  return <Icon size={30} strokeWidth={1.7} aria-hidden="true"/>;
}
function toss(game) {
  const die = () => 1 + Math.floor(Math.random() * 6);
  const a = die();
  let b = die();
  while (game.phase === 'opening' && b === a) b = die();
  return roll(game, a, b);
}
function Seat({ id, self, name, game, palette }) {
  return (
    <div
      className={'bgm-seat' + (game.turn === id ? ' active' : '')}
      data-self-player={self}
      data-player-index={id}
    >
      <span className="seat-badge-core">{name.slice(0, 1)}</span>
      <div>
        <strong>
          <i style={{ background: palette.piece[id] }} />
          {name}
        </strong>
        <small>
          {pipCount(game, id)} pips · {game.off[id]}/15 off
          {game.bar[id] ? ' · ' + game.bar[id] + ' bar' : ''}
        </small>
      </div>
    </div>
  );
}
function Waiting({ packet, error, mode, leave }) {
  const [copied, setCopied] = useState(false);
  const host = mode === 'host' && packet?.status === 'waiting';
  return (
    <div className="bgm bgm-wait">
      <section className="bgm-card">
        <Dices size={32} />
        <small>BACKGAMMON ROYAL</small>
        <h2 role="status">
          {error ||
            (host
              ? 'Invite a friend'
              : packet?.status === 'waiting'
                ? 'Finding an opponent…'
                : packet?.status === 'closed'
                  ? 'Room closed'
                  : 'Connecting…')}
        </h2>
        {host && (
          <>
            <p>Share this code. Your friend can enter it under Online → Join room.</p>
            <button
              className="bgm-code"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(packet.code);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {packet.code}
              <Copy size={16} />
            </button>
            {copied && <small>Code copied</small>}
          </>
        )}
        <button className="bgm-primary" onClick={leave}>
          Back to lobby
        </button>
      </section>
    </div>
  );
}
export default function Game() {
  const [params] = useSearchParams();
  const mode = params.get('mode'),
    code = params.get('code');
  return <Match key={mode + ':' + code} mode={mode} code={code} />;
}
function Match({ mode, code }) {
  const online = ['host', 'join', 'quick'].includes(mode);
  const navigate = useNavigate();
  const [options, setOptions] = useState(preferences);
  const [local, setLocal] = useState(createGame);
  const [packet, setPacket] = useState(null),
    [error, setError] = useState('');
  const [selected, select] = useState(null),
    [preferred, prefer] = useState(null);
  const [menu, setMenu] = useState(false),
    [muted, setMuted] = useState(isGameMuted);
  const connection = useRef(null),
    sounds = useRef({});
  const [busy, setBusy] = useState('');
  const game = packet?.game ?? local,
    seat = packet?.seat ?? 0;
  const winner = packet?.winner ?? game.winner;
  const opponent = online
    ? packet?.players[1 - seat]?.name || 'Rival'
    : 'AI · ' + levels[options.difficulty];
  const ready = !online || packet?.status === 'playing';
  const turn = seat === game.turn;
  const allowed = turn && ready && !busy && !menu && winner === null;
  const opening = game.phase === 'opening';
  const offerAccount = useQuickPractice(!online, !opening, game.winner !== null);
  const rolling = opening || game.phase === 'roll';
  const legal = useMemo(() => (allowed ? legalMoves(game) : none), [allowed, game]);
  const choices = useMemo(
    () => (preferred ? legal.filter((m) => m.die === preferred) : legal),
    [preferred, legal]
  );
  const moves = selected === null ? choices : choices.filter((m) => m.from === selected);
  const label = (p) => labelPoint(seat, p);
  function setOption(key, value) {
    const next = { ...options, [key]: value };
    setOptions(next);
    remember(next);
  }
  function leave() {
    navigate('/games/backgammon/lobby', { replace: true });
  }
  useTelegramBackButton(() => {
    if (winner !== null || !ready) leave();
    else setMenu((v) => !v);
  });
  useEffect(() => {
    if (!online) return;
    const client = connectBackgammon(
      socket,
      { mode, code, name: getTelegramFirstName() },
      (data) => {
        setError('');
        setPacket(data);
      },
      setError
    );
    connection.current = client;
    return () => client.close();
  }, [online, code, mode]);
  useEffect(() => {
    const bank = sounds.current;
    function changed() {
      setMuted(isGameMuted());
      if (isGameMuted()) Object.values(bank).forEach((sound) => sound.pause());
    }
    window.addEventListener('gameMuteChanged', changed);
    return () => {
      window.removeEventListener('gameMuteChanged', changed);
      Object.values(bank).forEach((sound) => sound.pause());
    };
  }, []);
  const last = useRef(null);
  useEffect(() => {
    const previous = last.current;
    last.current = game;
    select(null);
    prefer(null);
    if (!previous || opening || (!ready && game.winner === null)) {
      setBusy('');
      return;
    }
    const type = game.lastMove ? 'move' : 'roll';
    const audio = game.winner === seat ? 'win' : type;
    if (!isGameMuted()) {
      const sound = (sounds.current[audio] ??= new Audio('/assets/sounds/' + effects[audio]));
      sound.volume = getGameVolume() * 0.65;
      sound.currentTime = 0;
      sound.play().catch(() => {});
    }
    setBusy(type);
    const timer = setTimeout(() => setBusy(''), type === 'move' ? MOVE_TIME : ROLL_TIME);
    return () => clearTimeout(timer);
  }, [game, opening, ready, seat]);
  useEffect(() => {
    if (online || turn || menu || busy || winner !== null) return;
    const timer = setTimeout(
      () => {
        if (rolling) setLocal(toss(game));
        else {
          const step = chooseMove(game, options.difficulty);
          setLocal(move(game, step.from, step.to, step.die));
        }
      },
      rolling ? 890 : 570
    );
    return () => clearTimeout(timer);
  }, [game, busy, menu, online, turn, winner, rolling, options.difficulty]);
  function play({ from, to, die }) {
    if (!allowed) return;
    if (online) connection.current.move(from, to, die);
    else setLocal(move(game, from, to, die));
  }
  function point(p, dragged) {
    if (!choices.length) return;
    const step = matchTarget(choices, dragged ?? selected, p, preferred);
    if (step) play(step);
    else select(selected !== p && choices.some((m) => m.from === p) ? p : null);
  }
  if (online && !packet?.players[1]) return <Waiting {...{ packet, error, mode, leave }} />;
  const status =
    busy === 'roll'
      ? 'Rolling…'
      : busy === 'move'
        ? 'Moving…'
        : game.passed !== null
          ? turn
            ? 'Opponent blocked · Your turn'
            : 'No legal move · Turn passed'
          : !turn
            ? opponent + (rolling ? ' to roll' : ' to move')
            : opening
              ? 'Highest die starts · You roll for both'
              : rolling
                ? 'Your turn'
                : selected !== null
                  ? 'Choose a destination'
                  : game.bar[seat]
                    ? 'Enter from the bar'
                    : 'Tap or drag a checker';
  const result = winner !== null && !busy;
  const blocked = online && !ready && !result && !busy;
  const board = (
    <div className="bgm bgm-match">
      <header>
        <div className="bgm-top">
          <button className="bgm-icon" aria-label="Match menu" onClick={() => setMenu(true)}>
            <Menu />
          </button>
          <strong>
            BACKGAMMON <em>ROYAL</em>
          </strong>
          <button
            className="bgm-icon"
            aria-label="Change camera"
            title={['Player view', 'Top view', 'Table view'][options.angle]}
            onClick={() => setOption('angle', (options.angle + 1) % 3)}
          >
            <Camera />
          </button>
        </div>
        <div className="bgm-players">
          <Seat id={seat} name="You" self game={game} palette={FINISHES[options.finish]} />
          <Seat
            id={1 - seat}
            name={opponent}
            self={false}
            game={game}
            palette={FINISHES[options.finish]}
          />
        </div>
      </header>
      <Table
        {...options}
        localRival={!online}
        opponent={opponent}
        seat={seat}
        game={game}
        choices={choices}
        selection={selected}
        showHints={options.hints}
        onPoint={point}
      />
      <footer>
        {error && (
          <button className="bgm-error" onClick={() => setError('')}>
            {error} ×
          </button>
        )}
        <div role="status">{status}</div>
        {game.phase === 'move' && !busy ? (
          <div className="bgm-dice">
            {game.remaining.map((d, i) => (
              <button
                key={i}
                aria-label={'Use die ' + d}
                disabled={!legal.some((m) => m.die === d)}
                aria-pressed={d === preferred}
                onClick={() => {
                  prefer(d === preferred ? null : d);
                  select(null);
                }}
              >
                <DieFace value={d}/>
              </button>
            ))}
          </div>
        ) : null}
        {rolling && turn && !busy ? (
          <button
            className="bgm-primary"
            aria-label="Roll dice"
            disabled={!allowed}
            onClick={() => (online ? connection.current.roll() : setLocal(toss(game)))}
          >
            <Dices />
            Roll dice
          </button>
        ) : moves.length > 0 ? (
          <div className="bgm-moves">
            {selected !== null && (
              <button onClick={() => select(null)} aria-label="Deselect">
                <ChevronLeft />
              </button>
            )}
            {moves.map((m) => (
              <button key={[m.from, m.to, m.die].join('/')} className="bgm-move" onClick={() => play(m)}>
                {label(m.from)} → {label(m.to)}
                <small>+{m.die}</small>
              </button>
            ))}
          </div>
        ) : (
          <div className="bgm-last">
            {game.lastMove
              ? label(game.lastMove.from) + ' → ' + label(game.lastMove.to)
              : game.dice.length && !busy
                ? game.dice.join(' · ')
                : 'Backgammon Royal'}
          </div>
        )}
      </footer>
      {(menu || result || blocked) && (
        <div className="bgm-shade" data-live-video-blocking="true">
          <section className="bgm-card" role="dialog" aria-modal="true">
            {result ? (
              <>
                <Trophy />
                <h2>{winner === seat ? 'You win' : opponent + ' wins'}</h2>
                <p>
                  {game.winner === null
                    ? 'Opponent left the table'
                    : ['', 'Single', 'Gammon', 'Backgammon'][game.multiplier] +
                      ' · ' +
                      game.multiplier +
                      ' point' +
                      (game.multiplier > 1 ? 's' : '')}
                </p>
                {offerAccount && <Link to="/profile" className="block py-3 underline">Link your account</Link>}
                {!online && (
                  <button
                    className="bgm-primary"
                    onClick={() => {
                      setMenu(false);
                      setLocal(createGame());
                    }}
                  >
                    Play again
                  </button>
                )}
              </>
            ) : blocked ? (
              <h2>
                {error ||
                  {
                    paused: 'Waiting for your opponent to reconnect…',
                    reconnecting: 'Reconnecting…',
                    closed: 'Room closed'
                  }[packet.status]}
              </h2>
            ) : (
              <>
                <small>{online ? 'ONLINE · MATCH CONTINUES' : 'VS AI · PAUSED'}</small>
                <h2>Backgammon Royal</h2>
                <p>
                  Move from 24 toward 1. Use both dice if possible. Doubles give four moves. Hit a lone
                  rival checker to send it to the bar. Return from the bar first.
                </p>
                <p>
                  Bring all 15 into points 1–6, then move them off the board to win. Tap a die to choose
                  it first.
                </p>
                <div className="bgm-options">
                  <button aria-pressed={!muted} onClick={toggleGameMuted}>
                    {muted ? <VolumeX /> : <Volume2 />} Sound
                  </button>
                  <button
                    aria-pressed={options.hints}
                    onClick={() => setOption('hints', !options.hints)}
                  >
                    Hints {options.hints ? 'on' : 'off'}
                  </button>
                </div>
                <button className="bgm-primary" onClick={() => setMenu(false)}>
                  Resume
                </button>
              </>
            )}
            <button onClick={leave}>
              {online && !result && packet.status !== 'closed' ? 'Leave and forfeit' : 'Back to lobby'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
  return (
    <>
      {board}
      {online && ready && (
        <GameLiveAvatarOverlay
          gameSlug="backgammon"
          onlineOnly
          tableId={packet.code}
          matchAccountId={localStorage.getItem('accountId') || ''}
        />
      )}
    </>
  );
}
