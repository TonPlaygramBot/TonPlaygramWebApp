import React, { Component, Suspense, useState } from 'react';
import './privateRoyaleLobby.css';

const MODES = [
  { id: 'ai', name: 'VS AI', description: 'Play a full match against a local rival.', icon: '01' },
  { id: 'career', name: 'Career', description: 'Complete challenges and build your record.', icon: '02' },
  { id: 'online', name: 'Online', description: 'Match with another player.', icon: '03' }
];

export const ROYALE_LOBBIES = Object.freeze({
  'bowling-royale': Object.freeze({
    id: 'bowling-royale', title: 'Bowling Royale', label: 'TEN-PIN BOWLING',
    description: 'Find your line. Control the release. Make every frame count.',
    ai: 'A local ten-pin match. No account or connection required.',
    detail: '10 FRAMES', art: 'lanes'
  }),
  'rooftop-royale': Object.freeze({
    id: 'rooftop-royale', title: 'Rooftop Royale', label: 'ROOFTOP PARKOUR',
    description: 'Read the skyline. Chain each jump. Beat your rival to the finish.',
    ai: 'Race a local rival through a fictional rooftop course.',
    detail: 'PARKOUR RACE', art: 'roofs'
  })
});

function Stage({ lobby }) {
  return lobby.art === 'lanes' ? (
    <svg viewBox="0 0 440 228" aria-hidden="true" focusable="false">
      <defs><linearGradient id="rr-lane" x2="0" y2="1"><stop stopColor="#6a4334"/><stop offset="1" stopColor="#d38a59"/></linearGradient></defs>
      <path d="M0 32h440M0 72h440M0 114h440M48 0l118 111m226-111L274 111" stroke="#815052" strokeOpacity=".45" fill="none"/>
      <path d="M35 228l146-139h78l146 139Z" fill="#b0795e" fillOpacity=".22"/>
      <path d="M49 228l138-139h66l138 139Z" fill="url(#rr-lane)" stroke="#e9b58b" strokeWidth="1.7"/>
      <path d="m99 228 99-139m-45 139 55-139m-1 139 11-139m44 139-34-139m87 139-77-139m129 139-119-139" stroke="#e6b693" strokeOpacity=".45" fill="none"/>
      <path d="M117 156h206m-66 17h-74M157 107h126" stroke="#ffd8aa" strokeOpacity=".48" strokeDasharray="2 5"/>
      <path d="M191 77c8-10 0-14 3-21 2-6 8-6 10 0 3 7-5 11 3 21 8 13 4 23-8 23s-16-10-8-23Zm42 0c8-10 0-14 3-21 2-6 8-6 10 0 3 7-5 11 3 21 8 13 4 23-8 23s-16-10-8-23Z" fill="#d5b6ac"/>
      <path d="M209 83c9-11 0-17 4-25 2-7 11-7 13 0 4 8-5 14 4 25 10 15 5 28-11 28s-20-13-10-28Z" fill="#fff1e2" stroke="#ffdbaa"/>
      <path d="M212 67h14m-14 5h14" stroke="#f06760" strokeWidth="2"/>
      <circle cx="220" cy="169" r="18" fill="#192130" stroke="#f7a87c" strokeWidth="1.8"/>
      <circle cx="214" cy="161" r="2.8" fill="#eaa47c"/><circle cx="225" cy="162" r="2.8" fill="#eaa47c"/><circle cx="220" cy="168" r="3" fill="#eaa47c"/>
    </svg>
  ) : (
    <svg viewBox="0 0 440 228" aria-hidden="true" focusable="false">
      <circle cx="330" cy="69" r="43" fill="#dbbb83" opacity=".76"/>
      <path d="M0 169v-38h32v-31h42V77h40v60h38V93h43v39h28V68h38v58h34V101h49v51h24v-39h41v-23h31v138H0Z" fill="#1c3d4b" stroke="#41616c" strokeOpacity=".5"/>
      <path d="M0 188l132-42 101 28-121 51H0Zm228-26 96-43 116 24v55l-117 30-95-42Z" fill="#2a5562" stroke="#4b8391" strokeWidth="2"/>
      <path d="M0 188l132-42 101 28-121 51Zm228-26 96-43 116 24-117 51Z" fill="#517583"/>
      <path d="M122 185q61-97 135-42" fill="none" stroke="#a8f6e0" strokeWidth="2" strokeDasharray="5 7"/>
      <path d="m246 136 14 9-18 2" fill="none" stroke="#a8f6e0" strokeWidth="2"/>
      <path d="m192 109 15-9 13-6m-21 7-5-15m5 14-12 15-15-1m26-13 13 12 18 1" fill="none" stroke="#e2faed" strokeWidth="5" strokeLinecap="round"/>
      <circle cx="197" cy="81" r="7" fill="#e2faed"/>
      <path d="M47 156v-19m17 11v-11m101-4v-21m67-38V55m7 17h-14m91 33v-14m58 46v-14" fill="none" stroke="#c7c391" strokeOpacity=".58" strokeWidth="1.5"/>
    </svg>
  );
}

class RuntimeBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <section className="rrl-message" role="alert"><h2>Match couldn’t open</h2><p>Return to the lobby and try again.</p><button type="button" onClick={this.props.onExit}>Back to lobby</button></section>
      : this.props.children;
  }
}

/** An adapter registers only modes that its runtime actually implements.
 * Render receives {gameId, mode, onExit}. Absence means no start control.
 */
function LobbyScreen({ lobby, adapters = {}, onClose }) {
  const [selection, setSelection] = useState(null);
  const active = selection && Object.prototype.hasOwnProperty.call(adapters, selection)
    ? adapters[selection]
    : null;
  const onExit = () => setSelection(null);
  if (typeof active === 'function') {
    const Active = active;
    return (
      <div key={selection} className="rrl-session">
        <RuntimeBoundary onExit={onExit}>
          <Suspense fallback={<section className="rrl-message" aria-busy="true"><p role="status">Preparing match…</p><button type="button" onClick={onExit}>Back to lobby</button></section>}>
            <Active gameId={lobby.id} mode={selection} onExit={onExit} />
          </Suspense>
        </RuntimeBoundary>
      </div>
    );
  }
  return (
    <main className={'rrl rrl--' + lobby.art} aria-labelledby="rrl-title">
      <header className="rrl-header">
        {typeof onClose === 'function' && <button className="rrl-back" type="button" onClick={onClose} aria-label="Back to game selection">‹</button>}
        <span className="rrl-eyebrow">TONPLAYGRAM <b>ARENA</b></span>
        <span className="rrl-preview">PRIVATE REVIEW</span>
      </header>
      <section className="rrl-hero">
        <div className="rrl-intro">
          <span className="rrl-eyebrow rrl-accent">{lobby.label}</span>
          <h1 id="rrl-title">{lobby.title}</h1>
          <p>{lobby.description}</p>
        </div>
        <div className="rrl-stage"><Stage lobby={lobby} /><span>{lobby.detail}</span></div>
      </section>
      <section className="rrl-modes" aria-labelledby="rrl-mode-heading">
        <h2 id="rrl-mode-heading">Choose mode</h2>
        <ul>
          {MODES.map((mode) => {
            const unlocked = Object.prototype.hasOwnProperty.call(adapters, mode.id) &&
              typeof adapters[mode.id] === 'function';
            return (
              <li key={mode.id} className={unlocked ? 'rrl-mode rrl-mode--ready' : 'rrl-mode'}>
                <span className="rrl-index" aria-hidden="true">{mode.icon}</span>
                <div><h3>{mode.name}</h3><p>{mode.id === 'ai' ? lobby.ai : mode.description}</p></div>
                {unlocked
                  ? <button type="button" onClick={() => setSelection(mode.id)} aria-label={'Play ' + mode.name}>Play <span aria-hidden="true">›</span></button>
                  : <span className="rrl-unavailable">Not available</span>}
              </li>
            );
          })}
        </ul>
      </section>
      <footer><span>TEST BUILD</span><span>NO STAKES · NO ACCOUNT ACTIONS</span></footer>
    </main>
  );
}

export default function PrivateRoyaleLobby({ gameId, ...props }) {
  if (!Object.prototype.hasOwnProperty.call(ROYALE_LOBBIES, gameId)) return null;
  return <LobbyScreen key={gameId} lobby={ROYALE_LOBBIES[gameId]} {...props} />;
}

export const BowlingRoyaleLobby = (props) => <PrivateRoyaleLobby {...props} gameId="bowling-royale" />;
export const RooftopRoyaleLobby = (props) => <PrivateRoyaleLobby {...props} gameId="rooftop-royale" />;
