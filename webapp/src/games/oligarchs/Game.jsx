import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Camera, Copy, Crown, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { getTelegramFirstName } from '../../utils/telegram.js';
import { socket } from '../../utils/socket.js';
import { playLudoDiceRollSfx, playLudoTokenStepSfx } from '../../utils/ludoSfx.js';
import { getGameVolume, isGameMuted, toggleGameMuted } from '../../utils/sound.js';
import useTelegramBackButton from '../../hooks/useTelegramBackButton.js';
import { createGame, activeSeat, applyAction, chooseAction, worth } from './rules.mjs';
import { SEATS, ROUNDS } from './fields.mjs';
import { ROLL_MS } from './arena.js';
import { STEP_MS } from './board.js';
import { connectOligarchs } from './online.mjs';
import VideoCall from './VideoCall.jsx';
import Table from './Table.jsx';
import { Panel, Decisions, Details } from './Decisions.jsx';
import './oligarchs.css';

function Timer({ until }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return until ? <time>{Math.max(0, Math.ceil((until - now) / 1000))} s</time> : null;
}
function Waiting({ packet, error, leave, start }) {
  useTelegramBackButton(leave);
  const [copy, setCopy] = useState('');
  const waiting = packet?.status === 'waiting',
    quick = packet?.host === null;
  return (
    <div className="olg olg-wait">
      <section className="olg-panel">
        <Crown />
        <h2>OLIGARCHS</h2>
        {error && <p role="alert">{error}</p>}
        {waiting ? (
          <>
            <p>
              {quick ? 'Po kërkojmë lojtarë' : 'Kodi i tavolinës'} · <Timer until={packet.deadline} />
            </p>
            {!quick && (
              <button
                className="olg-code"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(packet.code);
                    setCopy('Kodi u kopjua.');
                  } catch {
                    setCopy('Shëno kodin me dorë.');
                  }
                }}
              >
                {packet.code}
                <Copy size={18} />
              </button>
            )}
            {copy && <p>{copy}</p>}
            {packet.players.map((p, i) => (
              <div key={i} className="olg-line">
                <b style={{ color: SEATS[i] }}>
                  {i + 1} · {p?.name || 'Vend i lirë'}
                </b>
                {i === packet.seat ? 'Ti' : p && !p.connected ? 'Po rilidhet…' : ''}
              </div>
            ))}
            {packet.host === packet.seat ? (
              <button className="olg-gold" onClick={start}>
                Nis me AI në vendet e lira
              </button>
            ) : (
              <p>{quick ? 'Pas pritjes, AI plotëson tavolinën.' : 'Në pritje të organizatorit…'}</p>
            )}
          </>
        ) : (
          !error && (
            <p role="status">
              {packet?.status === 'closed'
                ? 'Tavolina u mbyll.'
                : packet?.status === 'reconnecting'
                  ? 'Po rilidhemi…'
                  : 'Po lidhemi…'}
            </p>
          )
        )}
        <button onClick={leave}>Kthehu në menu</button>
      </section>
    </div>
  );
}

// Roll and step sounds follow each new sequence exactly once, including
// split turns where the player chooses a shortcut after seeing the die.
function useMotion(game) {
  const [busy, setBusy] = useState('');
  const previous = useRef(game);
  const id = game.lastRoll?.id,
    steps = game.lastPath.length;
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = game;
    if (!id) {
      setBusy('');
      return;
    }
    const roll = before.lastRoll?.id !== id;
    const timers = [];
    const sound = () => ({ muted: isGameMuted() || document.hidden, volume: getGameVolume() });
    const delay = roll ? ROLL_MS : 0;
    if (roll) playLudoDiceRollSfx(sound());
    setBusy(roll ? 'roll' : 'move');
    for (let i = 0; i < steps; i++)
      timers.push(
        setTimeout(
          () => {
            if (i === 0) setBusy('move');
            playLudoTokenStepSfx(sound());
          },
          delay + (i + 1) * STEP_MS - 65
        )
      );
    timers.push(setTimeout(() => setBusy(''), delay + steps * STEP_MS + 50));
    return () => timers.forEach(clearTimeout);
  }, [id, steps]);
  return busy;
}

function Match({ game, seat, names, packet, send, leave, again, error, level }) {
  const [selected, setSelected] = useState(null),
    [panel, setPanel] = useState(null);
  const [view, setView] = useState(0),
    [muted, setMuted] = useState(isGameMuted);
  const turn = activeSeat(game),
    mine = seat === turn,
    busy = useMotion(game);
  const finished = game.phase === 'finished';
  useTelegramBackButton(() => {
    if (finished) leave();
    else if (selected != null) setSelected(null);
    else setPanel(panel ? null : 'menu');
  });
  useEffect(() => {
    if (packet || mine || busy || finished || panel) return;
    const id = setTimeout(() => send(chooseAction(game, level)), game.phase === 'auction' ? 850 : 650);
    return () => clearTimeout(id);
  }, [game, busy, packet, mine, finished, panel, level]);
  useEffect(() => {
    setSelected(null);
    if (panel === 'assets') setPanel(null);
  }, [game.phase, game.turn, turn, game.round]);
  function act(action) {
    if (!mine || busy) return;
    setSelected(null);
    setPanel(null);
    send(action);
  }
  const self = game.players[seat];
  return (
    <main className="olg olg-match">
      <header>
        <div className="olg-row">
          <button aria-label="Menuja" className="olg-icon" onClick={() => setPanel('menu')}>
            <Menu size={21} />
          </button>
          <div className="olg-brand">
            <b>OLIGARCHS</b>
            <small>
              RAUNDI &nbsp; {game.round} / {ROUNDS}
            </small>
          </div>
          {packet?.status === 'playing' &&
            packet.players.filter((p) => p?.connected && !p.bot).length > 1 && (
              <VideoCall code={packet.code} />
            )}
          <button
            className="olg-icon"
            aria-label={muted ? 'Ndiz zërin' : 'Fik zërin'}
            onClick={() => {
              toggleGameMuted();
              setMuted(isGameMuted());
            }}
          >
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          <button
            className="olg-icon"
            aria-label="Ndrysho kamerën"
            onClick={() => setView((v) => (v + 1) % 3)}
          >
            <Camera size={20} />
            <sup>{view + 1}</sup>
          </button>
        </div>
        <div className="olg-seats">
          {game.players.map((p, i) => (
            <button
              key={i}
              aria-current={turn === i}
              data-player-index={i}
              data-self-player={seat === i}
              style={{ '--player': SEATS[i] }}
              onClick={() => setPanel('menu')}
            >
              <span>
                <i />
                {i === seat ? 'Ti' : names[i]}
              </span>
              <strong>{worth(game, i)}</strong>
            </button>
          ))}
        </div>
      </header>
      <div className="olg-stage">
        <Table
          {...{ game, names, seat, view, selected }}
          onTile={(i) => setSelected(selected === i ? null : i)}
        />
        {selected != null && (
          <div className="olg-detail">
            <button
              className="olg-icon olg-close"
              aria-label="Mbyll detajet"
              onClick={() => setSelected(null)}
            >
              <X size={17} />
            </button>
            <Details game={game} index={selected} names={names} />
          </div>
        )}
      </div>
      <footer>
        <div className="olg-row">
          <b style={{ color: SEATS[turn] }}>
            {mine ? 'Radha jote' : names[turn]} {mine && packet && <Timer until={packet.deadline} />}
          </b>
          <span>
            {self.cash} kredi · {self.influence} ndikim
          </span>
        </div>
        {error && <p role="alert">{error}</p>}
        {packet?.status === 'reconnecting' ? (
          <p role="status">Po rilidhemi…</p>
        ) : (
          <Decisions {...{ game, names, seat, busy }} send={act} open={() => setPanel('assets')} />
        )}
      </footer>
      {(panel || finished) && (
        <Panel
          {...{ game, names, seat, panel, selected, leave, again }}
          send={act}
          close={() => setPanel(null)}
        />
      )}
    </main>
  );
}

function Session({ mode, code, level, leave, again }) {
  const online = mode !== 'ai';
  const [local, setLocal] = useState(createGame);
  const [packet, setPacket] = useState(null),
    [error, setError] = useState('');
  const client = useRef(null);
  useEffect(() => {
    if (!online) return;
    const c = connectOligarchs(
      socket,
      { mode, code, name: getTelegramFirstName() },
      (p) => {
        setPacket(p);
        setError('');
      },
      setError
    );
    client.current = c;
    return () => {
      c.close();
      client.current = null;
    };
  }, [mode, code, online]);
  if (
    online &&
    (!packet ||
      ['waiting', 'closed'].includes(packet.status) ||
      (packet.status === 'reconnecting' && (error || packet.players.some((p) => !p))))
  ) {
    return <Waiting {...{ packet, error, leave }} start={() => client.current?.start()} />;
  }
  const game = online ? packet.game : local,
    seat = packet?.seat ?? 0;
  const names = packet ? packet.players.map((p) => p.name) : ['Ti', 'Blendi', 'Drita', 'Arben'];
  function send(action) {
    if (online) client.current?.send(action);
    else setLocal(applyAction(game, activeSeat(game), action));
  }
  return (
    <Match {...{ game, seat, names, packet, level, leave, error, send }} again={online ? null : again} />
  );
}

export default function Game() {
  const go = useNavigate(),
    [q] = useSearchParams(),
    [series, next] = useState(0);
  const mode = q.get('mode') || 'ai',
    code = q.get('code') || '',
    level = q.get('level') === 'easy' ? 'easy' : 'normal';
  return (
    <Session
      key={[mode, code, level, series].join(':')}
      {...{ mode, code, level }}
      leave={() => go('/games/oligarchs/lobby', { replace: true })}
      again={() => next((i) => i + 1)}
    />
  );
}
