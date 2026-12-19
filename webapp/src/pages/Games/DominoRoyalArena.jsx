import ArenaSignatureScene from '../../games/shared/ArenaSignatureScene.jsx';
import { arenaSignatureTableOptions, buildArenaSignatureChair } from '../../games/shared/arenaSignatureCollection.js';
import { createPoolRoyalBrandPlateTexture } from '../../utils/poolRoyalBrandPlate.js';
import { dominoRoyalAccountId } from '../../utils/dominoRoyalInventory.js';
import { createTablePlayers, fitSeatModel } from './shared/tablePlayers.js';
import { buildArenaChair, arenaChairStyle } from '../../games/shared/arenaFurniture.js';
import { installTonPlayGramArena } from '../../games/shared/tonPlayGramArena.js';
import { useEffect, useState } from 'react';
import SceneStartupError from '../../components/SceneStartupError.jsx';

import { DOMINO_ROYAL_INLINE_STYLE } from './dominoRoyalTemplate.js';
import { socket } from '../../utils/socket.js';
import { APP_BUILD } from '../../config/buildInfo.js';

const INLINE_STYLE_ID = 'domino-royal-inline-style';

const importRuntime = (url) => import(/* @vite-ignore */ url);

export default function DominoRoyalArena(props) {
  return <ArenaSignatureScene readAccountId={dominoRoyalAccountId}>
    {(signatureSet) => <DominoRoyalMatch {...props} signatureSet={signatureSet} />}
  </ArenaSignatureScene>;
}

function DominoRoyalMatch({ loadRuntime = importRuntime, onLobby, signatureSet }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    const statusNode = document.getElementById('status');
    const appRoot = document.getElementById('app');
    if (statusNode) {
      statusNode.textContent = 'Loading Domino Royal…';
    }

    if (appRoot) {
      appRoot.replaceChildren();
    }

    const existingStyle = document.getElementById(INLINE_STYLE_ID);
    const styleTag = existingStyle ?? document.createElement('style');
    if (!existingStyle) {
      styleTag.id = INLINE_STYLE_ID;
      styleTag.textContent = DOMINO_ROYAL_INLINE_STYLE;
      document.head.appendChild(styleTag);
    }

    let active = true;
    let stopGame;
    const basePath = import.meta.env.BASE_URL || '/';
    const normalizedBasePath = basePath.endsWith('/') ? basePath : `${basePath}/`;
    const runtimeUrl = `${normalizedBasePath}domino-royal-game.js?v=${encodeURIComponent(APP_BUILD)}`;

    loadRuntime(runtimeUrl)
      .then(({ startDominoRoyal }) => {
        if (!active || !appRoot) return;
        window.__DOMINO_ROYAL_SOCKET__ = socket;
        stopGame = startDominoRoyal(installTonPlayGramArena, createTablePlayers, fitSeatModel, buildArenaChair, arenaChairStyle, {
          label: signatureSet?.label,
          buildChair: signatureSet ? (dimensions) => buildArenaSignatureChair(signatureSet, dimensions) : null,
          tableOptions: signatureSet ? arenaSignatureTableOptions(signatureSet) : null,
          createBrandPlateTexture: createPoolRoyalBrandPlateTexture
        });
        // Keep any status the game already set for its opening animation or turn.
        if (statusNode?.textContent === 'Loading Domino Royal…') statusNode.textContent = 'Ready';
      })
      .catch((error) => {
        if (!active) return;
        console.error('Domino Royal could not start', error);
        if (statusNode) statusNode.textContent = '';
        setFailed(true);
      });

    return () => {
      active = false;
      try {
        stopGame?.('react-unmount');
      } finally {
        // The legacy CSS also targets html, body, every button and every canvas.
        // Only its owner should remove it when navigating to another game.
        if (!existingStyle) styleTag.remove();
        delete window.__DOMINO_ROYAL_SOCKET__;
        appRoot?.replaceChildren();
      }
    };
  }, [loadRuntime, signatureSet]);

  return (
    <div className="relative h-full w-full bg-black">
      {failed && <SceneStartupError onReload={() => window.location.reload()} onLobby={onLobby} />}
      <div id="app" />
      <div id="status" role="status">Ready</div>
      <button id="configButton" type="button" aria-label="Open game settings menu">
        <span aria-hidden="true">☰</span>
        <span>Menu</span>
      </button>
      <div id="configPanel" role="dialog" aria-modal="true" aria-labelledby="configTitle" tabIndex="-1" aria-hidden="true">
        <div className="config-close">
          <button id="configClose" type="button" aria-label="Close table setup">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <h3 id="configTitle">Table Setup</h3>
        <div id="configSections" />
      </div>
      <style>{`
        #app {
          transform: scale(0.97);
          transform-origin: center center;
        }
        #viewToggle {
          position: fixed !important;
          right: calc(0.38rem + env(safe-area-inset-right, 0px)) !important;
          left: auto !important;
          top: calc(8.15rem + env(safe-area-inset-top, 0px)) !important;
          margin: 0 !important;
        }
        #configButton {
          top: calc(4.55rem + env(safe-area-inset-top, 0px)) !important;
          left: calc(0.75rem + env(safe-area-inset-left, 0px)) !important;
          width: auto !important;
          padding: 0 0.95rem !important;
          display: flex !important;
          align-items: center;
          gap: 0.5rem;
        }
        #configButton span:first-child { font-size: 1.05rem; line-height: 1; }
        #configButton span:last-child { font-size: 0.72rem; letter-spacing: 0.24em; text-transform: uppercase; }
        #muteButton {
          top: calc(4.55rem + env(safe-area-inset-top, 0px)) !important;
          right: calc(0.38rem + env(safe-area-inset-right, 0px)) !important;
          left: auto !important;
          bottom: auto !important;
        }
        #railControls {
          left: calc(0.75rem + env(safe-area-inset-left, 0px)) !important;
          right: calc(0.75rem + env(safe-area-inset-right, 0px)) !important;
          width: auto !important;
          transform: none !important;
          display: grid !important;
          grid-template-columns: 1fr minmax(92px, 1.1fr) 1fr;
          align-items: center;
          gap: 0.4rem !important;
          bottom: calc(env(safe-area-inset-bottom, 0px) + clamp(4.1rem, 10vh, 5rem)) !important;
          max-width: 28rem;
          margin-inline: auto;
          background: rgba(5, 14, 30, .94) !important;
          border: 1px solid rgba(203, 213, 225, 0.2) !important;
          border-radius: 18px !important;
          padding: 5px !important;
        }
        #railControls button, #railControls select {
          min-width: 0;
          min-height: 44px;
          padding: 0 .3rem !important;
          font: 700 clamp(.8rem, 3.6vw, .95rem) system-ui !important;
          border-radius: 12px;
          text-align: center;
          background: #f5c65f !important;
          border: 1px solid rgba(250, 221, 166, .45) !important;
          color: #171c2d !important;
          box-shadow: none !important;
        }
        #railControls button[hidden] { display: none; }
        #railControls select {
          background: #225048 !important;
          color: #e1fff4 !important;
          font-size: 1rem !important;
        }
        #railControls :disabled {
          background: #182337 !important;
          border-color: #28364a !important;
          color: #99a9c2 !important;
        }
        #railControls :focus-visible { outline: 3px solid #fff; }
        @media (max-height: 540px) and (orientation: landscape) {
          #railControls { bottom: calc(env(safe-area-inset-bottom, 0px) + 4px) !important; }
        }
        #quickActions {
          position: static !important;
        }
        #quickActions .quick-action {
          position: fixed !important;
          bottom: calc(env(safe-area-inset-bottom, 0px) + clamp(1.2rem, 7vh, 2.2rem) + clamp(2.8rem, 8vh, 3.4rem)) !important;
        }
        #quickActions .quick-action[data-action="gift"] {
          right: calc(0.75rem + env(safe-area-inset-right, 0px)) !important;
        }
        #status {
          display: block !important;
          opacity: 1;
          pointer-events: none;
          width: max-content;
          max-width: min(90vw, 30rem);
          text-align: center;
          background: linear-gradient(
            145deg,
            rgba(8, 18, 40, 0.96),
            rgba(15, 23, 42, 0.88)
          ) !important;
          border: 1px solid rgba(56, 189, 248, 0.52) !important;
          box-shadow:
            0 12px 28px rgba(2, 6, 23, 0.55),
            inset 0 0 0 1px rgba(148, 163, 184, 0.22) !important;
          font-size: clamp(0.82rem, 2.6vw, 1rem) !important;
          letter-spacing: 0.03em !important;
          text-transform: uppercase;
        }
        .seat-badge-avatar {
          width: 2.3rem !important;
          height: 2.3rem !important;
        }
        .seat-badge-core {
          width: 1.95rem !important;
          height: 1.95rem !important;
          font-size: 0.86rem !important;
        }
        .seat-badge.is-self .seat-badge-avatar,
        .seat-badge.is-self .seat-badge-core {
          transform: none !important;
        }
        .seat-badge-name {
          font-size: 0.69rem !important;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          max-width: min(96px, 27vw);
        }
        @media (orientation: portrait) {
          #configButton {
            left: calc(0.1rem + env(safe-area-inset-left, 0px)) !important;
          }
          #railControls {
            bottom: calc(
              env(safe-area-inset-bottom, 0px) + clamp(1.2rem, 7vh, 2.2rem) +
                clamp(2.8rem, 8vh, 3.4rem) + 3.1rem
            ) !important;
          }
        }
        #winnerOverlay {
          position: fixed;
          inset: 0;
          z-index: 20;
          display: none;
          align-items: center;
          justify-content: center;
          background: rgba(2, 6, 23, 0.7);
          backdrop-filter: blur(6px);
          padding: 1rem;
        }
        #winnerOverlay.active { display: flex; }
        .winner-card {
          width: min(92vw, 360px);
          border-radius: 22px;
          padding: 1.1rem 1rem 1rem;
          border: 1px solid rgba(148, 163, 184, 0.4);
          background: linear-gradient(180deg, rgba(15, 23, 42, 0.96), rgba(15, 23, 42, 0.9));
          text-align: center;
          color: #f8fafc;
        }
        #winnerAvatar {
          width: 5.25rem;
          height: 5.25rem;
          margin: 0 auto 0.6rem;
          border-radius: 999px;
          display: grid;
          place-items: center;
          font-size: 2rem;
          font-weight: 800;
          background: linear-gradient(145deg, #22c55e, #38bdf8);
          border: 2px solid rgba(255, 255, 255, 0.55);
          background-size: cover;
          background-position: center;
        }
        #winnerCoinBurst { position: relative; height: 0; }
        .winner-coin {
          position: absolute;
          top: -2.8rem;
          left: 50%;
          transform: translate(-50%, 0) rotate(var(--angle)) translateY(calc(var(--distance) * -1));
          font-size: 0.54rem;
          letter-spacing: 0.06em;
          color: #fde68a;
          text-shadow: 0 0 8px rgba(251, 191, 36, 0.8);
          opacity: 0;
          animation: winner-coin-burst 740ms ease-out var(--delay) forwards;
        }
        @keyframes winner-coin-burst {
          0% { opacity: 0; }
          20% { opacity: 1; }
          100% {
            opacity: 0;
            transform: translate(-50%, 0) rotate(var(--angle)) translateY(calc((var(--distance) + 52px) * -1));
          }
        }
        .winner-actions {
          display: grid;
          gap: 0.6rem;
          margin-top: 0.95rem;
        }
        .winner-actions button { width: 100%; }
      `}</style>
      <div id="topRightActions" aria-label="Top actions">
        <button id="viewToggle" type="button" aria-label="Switch view" title="Switch view" />
        <button id="muteButton" className="top-action" type="button" aria-label="Mute" title="Mute">
          <span className="icon" id="muteIcon" aria-hidden="true">🔊</span>
          <span id="muteLabel" className="visually-hidden">Mute</span>
        </button>
      </div>
      <div id="railControls" role="group" aria-label="Game controls">
        <button id="draw" type="button" disabled>Draw</button>
        <button id="playEndA" type="button" hidden disabled />
        <select id="rackChoice" aria-label="Choose a tile from your hand" disabled>
          <option value="">Your tiles</option>
        </select>
        <button id="playEndB" type="button" hidden disabled />
        <button id="pass" type="button" disabled>Pass</button>
      </div>
      <div id="quickActions" aria-label="Quick actions">
        <button className="quick-action" type="button" data-action="gift">
          <span className="icon" aria-hidden="true">🎁</span>
          <span>Gift</span>
        </button>
      </div>
      <div id="rules">
        <div className="card">
          <h2>Domino Royal — Rules for 2–4 players</h2>
          <ol>
            <li><b>Set:</b> Double-Six (28 tiles, 0–6). Each tile is unique (a,b) with a≤b. No duplicates.</li>
            <li><b>Dealing:</b> 7 tiles per player. The rest form the <i>stock</i> (boneyard).</li>
            <li><b>Opening:</b> The player with the highest double starts. If no double, the highest tile opens.</li>
            <li><b>On the table:</b> Every tile lies flat on the green cloth, touching end-to-end without overlapping. Keep the chain flush as you pivot at the rails so the spacing stays even.</li>
            <li><b>Matching:</b> The touching halves must show the same pip value. Doubles stand upright in place; all other tiles extend the snake in a straight line.</li>
            <li><b>No move?</b> Draw from the face-down stock stack near you (tap the Draw button below it) until you can play. If the stock is empty, pass.</li>
            <li><b>Ending:</b> The winner is the first out. If play is blocked, the lowest pip total wins.</li>
          </ol>
          <div className="row">
            <button id="closeRules">Close</button>
          </div>
        </div>
      </div>
      <div id="giftModal" className="modal-overlay" aria-hidden="true">
        <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="giftTitle">
          <div className="modal-header">
            <h3 id="giftTitle">Send Gift</h3>
            <button className="modal-close" id="giftClose" type="button" aria-label="Close gifts">✕</button>
          </div>
          <div className="gift-players" id="giftPlayers" />
          <div id="giftTiers" />
          <div className="gift-cost">
            <span>Cost:</span>
            <span id="giftCost">0</span>
            <img src="/assets/icons/ezgif-54c96d8a9b9236.webp" alt="TPC" />
          </div>
          <button className="modal-primary" id="giftSend" type="button">Send Gift</button>
          <p className="gift-note">10% charge and the amount of the gift will be deducted from your balance.</p>
        </div>
      </div>
      <div id="winnerOverlay" aria-hidden="true">
        <div className="winner-card" role="dialog" aria-modal="true" aria-labelledby="winnerName">
          <div id="winnerCoinBurst" />
          <div id="winnerAvatar">🏆</div>
          <h3 id="winnerName">Winner</h3>
          <p id="winnerReason">Round complete.</p>
          <div className="winner-actions">
            <button id="winnerPlayAgain" type="button">Play Again</button>
            <button id="winnerReturnLobby" type="button">Return Lobby</button>
          </div>
        </div>
      </div>
    </div>
  );
}
