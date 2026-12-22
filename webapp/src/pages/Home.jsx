import { useEffect, useState } from 'react';

import ProjectAchievementsCard from '../components/ProjectAchievementsCard.jsx';
import HomeGamesCard from '../components/HomeGamesCard.jsx';
import useAppDownload from '../hooks/useAppDownload.js';
import { AppDownloadPanel } from '../components/PwaDownloadFrame.jsx';
import AndroidLauncherDownload from '../components/AndroidLauncherDownload.jsx';
import ThemePicker from '../components/ThemePicker.jsx';
import HomeIntroduction from '../components/HomeIntroduction.jsx';
import WelcomeAirdropPreview from '../components/WelcomeAirdropPreview.jsx';
import HomePresaleStatus from '../components/HomePresaleStatus.jsx';
import PlatformHelpAgentCard from '../components/PlatformHelpAgentCard.jsx';

import { FaArrowUp, FaArrowDown, FaWallet } from 'react-icons/fa';
import { IoLogoTiktok } from 'react-icons/io5';
import { RiTelegramFill } from 'react-icons/ri';
import {
  BrainCircuit,
  CheckCircle2,
  Heart,
  Rocket,
  Sparkles,
  Users
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { ping, getProfile, fetchTelegramInfo } from '../utils/api.js';
import { getAvatarUrl, saveAvatar, loadAvatar } from '../utils/avatarUtils.js';
import TonConnectButton from '../components/TonConnectButton.jsx';
import LinkGoogleButton from '../components/LinkGoogleButton.jsx';
import useTokenBalances from '../hooks/useTokenBalances.js';
import useWalletUsdValue from '../hooks/useWalletUsdValue.js';
import { getTelegramPhotoUrl } from '../utils/telegram.js';
import { loadGoogleCredential, loadGoogleProfile } from '../utils/google.js';
import { BOT_USERNAME } from '../utils/constants.js';

const xIcon = (
  <img
    src="/assets/icons/new-twitter-x-logo-twitter-icon-x-social-media-icon-free-png.webp"
    alt="X"
    className="w-6 h-6"
  />
);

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
  return photo ? (
    <div className="relative">
      <img
        src={getAvatarUrl(photo)}
        alt="profile"
        className="w-36 h-36 hexagon border-4 border-brand-gold -mt-[20%] mb-3 object-cover"
        onError={() => setPhoto(null)}
      />
    </div>
  ) : null;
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
      <AndroidLauncherDownload showPending />
      <HomeIntroduction />
      <HomeGamesCard downloadStatus={appDownload.status} />
      <HomePresaleStatus />
      <WelcomeAirdropPreview compact />
      <div id="account" tabIndex={-1} className="flex flex-col items-center scroll-mt-4">
        <ProfilePicture telegramId={telegramId} />
        <section className="mt-2 w-full rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] px-4 py-4 text-center" aria-labelledby="gram-wallet-title">
          <p id="gram-wallet-title" className="text-xs font-bold uppercase tracking-[0.22em] text-sky-300">
            Gram Wallet
          </p>
          <p className="mt-1 text-xs text-subtext">
            Connect securely with the official TON Connect experience.
          </p>
          {walletAddress ? (
            <div className="mt-3 flex flex-col items-center gap-2">
              {connectedWalletAddress ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-green-400/30 bg-green-400/10 px-3 py-1 text-xs font-bold text-green-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Wallet connected
                </span>
              ) : (
                <span className="text-xs text-subtext">Saved address · Disconnected</span>
              )}
              <span className="max-w-full truncate font-mono text-[11px] text-sky-100" aria-label={`Wallet address ${walletAddress}`}>
                {walletAddress}
              </span>
              <TonConnectButton small className="flex justify-center" />
            </div>
          ) : (
            <TonConnectButton className="flex justify-center" />
          )}
        </section>
        {walletAddress && (
          <div className="mt-2 text-center">
            <p className="text-xs text-subtext">GRAM balance</p>
            <p className="text-lg font-semibold text-white">
              {externalBalanceStatus === 'loading'
                ? 'Fetching balance…'
                : `${formatValue(tonBalance ?? '—', 4)} GRAM`}
            </p>
            {externalBalanceError && (
              <button type="button" onClick={refreshExternalBalances} className="mt-1 text-xs font-semibold text-sky-300 underline underline-offset-2">
                {externalBalanceError} Tap to retry
              </button>
            )}
          </div>
        )}
        <div className="w-full rounded-xl border border-border bg-surface/60 p-3 mb-2 space-y-2">
          <p className="text-xs text-subtext">
            {signedIn ? 'Signed in with ' + [hasTelegram && 'Telegram', hasGoogle && 'Google'].filter(Boolean).join(' and ') + '.' : 'Sign in to check your rewards and keep your progress across devices.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              className="px-3 py-2 rounded-lg bg-[#229ED9] text-white text-sm font-semibold"
              href={'https://t.me/' + BOT_USERNAME + '?startapp=account'}
              target="_blank"
              rel="noopener noreferrer"
            >
              {hasTelegram ? 'Reopen in Telegram' : 'Continue with Telegram'}
            </a>
            {!hasGoogle && import.meta.env.VITE_GOOGLE_CLIENT_ID && (
              <LinkGoogleButton
                telegramId={hasTelegram ? telegramId : null}
                onError={setAuthError}
                label={hasTelegram ? 'Link Google' : 'Continue with Google'}
              />
            )}
          </div>
          {authError && !hasGoogle && <p role="alert">{authError.message}</p>}
          <nav className="hub-jump-links" aria-label="My account">
            <Link to="/profile">Profile</Link>
            <Link to="/earn#airdrop">Check airdrop</Link>
            {hasTelegram && <Link to="/referral">My invites</Link>}
          </nav>
        </div>

        {walletAddress && usdValue != null && (
          <div className="roll-result text-white text-xl" aria-label="GRAM balance USD estimate">
            {'GRAM only · ≈ $' + formatValue(usdValue, 2)}
          </div>
        )}

        <div className="w-full mt-2 space-y-4">
          <div className="relative bg-surface border border-border rounded-xl p-4 flex items-center justify-around overflow-hidden wide-card">
            <img
              src="/assets/icons/snakes_and_ladders.webp"
              className="background-behind-board object-cover"
              alt=""
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="flex-1 flex items-center justify-center space-x-1">
              <img src="/assets/icons/GRAM.svg" alt="GRAM" className="w-8 h-8" />
              <span className="text-base">
                {formatValue(tonBalance ?? '—')}
              </span>
            </div>
            <div className="flex-1 flex items-center justify-center space-x-1">
              <img
                src="/assets/icons/file_00000000362481f7978631c42572193f.png"
                alt="TPG"
                className="w-8 h-8"
              />
              <span className="text-base">
                TPG external unavailable
              </span>
            </div>
          </div>

          <div className="relative">
            <div className="relative bg-surface border border-border rounded-xl p-4 pt-6 space-y-2 overflow-hidden wide-card">
              <div className="flex items-center justify-center space-x-1 mb-1">
                <FaWallet className="text-primary" />
                <span className="text-lg font-bold text-white">Wallet</span>
              </div>
              <img
                src="/assets/icons/snakes_and_ladders.webp"
                className="background-behind-board object-cover"
                alt=""
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />

              <p className="text-center text-xs text-yellow-400">
                Only to send and receive TPG coins
              </p>

              <div className="flex items-start justify-between">
                <Link
                  to="/wallet?mode=send"
                  className="flex items-center space-x-1 -ml-1 pt-1"
                >
                  <span
                    className="text-sm text-red-500"
                    style={{ WebkitTextStroke: '1px white' }}
                  >
                    Send
                  </span>
                  <div className="w-9 h-9 rounded-full bg-red-500 border-2 border-white flex items-center justify-center">
                    <FaArrowUp
                      className="text-white w-5 h-5"
                      style={{ stroke: 'black', strokeWidth: '2px' }}
                    />
                  </div>
                </Link>
                <div className="flex flex-col items-center space-y-1">
                  <img
                    src="/assets/icons/file_00000000362481f7978631c42572193f.png"
                    alt="TPG"
                    className="w-[4rem] h-[4rem]"
                  />
                  <span className="text-sm">
                    {tpcBalanceStatus === 'idle' ? (
                      <Link to="/#account">Sign in</Link>
                    ) : tpcBalanceStatus === 'error' ? (
                      <button type="button" onClick={refreshTpcBalance}>Retry balance</button>
                    ) : (
                      <Link to="/wallet">{formatValue(tpcBalance ?? 'Checking…', 2)}</Link>
                    )}
                  </span>
                </div>
                <Link
                  to="/wallet?mode=receive"
                  className="flex items-center space-x-1 -mr-1 pt-1"
                >
                  <div className="w-9 h-9 rounded-full bg-green-500 border-2 border-white flex items-center justify-center">
                    <FaArrowDown
                      className="text-white w-5 h-5"
                      style={{ stroke: 'black', strokeWidth: '2px' }}
                    />
                  </div>
                  <span
                    className="text-sm text-green-500"
                    style={{ WebkitTextStroke: '1px white' }}
                  >
                    Receive
                  </span>
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>

      <ProjectAchievementsCard />

      <p className="text-center text-xs text-subtext">Status: {status}</p>
      <section className="relative mt-5 overflow-hidden rounded-3xl border border-brand-gold/25 bg-gradient-to-b from-surface via-surface/95 to-background px-4 py-6 shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
        <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-brand-gold/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 h-44 w-44 rounded-full bg-primary/10 blur-3xl" />

        <div className="relative">
          <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-brand-gold/30 bg-brand-gold/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-brand-gold">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Building in public
          </div>

          <h2 className="mt-4 text-center text-2xl font-black leading-tight text-white">
            A bold vision,
            <span className="block bg-gradient-to-r from-brand-gold via-yellow-200 to-primary bg-clip-text text-transparent">
              growing every day.
            </span>
          </h2>
          <p className="mx-auto mt-3 max-w-sm text-center text-sm leading-6 text-subtext">
            TonPlaygram is an evolving prototype—your first look at a connected
            crypto-gaming ecosystem. New features, sharper experiences, and
            meaningful improvements are being built continuously.
          </p>

          <div className="mt-5 space-y-3 text-left">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                  <BrainCircuit className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Founder-built. AI-powered.</h3>
                  <p className="mt-1 text-xs leading-5 text-subtext">
                    Designed and developed by one founder, amplified by AI
                    tools, and created with zero external funding—so far.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-gold/25 bg-brand-gold/10 text-brand-gold">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">The next chapter</h3>
                  <p className="mt-1 text-xs leading-5 text-subtext">
                    With the right funding, a dedicated team will elevate the
                    platform for greater performance, scale, and lasting growth.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-brand-gold/20 bg-gradient-to-r from-brand-gold/10 via-white/[0.03] to-primary/10 p-4 text-center">
            <div className="mb-2 flex justify-center gap-2 text-brand-gold">
              <Heart className="h-4 w-4" aria-hidden="true" />
              <Rocket className="h-4 w-4" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold leading-6 text-white">
              Thank you for believing early.
            </p>
            <p className="mt-1 text-xs leading-5 text-subtext">
              Your support and patience are helping shape the future of crypto
              gaming—one milestone at a time.
            </p>
          </div>
        </div>
      </section>
      <div className="flex justify-center space-x-4 mt-4">
        <a
          aria-label="X"
          href="https://x.com/TonPlaygram?t=SyGyXA0H8PdLz7z2kfIWQw&s=09"
          target="_blank"
          rel="noopener noreferrer"
        >
          {xIcon}
        </a>
        <a
          aria-label="Telegram"
          href="https://t.me/TonPlaygram"
          target="_blank"
          rel="noopener noreferrer"
        >
          <RiTelegramFill className="text-sky-400 w-6 h-6" />
        </a>
        <a
          aria-label="TikTok"
          href="https://www.tiktok.com/@tonplaygram?_t=ZS-8xxPL1nbD9U&_r=1"
          target="_blank"
          rel="noopener noreferrer"
        >
          <IoLogoTiktok className="text-pink-500 w-6 h-6" />
        </a>
      </div>
      <a href="/social-app/install" className="flex items-center justify-between gap-3 rounded-2xl border border-teal-300/30 bg-slate-900 p-5 text-left">
        <div><h2 className="text-lg font-bold text-teal-200">Get TonPlayGram Social</h2><p className="mt-1 text-sm text-slate-300">Chats and friends in a dedicated social app.</p></div>
        <span className="text-teal-200" aria-hidden="true">↗</span>
      </a>
      <PlatformHelpAgentCard />
      <AppDownloadPanel app={appDownload} showAndroidLauncher={false} />
    </div>
  );
}

function formatValue(value, decimals = 4) {
  if (typeof value !== 'number') {
    const parsed = parseFloat(value);
    if (isNaN(parsed)) return value;
    return parsed.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}
