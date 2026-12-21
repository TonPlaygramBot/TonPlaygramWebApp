import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Coins, Gamepad2, ListChecks, Pickaxe } from 'lucide-react';
import WelcomeAirdropPreview from '../components/WelcomeAirdropPreview.jsx';
import { getTelegramId } from '../utils/telegram.js';
import { BOT_USERNAME } from '../utils/constants.js';
import Mining from './Mining.jsx';
import Tasks from './Tasks.jsx';
import { ARENA_JACKPOT_ENABLED, ARENA_JACKPOT_PATH } from '../config/arenaJackpotRelease.js';
import '../styles/launch.css';

function telegramUser() {
  try { return window.Telegram?.WebApp?.initData ? getTelegramId() : null; } catch { return null; }
}

export default function Earn() {
  const location = useLocation();
  const [telegramId, setTelegramId] = useState(telegramUser);
  useEffect(() => {
    const update = () => setTelegramId(telegramUser());
    window.addEventListener('telegramAuthUpdated', update);
    return () => window.removeEventListener('telegramAuthUpdated', update);
  }, []);
  useEffect(() => {
    if (!['#airdrop', '#mining', '#tasks'].includes(location.hash)
      && !(ARENA_JACKPOT_ENABLED && location.hash === '#arcade')) return;
    const section = document.getElementById(location.hash.slice(1));
    section?.focus?.({ preventScroll: true });
    section?.scrollIntoView?.({ block: 'start' });
  }, [location.hash, location.key, telegramId]);
  return (
    <main className="hub-page earn-page app-theme-page">
      <header className="hub-hero">
        <span className="hub-kicker"><Coins size={15} /> Rewards centre</span>
        <h1>Earn</h1>
        <p>Mine TPG and complete rewarding tasks from one organised place.</p>
        <nav className="hub-jump-links" aria-label="Earn sections">
          <Link to="#airdrop">Welcome Bonus</Link>
          <Link to="#mining"><Pickaxe size={16} /> Mining</Link>
          <Link to="#tasks"><ListChecks size={16} /> Tasks</Link>
          {ARENA_JACKPOT_ENABLED && <Link to="#arcade"><Gamepad2 size={16} /> Arcade</Link>}
        </nav>
      </header>
      <WelcomeAirdropPreview />
      <section id="mining" tabIndex={-1} className="hub-section">
        <div className="hub-section-title"><Pickaxe /><div><h2>Mining</h2><p>Start cycles and review rewards.</p></div></div>
        {telegramId ? <Mining key={telegramId} /> : <TelegramAccess />}
      </section>
      <section id="tasks" tabIndex={-1} className="hub-section">
        <div className="hub-section-title"><ListChecks /><div><h2>Tasks</h2><p>Check in and complete quests.</p></div></div>
        {telegramId ? <Tasks key={telegramId} /> : <TelegramAccess />}
      </section>
      {ARENA_JACKPOT_ENABLED && (
        <section id="arcade" tabIndex={-1} className="hub-section" aria-labelledby="arena-arcade-title">
          <div className="hub-section-title">
            <Gamepad2 aria-hidden="true" />
            <div>
              <h2 id="arena-arcade-title">Arena Jackpot</h2>
              <p>Free 3D arcade with TonPlayGram game symbols and a Bowling bonus.</p>
            </div>
          </div>
          <p>Game points only. No TPG, cash prizes, purchases or wagers.</p>
          <Link className="launch-action" to={ARENA_JACKPOT_PATH}>Play Arena Jackpot</Link>
        </section>
      )}
    </main>
  );
}

function TelegramAccess() {
  return <a className="launch-action" href={'https://t.me/' + BOT_USERNAME + '?startapp=earn'} target="_blank" rel="noopener noreferrer">Continue in Telegram</a>;
}
