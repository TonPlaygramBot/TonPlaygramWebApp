import { useState } from 'react';
import { BOT_USERNAME } from '../utils/constants.js';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Gift, RefreshCw, UserPlus, Users } from 'lucide-react';
import useLaunchStatus from '../hooks/useLaunchStatus.js';
import { REWARDS, welcomeRequest } from '../utils/launchApi.js';
import '../styles/launch.css';

const labels = { closed: 'Not open yet', scheduled: 'Scheduled', open: 'Open', ended: 'Ended' };
const problems = {
  account_mismatch: 'Your account changed. Sign in again to check your rewards.',
  account_not_found: 'Finish setting up your account, then check again.',
  sign_in: 'Sign in again to verify your rewards.',
  rate_limit: 'Please wait a moment before checking again.',
  not_eligible: 'Your account is not eligible for this reward.',
  campaign_closed: 'This campaign is closed.'
};
const when = date => new Date(date).toLocaleString(undefined, {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
});
const amount = n => n.toLocaleString('en-US') + ' TPG';

function Invite({ code }) {
  const [status, setStatus] = useState('');
  if (typeof code !== 'string' || !/^w_[A-Za-z0-9_-]{24}$/.test(code)) return <small>Locked</small>;
  const url = 'https://t.me/' + BOT_USERNAME + '?start=' + code;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Copied');
    } catch {
      setStatus('Select the link below to copy it');
    }
  }
  return (
    <div className="launch-invite">
      <a className="launch-action" href={'https://t.me/share/url?url=' + encodeURIComponent(url)}
        target="_blank" rel="noopener noreferrer">Invite</a>
      <button type="button" className="launch-retry" onClick={copy}>Copy link</button>
      {status && <small role="status">{status}</small>}
      {status && status !== 'Copied' && <input aria-label="Your invitation link" readOnly value={url} onFocus={event => event.target.select()} />}
    </div>
  );
}

export default function WelcomeAirdropPreview({ compact = false }) {
  const { data, loading, error, received, pending, uncertain, claim, refresh } = useLaunchStatus(welcomeRequest);
  const open = data?.status === 'open';
  const verified = open && !!data.accountId;
  const complete = data && REWARDS.filter(key => data[key] === 'claimed').length;
  return (
    <section id={compact ? undefined : 'airdrop'} tabIndex={compact ? undefined : -1}
      className="hub-section app-theme-panel launch-airdrop" aria-label="Welcome Bonus" aria-busy={!!(loading || pending)}>
      <div className="hub-section-title">
        <Gift size={20} aria-hidden="true" />
        <div>
          <h2>Welcome Bonus</h2>
          <p><strong>{loading ? 'Checking…' : labels[data?.status] || 'Unavailable'}</strong></p>
        </div>
      </div>
      {error && (
        <div role="alert">
          <p>{problems[error] || (uncertain ? 'We could not confirm this claim. Check your balance and refresh before trying again.' : 'Could not check the airdrop. Check your connection and try again.')}</p>
          {['account_mismatch', 'account_not_found', 'sign_in'].includes(error) && <Link className="launch-action" to="/#account">Account settings</Link>}
          <button type="button" className="launch-retry" onClick={refresh}><RefreshCw size={14} /> Check again</button>
        </div>
      )}
      {data && (
        <>
          <p>{complete === 2 ? 'Both rewards collected.' : data.status === 'ended' ? 'This campaign has finished.' :
            <>Up to <strong>{amount(data.signupTPG + data.referralTPG)}</strong> in two in-app rewards.</>}</p>
          {data.status === 'scheduled' && <p>Opens <time dateTime={data.startsAt}>{when(data.startsAt)}</time></p>}
          {open && <p>Closes <time dateTime={data.endsAt}>{when(data.endsAt)}</time></p>}
          {!compact && (
            <>
              <p className="launch-note">Join during the campaign to claim your sign-up reward. No payment or wallet connection required.</p>
              <p className="launch-note">For the invite bonus, a new friend must join through your link. Both of you need to claim the sign-up reward before the campaign ends.</p>
              {verified && <progress aria-label="Rewards collected" value={complete} max="2" />}
              <ol className="launch-list">
                {REWARDS.map((key, i) => {
                  const Icon = i ? Users : UserPlus;
                  const state = data[key];
                  return (
                    <li key={key}>
                      <Icon size={18} aria-hidden />
                      <div>
                        <strong>{i ? 'Invite one new friend' : 'Create your account'}</strong>
                        <small>{amount(data[key + 'TPG'])}</small>
                      </div>
                      {state === 'claimed' ? <span className="launch-done"><CheckCircle2 size={14} /> Claimed</span> :
                        verified && state === 'ready' ?
                          <button type="button" className="launch-action" aria-label={'Claim ' + (i ? 'invite' : 'sign-up') + ' reward'}
                            disabled={!!pending} onClick={() => claim(key)}>{pending === key ? 'Claiming…' : 'Claim'}</button> :
                          verified && i === 1 && state === 'locked' && data.signup === 'claimed' ?
                            <Invite key={data.accountId} code={data.referralCode} /> :
                            <small>{state === 'ineligible' ? 'Ineligible' : 'Locked'}</small>}
                    </li>
                  );
                })}
              </ol>
              {open && !verified && <Link to="/#account" className="launch-action">Sign in to check eligibility <ArrowRight size={16} /></Link>}
              {verified && data.signup === 'ineligible' && <p>This account does not qualify for the welcome campaign.</p>}
              {received && <p role="status">Confirmed · {amount(data[received + 'TPG'])} claimed. <Link to="/wallet">View wallet</Link></p>}
              {data.status !== 'ended' && <button type="button" className="launch-retry" disabled={!!pending} onClick={refresh}><RefreshCw size={14} /> Refresh status</button>}
            </>
          )}
        </>
      )}
      {compact ? (
        <nav className="hub-jump-links" aria-label="Welcome Bonus details">
          <Link to="/earn#airdrop">{verified && complete < 2 ? 'Check my rewards' : 'See campaign details'}</Link>
        </nav>
      ) : (
        <nav className="hub-jump-links" aria-label="Explore Earn">
          <Link to="#mining">Mining</Link>
          <Link to="#tasks">Tasks</Link>
        </nav>
      )}
    </section>
  );
}
