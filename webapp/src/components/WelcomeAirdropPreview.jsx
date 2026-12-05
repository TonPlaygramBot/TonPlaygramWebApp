import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { post } from '../utils/api.js';

const INVITE_PREVIEW = import.meta.env.VITE_WELCOME_TELEGRAM_INVITE_PREVIEW === 'true';
const INVITE_URL = /^https:\/\/t\.me\/TonPlaygramBot\?startapp=welcome_w1_[A-Za-z0-9_-]{32}$/;

export default function WelcomeAirdropPreview({ compact=false }) {
  const [invite, setInvite] = useState('');
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);

  async function getTelegramInvite() {
    setPending(true);
    setStatus('');
    try {
      const result = await post('/api/account/welcome-telegram-invite', {});
      if (typeof result.inviteUrl !== 'string' || !INVITE_URL.test(result.inviteUrl)) {
        setStatus(result.error === 'reauthentication_required' ? 'Sign in again to make a Telegram invite.' : 'Telegram invites aren’t available for this account yet.');
        return;
      }
      setInvite(result.inviteUrl);
    } catch {
      setStatus('Couldn’t prepare the invite. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function copyTelegramInvite() {
    try {
      await navigator.clipboard.writeText(invite);
      setStatus('Telegram invite copied.');
    } catch {
      setStatus('Select the invite URL to copy it manually.');
    }
  }

  return (
    <section id={compact?undefined:'airdrop'} className="hub-section app-theme-panel" aria-label="Welcome Bonus">
      <div className="hub-section-title"><Gift size={20} aria-hidden="true" /><div>
        <h2>Welcome Bonus</h2>
        <p><strong>Not open yet.</strong> Bonus claims are not available.</p>
      </div></div>
      {compact?(
        <nav className="hub-jump-links" aria-label="Welcome Bonus details"><Link to="/earn#airdrop">See campaign details</Link></nav>
      ):(
        <>
          <p>Get 5,000 TPG when you sign up. Get another 5,000 TPG when one friend signs up through your invite link. Sending an invite alone doesn’t earn a bonus.</p>
          <p>Rewards are in-app TPG.</p>
          {INVITE_PREVIEW && (
            <div>
              <button type="button" disabled={pending} onClick={getTelegramInvite}>
                {pending ? 'Preparing…' : 'Get a Telegram invite link'}
              </button>
              {invite && (
                <>
                  <input aria-label="Telegram invite link" value={invite} readOnly onFocus={event => event.currentTarget.select()} />
                  <button type="button" onClick={copyTelegramInvite}>Copy invite link</button>
                </>
              )}
              {status && <p role="status">{status}</p>}
            </div>
          )}
          <nav className="hub-jump-links" aria-label="Explore Earn"><a href="#tasks">Explore Tasks</a><a href="#mining">Explore Mining</a></nav>
        </>
      )}
    </section>
  );
}
