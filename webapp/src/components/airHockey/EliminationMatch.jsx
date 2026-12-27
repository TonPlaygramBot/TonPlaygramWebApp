import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { socket } from '../../utils/socket.js';
import { isGameMuted, getGameVolume, toggleGameMuted } from '../../utils/sound.js';
import { createElimination, stepElimination } from './elimination.mjs';
import { connectElimination } from './eliminationRoom.mjs';
import { createEliminationTable, SEAT_COLORS } from './eliminationTable.js';
import { createAirHockeyTableSounds } from './tableSounds.mjs';
import './elimination.css';

const errors = {
  auth_required: 'Sign in to play in a private room.',
  invalid_count: 'Choose 2 to 6 players.',
  room_not_found: 'Room not found. Check the code or ask the host for a new one.',
  room_full: 'That table has already filled up.',
  busy: 'You already have a match open.',
  rate_limit: 'Please wait before trying again.',
  connection_timeout: 'The room did not respond.',
  graphics: 'Could not open the 3D table. Please reopen this game.'
};
const label = (i, local, friends) =>
  i === local ? 'You' : (friends ? 'Player ' : 'Bot ') + (friends ? i + 1 : i);
const lobby = '/games/airhockey/lobby?type=elimination';

function readScores(state) {
  return { scores: state.seats.map((s) => s.remaining), winner: state.winner };
}
function audioKit() {
  const clips = {};
  const fx = createAirHockeyTableSounds({
    readClip: (id) => clips[id],
    isReady: () => true,
    isMuted: isGameMuted,
    getVolume: getGameVolume
  });
  return {
    prime() {
      if (clips.hit || isGameMuted()) return;
      for (const [key, url] of Object.entries({
        hit: 'football-game-sound-effects-359284',
        goal: 'goal%20net',
        whistle: 'metal-whistle-6121',
        post: 'frying-pan-over-the-head-89303'
      })) {
        const clip = (clips[key] = new Audio('/assets/sounds/' + url + '.mp3'));
        clip.volume = 0;
        void clip
          .play()
          ?.then(() => {
            if (clip.volume === 0) clip.pause();
          })
          .catch(() => {});
      }
    },
    play: fx.play,
    stop: fx.stop,
    dispose() {
      fx.stop();
      for (const clip of Object.values(clips)) {
        clip.pause();
        clip.removeAttribute('src');
        clip.load();
      }
    }
  };
}

// Network poses ease towards the most recent snapshot. Never interpolate
// through a goal, change a score locally or simulate a second online puck.
function followFrame(view, frame, dt) {
  const t = view.round !== frame.round ? 1 : 1 - Math.exp(-40 * dt);
  const follow = (a, b) => {
    a.x += (b.x - a.x) * t;
    a.z += (b.z - a.z) * t;
  };
  follow(view.puck, frame.puck);
  for (let i = 0; i < frame.count; i++) {
    follow(view.seats[i], frame.seats[i]);
    view.seats[i].remaining = frame.seats[i].remaining;
  }
  view.round = frame.round;
  view.cooldown = frame.cooldown;
  view.lastGoal = frame.lastGoal;
  view.winner = frame.winner;
}

export default function EliminationMatch({ count, lives, friends, code }) {
  const navigate = useNavigate();
  const canvas = useRef(null),
    controller = useRef(null);
  const [session, setSession] = useState(0);
  const [room, setRoom] = useState({
    status: friends ? 'connecting' : 'ready',
    seat: 0,
    count,
    lives,
    joined: 0
  });
  const [hud, setHud] = useState(() => readScores(createElimination(count, lives)));
  const [muted, setMuted] = useState(isGameMuted);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const el = canvas.current;
    let running = true,
      table,
      link,
      game,
      display,
      target,
      observer,
      frame,
      pressed,
      seat = 0;
    let status = friends ? 'connecting' : 'ready',
      last = 0,
      tick = 0,
      impacts = 0,
      round = 0,
      noticeTimer,
      readyTimer;
    let lastMembership = '',
      dirty = false,
      settle = 0.4;
    const audio = audioKit();
    const targets = [];
    const resize = () => {
      const box = el.getBoundingClientRect();
      if (box.width && box.height) {
        table.resize(box.width, box.height);
        settle = 0.4;
      }
    };
    const fail = (reason) => {
      if (!running) return;
      status = 'error';
      setError(errors[reason] || 'Unable to connect to the room.');
      audio.stop();
    };
    function release() {
      if (pressed != null && el.hasPointerCapture?.(pressed)) el.releasePointerCapture(pressed);
      pressed = null;
    }
    function setup(state, local) {
      seat = local;
      game = state;
      display = friends ? createElimination(game.count, game.lives) : game;
      const me = game.seats[seat];
      target = { x: me.x, z: me.z };
      targets[seat] = target;
      round = state.round;
      impacts = state.impacts;
      setHud(readScores(state));
      try {
        table = createEliminationTable(el, game.count, seat);
        resize();
        observer = new ResizeObserver(resize);
        observer.observe(el);
      } catch (e) {
        console.warn('[air-hockey] Table unavailable', e);
        fail('graphics');
        return;
      }
      frame = requestAnimationFrame(loop);
    }
    function updateRoom(packet) {
      if (!running || status === 'error' || status === 'closed' || status === 'finished') return;
      if (packet.status === 'closed') {
        status = 'closed';
        release();
        audio.stop();
        setRoom((previous) => ({ ...previous, status: 'closed', reason: packet.reason }));
        return;
      }
      if (!game && packet.state) setup(packet.state, packet.seat);
      if (packet.state) game = packet.state;
      if (status === 'error') return;
      status = packet.status;
      const id = [status, packet.code, packet.joined, packet.seat, packet.ready, packet.readyCount].join(
        '-'
      );
      if (id === lastMembership) return;
      lastMembership = id;
      settle = 0.4;
      if (status !== 'playing') release();
      setRoom((old) => ({
        ...old,
        status,
        seat,
        code: packet.code || old.code,
        joined: packet.joined ?? old.joined,
        ready: packet.ready,
        readyCount: packet.readyCount,
        count: packet.count ?? game?.count ?? old.count,
        lives: game?.lives ?? old.lives
      }));
    }
    function local(next) {
      if (friends || !game || game.winner !== null || status === 'error') return;
      status = next;
      last = 0;
      release();
      if (next === 'playing') audio.prime();
      else audio.stop();
      setRoom((old) => ({ ...old, status: next }));
    }
    function feedback() {
      if (game.round !== round) {
        settle = 0.4;
        round = game.round;
        impacts = game.impacts;
        setHud(readScores(game));
        const i = game.lastGoal;
        const out = !game.seats[i].remaining;
        if (!document.hidden) audio.play(out ? 'whistle' : 'goal');
        if (!game.seats[seat].remaining) release();
        setNotice(
          label(i, seat, friends) +
            (game.lastForfeit ? ' left · gate closed' : out ? ' · gate closed' : ' · −1')
        );
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => setNotice(''), 1250);
      } else if (game.impacts !== impacts) {
        impacts = game.impacts;
        if (!document.hidden) audio.play(game.lastImpact);
      }
    }
    function loop(now) {
      if (!running || status === 'error' || status === 'closed') return;
      const dt = last ? Math.max(0, Math.min(0.1, (now - last) / 1000)) : 0;
      last = now;
      if (status === 'playing' && game.winner === null) {
        if (!friends) stepElimination(game, dt, targets);
        else if (dirty && now - tick >= 35 && game.seats[seat].remaining) {
          link?.move(target);
          tick = now;
          dirty = false;
        }
      }
      feedback();
      if (!document.hidden && ((status === 'playing' && game.winner === null) || settle > 0)) {
        if (friends) followFrame(display, game, dt);
        table.render(display, dt);
        settle -= dt;
      }
      frame = requestAnimationFrame(loop);
    }
    function pointer(e) {
      if (!table || status !== 'playing' || game.winner !== null || !game.seats[seat].remaining) return;
      if (e.type === 'pointerdown') {
        if (pressed != null || e.button !== 0) return;
        audio.prime();
        pressed = e.pointerId;
        el.setPointerCapture(e.pointerId);
      }
      if (e.pointerId !== pressed) return;
      const rect = el.getBoundingClientRect();
      const hit = table.point(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2
      );
      if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.z)) {
        // Captured touch drags can continue beyond the canvas. Match the server bounds.
        target.x = Math.max(-2, Math.min(2, hit.x));
        target.z = Math.max(-2, Math.min(2, hit.z));
        dirty = true;
      }
    }
    function up(e) {
      if (e.pointerId === pressed) release();
    }
    function blur() {
      release();
      audio.stop();
      if (status === 'playing' && !friends) local('paused');
    }
    function visibility() {
      if (document.hidden) blur();
      last = 0;
      settle = 0.4;
    }
    function audioChanged() {
      setMuted(isGameMuted());
      if (isGameMuted()) audio.stop();
    }
    function lost(e) {
      e.preventDefault();
      fail('graphics');
    }
    const events = {
      pointerdown: pointer,
      pointermove: pointer,
      pointerup: up,
      pointercancel: up,
      lostpointercapture: up,
      webglcontextlost: lost
    };
    for (const [name, fn] of Object.entries(events)) el.addEventListener(name, fn);
    window.addEventListener('blur', blur);
    window.addEventListener('gameMuteChanged', audioChanged);
    document.addEventListener('visibilitychange', visibility);
    controller.current = {
      local,
      ready() {
        if (!running || status !== 'waiting' || !table) return;
        audio.prime();
        link?.ready();
      }
    };
    setError('');
    setNotice('');
    setCopied(false);
    if (friends) {
      readyTimer = setTimeout(() => {
        link = connectElimination(socket, { count, lives, code }, updateRoom, fail);
      }, 0);
    } else {
      setRoom({ status, count, lives, seat: 0 });
      setup(createElimination(count, lives), 0);
    }
    return () => {
      running = false;
      release();
      clearTimeout(readyTimer);
      clearTimeout(noticeTimer);
      cancelAnimationFrame(frame);
      for (const [name, fn] of Object.entries(events)) el.removeEventListener(name, fn);
      window.removeEventListener('blur', blur);
      window.removeEventListener('gameMuteChanged', audioChanged);
      document.removeEventListener('visibilitychange', visibility);
      observer?.disconnect();
      link?.close();
      audio.dispose();
      table?.dispose();
      controller.current = null;
    };
  }, [session, friends, count, lives, code]);

  const { seat, status } = room;
  const ended = hud.winner !== null;
  const out = hud.scores[seat] === 0;
  const survivors = hud.scores.filter(Boolean).length;
  const panel = error || ended || status !== 'playing';
  const exit = () => navigate(lobby, { replace: true });
  async function copy() {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <section className="ahk-match" aria-label="Air Hockey elimination">
      <header>
        <button aria-label="Back to lobby" onClick={exit}>
          <ArrowLeft size={20} />
        </button>
        <div>
          <strong>Elimination</strong>
          <small>
            {status === 'waiting'
              ? `${room.joined} / ${room.count} joined`
              : `${survivors} / ${room.count} in play`}
          </small>
        </div>
        <button
          aria-label={muted ? 'Enable sound' : 'Mute'}
          onClick={() => {
            toggleGameMuted();
            setMuted(isGameMuted());
          }}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        {!friends && (
          <button
            disabled={status !== 'playing'}
            aria-label="Pause"
            onClick={() => controller.current?.local('paused')}
          >
            <Pause size={18} />
          </button>
        )}
      </header>
      <ol aria-label="Goals remaining">
        {hud.scores.map((v, i) => (
          <li key={i} className={v ? '' : 'out'} style={{ '--team': SEAT_COLORS[i] }}>
            <span>{label(i, seat, friends)}</span>
            <b>{v || 'OUT'}</b>
          </li>
        ))}
      </ol>
      <div className="ahk-stage">
        <canvas ref={canvas} aria-label="Drag to defend your goal" />
        {panel && (
          <div className="ahk-sheet" role="status">
            {error ? (
              <>
                <strong>Table unavailable</strong>
                <p>{error}</p>
              </>
            ) : ended ? (
              <>
                <small>Winner</small>
                <strong style={{ color: SEAT_COLORS[hud.winner] }}>
                  {label(hud.winner, seat, friends)}
                </strong>
                {!friends && (
                  <button className="ahk-primary" onClick={() => setSession((s) => s + 1)}>
                    Play again
                  </button>
                )}
              </>
            ) : status === 'waiting' ? (
              <>
                <small>
                  Private room · {room.readyCount ?? 0}/{room.count} ready
                </small>
                <strong className="ahk-code">{room.code}</strong>
                <button onClick={copy}>
                  <Copy size={15} />
                  {copied ? 'Copied' : 'Copy room code'}
                </button>
                {room.ready ? (
                  <p>Waiting for the other players.</p>
                ) : (
                  <button className="ahk-primary" onClick={() => controller.current?.ready()}>
                    <Play size={16} />
                    Ready
                  </button>
                )}
              </>
            ) : status === 'closed' ? (
              <>
                <strong>Match closed</strong>
                <p>
                  {room.reason === 'expired'
                    ? 'The room expired.'
                    : room.reason === 'auth_required'
                      ? errors.auth_required
                      : room.reason === 'disconnect'
                        ? 'Connection lost.'
                        : 'A player left the table.'}
                </p>
              </>
            ) : friends ? (
              <strong>
                {status === 'paused'
                  ? 'Waiting for reconnection…'
                  : status === 'reconnecting'
                    ? 'Reconnecting…'
                    : 'Connecting…'}
              </strong>
            ) : (
              <>
                <small>
                  {room.count} players · {room.lives} {room.lives === 1 ? 'goal' : 'goals'} each
                </small>
                <strong>{status === 'paused' ? 'Paused' : 'Defend your gate'}</strong>
                <button className="ahk-primary" onClick={() => controller.current?.local('playing')}>
                  <Play size={16} />
                  {status === 'paused' ? 'Resume' : 'Start match'}
                </button>
              </>
            )}
            {(error || ended || status === 'closed') && <button onClick={exit}>Back to lobby</button>}
          </div>
        )}
      </div>
      <footer role="status">
        {ended
          ? 'Match complete'
          : panel
            ? ''
            : notice ||
              (out ? 'Spectating · Your gate is closed' : 'Drag your mallet to defend the bottom goal')}
      </footer>
    </section>
  );
}
