import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Download, Gamepad2, Gift, Wallet, UserRound } from 'lucide-react';
import ProjectAchievementsCard from '../components/ProjectAchievementsCard.jsx';
import HomeGamesCard from '../components/HomeGamesCard.jsx';
import useAppDownload from '../hooks/useAppDownload.js';
import { AppDownloadPanel } from '../components/PwaDownloadFrame.jsx';
import ThemePicker from '../components/ThemePicker.jsx';
import HomeIntroduction from '../components/HomeIntroduction.jsx';
import WelcomeAirdropPreview from '../components/WelcomeAirdropPreview.jsx';
import HomePresaleStatus from '../components/HomePresaleStatus.jsx';
import PlatformHelpAgentCard from '../components/PlatformHelpAgentCard.jsx';
import SocialChannels from '../components/SocialChannels.jsx';
import { ping, getProfile, fetchTelegramInfo } from '../utils/api.js';
import { getAvatarUrl, saveAvatar, loadAvatar } from '../utils/avatarUtils.js';
import TonConnectButton from '../components/TonConnectButton.jsx';
import LinkGoogleButton from '../components/LinkGoogleButton.jsx';
import useTokenBalances from '../hooks/useTokenBalances.js';
import useWalletUsdValue from '../hooks/useWalletUsdValue.js';
import { getTelegramPhotoUrl } from '../utils/telegram.js';
import { loadGoogleCredential, loadGoogleProfile } from '../utils/google.js';
import { BOT_USERNAME } from '../utils/constants.js';
import '../styles/launch.css';

const format = (value, decimals = 2) => value.toLocaleString(undefined, { maximumFractionDigits: decimals });

function ProfilePicture({ telegramId }) {
  const [photo, setPhoto] = useState(loadAvatar);
  useEffect(() => {
    let active = true;
    async function refresh() {
      let url = loadAvatar();
      if (!url && telegramId) {
        const profile = await getProfile(telegramId).catch(() => null);
        if (!active) return;
        url = profile?.photo;
        if (url) saveAvatar(url);
        else url = (await fetchTelegramInfo(telegramId).catch(() => null))?.photoUrl || getTelegramPhotoUrl();
      }
      if (active) setPhoto(url || loadGoogleProfile()?.photo);
    }
    refresh();
    window.addEventListener('profilePhotoUpdated', refresh);
    return () => {
      active = false;
      window.removeEventListener('profilePhotoUpdated', refresh);
    };
  }, [telegramId]);
  return photo ? <img src={getAvatarUrl(photo)} alt="" onError={() => setPhoto(null)} /> : <UserRound size={18} />;
}

export default function Home() {
  const location = useLocation();
  const appDownload = useAppDownload();
  const [status, setStatus] = useState('Checking connection…');
  const [authError, setAuthError] = useState(null);
  const {
    tpcBalance, tpcBalanceStatus, refreshTpcBalance, telegramId,
    tonBalance, connectedWalletAddress, walletAddress, externalBalanceStatus,
    externalBalanceError, refreshExternalBalances
  } = useTokenBalances();
  const usdValue = useWalletUsdValue(tonBalance);
  const hasGoogle = Boolean(loadGoogleCredential());
  const hasTelegram = Boolean(telegramId && window.Telegram?.WebApp?.initData);
  const signedIn = hasGoogle || hasTelegram;
  useEffect(() => {
    if (location.hash !== '#account') return;
    const section = document.getElementById('account');
    section?.focus({ preventScroll: true });
    section?.scrollIntoView?.({ block: 'start' });
  }, [location.hash, location.key]);

  useEffect(() => {
    let active = true;
    function check() {
      ping().then(message => {
        if (active) setStatus(message ? 'Service online' : 'Connection unavailable');
      }).catch(() => { if (active) setStatus('Connection unavailable'); });
    }
    check();
    window.addEventListener('online', check);
    return () => {
      active = false;
      window.removeEventListener('online', check);
    };
  }, []);

  return (
    <div className="home-page app-theme-page space-y-4">
      <ThemePicker />
      <header className="launch-card launch-home">
        <div className="launch-brand">
          <img src="/assets/icons/file_00000000efd081f78539cff614489f91.png" width="70" height="70" alt="" />
          <div><h1>TonPlayGram</h1><p>Play games. Earn in-app TPG.</p></div>
        </div>
        <nav className="launch-shortcuts" aria-label="Quick actions">
          <Link to="/games"><Gamepad2 /> Play</Link>
          <Link to="/earn"><Gift /> Earn</Link>
          <Link to="/wallet"><Wallet /> Wallet</Link>
          <Link to="/#app-download"><Download /> Get app</Link>
        </nav>
        <div className="launch-account-line">
          <Link to="/#account" className="launch-profile" aria-label="Account and sign-in options"><ProfilePicture telegramId={telegramId} /></Link>
          {tpcBalanceStatus === 'idle' ? <Link to="/#account">Sign in for your balance</Link> :
            tpcBalanceStatus === 'error' ? <button type="button" onClick={refreshTpcBalance}>Retry balance</button> :
              <Link to="/wallet">{tpcBalance == null ? 'Checking…' : format(tpcBalance) + ' TPG'}</Link>}
          <Link to="/wallet?mode=send"><ArrowUpRight size={15} /> Send</Link>
          <Link to="/wallet?mode=receive"><ArrowDownLeft size={15} /> Receive</Link>
        </div>
      </header>
      <HomeGamesCard downloadStatus={appDownload.status} />
      <div className="launch-pair">
        <WelcomeAirdropPreview compact />
        <HomePresaleStatus />
      </div>
      <section id="account" tabIndex={-1} className="launch-card">
        <header><span className="launch-icon"><UserRound size={19} /></span><h2>My account</h2></header>
        <p>{signedIn ? 'Signed in with ' + [hasTelegram && 'Telegram', hasGoogle && 'Google'].filter(Boolean).join(' and ') + '.' : 'Sign in to check your rewards and keep your progress across devices.'}</p>
        <div className="launch-signin">
          <a className="launch-action" href={'https://t.me/' + BOT_USERNAME + '?startapp=account'} target="_blank" rel="noopener noreferrer">
            {hasTelegram ? 'Reopen in Telegram' : 'Continue with Telegram'}
          </a>
          {!hasGoogle && import.meta.env.VITE_GOOGLE_CLIENT_ID &&
            <LinkGoogleButton telegramId={hasTelegram ? telegramId : null} onError={setAuthError} label={hasTelegram ? 'Link Google' : 'Continue with Google'} />}
        </div>
        {authError && !hasGoogle && <p role="alert">{authError.message}</p>}
        <div className="launch-links">
          <Link to="/profile">Profile</Link>
          <Link to="/earn#airdrop">Check airdrop</Link>
          {hasTelegram && <Link to="/referral">My invites</Link>}
        </div>
        <h3>External wallet</h3>
        <p>Use TON Connect to manage your GRAM wallet. Your in-app TPG balance is separate.</p>
        {walletAddress && (
          <>
            <p><strong>{connectedWalletAddress ? 'Connected wallet' : 'Saved address · Disconnected'}</strong></p>
            <code className="break-all text-xs">{walletAddress}</code>
            <p>{externalBalanceStatus === 'loading' ? 'Checking balance…' :
              tonBalance != null && <strong>{format(tonBalance, 4)} GRAM {usdValue != null && ' · ≈ $' + format(usdValue)}</strong>}</p>
            {externalBalanceError && <button type="button" className="launch-retry" onClick={refreshExternalBalances}>{externalBalanceError} Retry</button>}
          </>
        )}
        <TonConnectButton />
      </section>
      <AppDownloadPanel app={appDownload} />
      <SocialChannels />
      <details className="launch-more">
        <summary>About TonPlayGram, games &amp; milestones</summary>
        <HomeIntroduction />
        <ProjectAchievementsCard />
      </details>
      <a href="/social-app/install" className="flex items-center justify-between gap-3 rounded-2xl border border-teal-300/30 bg-slate-900 p-5 text-left">
        <div><h2 className="text-lg font-bold text-teal-200">Get TonPlayGram Social</h2><p className="mt-1 text-sm text-slate-300">Chats and friends in a dedicated social app.</p></div>
        <span className="text-teal-200" aria-hidden="true">↗</span>
      </a>
      <PlatformHelpAgentCard />
      <p className="text-center text-xs text-subtext">{status}</p>
    </div>
  );
}
