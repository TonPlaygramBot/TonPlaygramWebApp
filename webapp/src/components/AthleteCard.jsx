import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Award, Check, Copy, LockKeyhole, RotateCcw, Share2, Star, Trophy } from 'lucide-react';
import { getGameThumbnail } from '../config/gameAssets.js';
import { athleteActivity, athleteRecords, inviteText, podium, recordActivity, rematchInvitation } from './athleteProfile.js';
import './athleteCard.css';

function SharePreview({ text, onClose }) {
  const [message, setMessage] = useState('');
  const preview = useRef(null);

  async function share(copy) {
    setMessage('');
    try {
      if (copy) {
        await navigator.clipboard.writeText(text);
        setMessage('Copied');
      } else {
        await navigator.share({ text });
        setMessage('Shared');
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      preview.current?.select();
      setMessage('Select the text above and copy it manually.');
    }
  }

  return (
    <div className="athlete-preview">
      <label>Share preview
        <textarea ref={preview} rows={4} value={text} readOnly autoFocus onFocus={event => event.target.select()} />
      </label>
      <div className="athlete-actions">
        {typeof navigator.share === 'function' && (
          <button type="button" onClick={() => share(false)}><Share2 size={16} aria-hidden />Share</button>
        )}
        <button type="button" onClick={() => share(true)}><Copy size={16} aria-hidden />Copy</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}

function Profile({ favourites, scope, onPlay }) {
  const { search } = useLocation();
  const invitation = rematchInvitation(search);
  const [activity, setActivity] = useState(() => athleteActivity(scope));
  const opened = useRef(false);
  const [preview, setPreview] = useState('');
  const { records, badges } = useMemo(() => athleteRecords(scope), [scope]);
  const top = podium(favourites);
  const card = [
    'My TonPlayGram athlete card',
    top.length && top.map(game => game.name).join(' · '),
    ...records,
    badges.join(' · ')
  ].filter(Boolean).join('\n');

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    setActivity(recordActivity(scope));
  }, [scope]);

  function accept() {
    setActivity(recordActivity(scope, invitation.code));
    onPlay(invitation.game.slug);
  }

  return (
    <section className="athlete-card" aria-label="Athlete card">
      {invitation && (
        <div className="athlete-invitation">
          <strong>Rematch invitation · {invitation.game.name}</strong>
          <p>Open the lobby to choose a mode together. A seat is not reserved.</p>
          {activity.recent.includes(invitation.code)
            ? <button type="button" onClick={() => onPlay(invitation.game.slug)}>Reopen lobby</button>
            : <button type="button" onClick={accept}><Check size={16} aria-hidden />Accept and open lobby</button>}
        </div>
      )}
      <header>
        <h3><Star size={17} aria-hidden />Top favourites</h3>
        <span><LockKeyhole size={13} aria-hidden />Private</span>
      </header>
      {top.length > 0 && (
        <ol>
          {top.map(game => (
            <li key={game.slug}>
              <button type="button" className="athlete-play" aria-label={'Play ' + game.name}
                onClick={() => onPlay(game.slug)}>
                <img src={getGameThumbnail(game.slug) || game.image} alt="" width="44" height="44" />
                {game.name}
              </button>
              {game.multiplayer !== false && (
                <button type="button" aria-label={'Invite to a rematch in ' + game.name}
                  onClick={() => setPreview(inviteText(game))}>
                  <RotateCcw aria-hidden size={14} />Rematch
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {top.length < 3 && <p>Star games in the lobby to show your three latest favourites here.</p>}

      <h3><Trophy size={17} aria-hidden />Records and badges</h3>
      {records.length
        ? <ul>{records.map(record => <li key={record}>{record}</li>)}</ul>
        : <p>Finish free practice, a Pool Royale tournament or a Tirana 27 mission to post a record.</p>}
      {badges.length > 0 && (
        <div className="athlete-badges">
          {badges.map(name => <span key={name}><Award size={15} aria-hidden />{name}</span>)}
        </div>
      )}

      {preview
        ? <SharePreview key={preview} text={preview} onClose={() => setPreview('')} />
        : (top.length > 0 || records.length > 0) && (
          <button type="button" onClick={() => setPreview(card)}>
            <Share2 size={16} aria-hidden />Preview card to share
          </button>
        )}
      {scope && <p className="athlete-activity">
        On this device · {activity.views} profile {activity.views === 1 ? 'open' : 'opens'} · {activity.accepted} {activity.accepted === 1 ? 'invite' : 'invites'} accepted
      </p>}
    </section>
  );
}

export default function AthleteCard(props) {
  // Reset all transient text, including an open share preview, on account switch.
  return <Profile key={props.scope} {...props} />;
}
