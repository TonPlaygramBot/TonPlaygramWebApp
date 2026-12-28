import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { socket } from '../utils/socket.js';
import { resumeFriendSeat } from '../utils/friendsTable.js';
import games from '../config/gamesCatalog.js';

const errors = {
  sign_in: 'Sign in to play with friends.',
  leave_first: 'Leave your current group before joining this one.',
  expired: 'This invitation has expired.',
  full: 'All four places are taken.',
  in_play: 'Finish the match or leave the current table first.',
  unavailable: 'Group size or host changed. Choose again.',
  busy: 'Please try again shortly.',
};
const gameFor = slug => games.find(game => game.slug === slug);
export default function FriendsTable({packRequired}) {
  const { search } = useLocation();
  const invite = new URLSearchParams(search).get('crew');
  const [group, show] = useState();
  const [message, note] = useState('');
  const [busy, pending] = useState(false);
  const locked = useRef(false);
  const generation = useRef(0);
  const request = useCallback((action, game, tableId) => {
    if (locked.current && (action === 'read' || locked.current !== 'read')) return;
    const version = ++generation.current;
    locked.current = action;
    if (action !== 'read') { pending(true); note(''); }
    if (!socket.connected) socket.connect();
    socket.timeout(7000).emit('friends:table', { action, game, tableId, code: invite }, (err, data) => {
      if (version !== generation.current) return;
      locked.current = false;
      pending(false);
      if (err || !data || data.error) {
        if (data?.error === 'sign_in') show(undefined);
        note(errors[data?.error] || 'Could not reach the group. Check your connection.');
        return;
      }
      show(data.group);
      if (action !== 'read' || !data.group) note('');
    });
  }, [invite]);

  useEffect(() => {
    pending(false);
    request('read');
    const poll = setInterval(() => {
      if (!document.hidden && socket.connected) request('read');
    }, 5000);
    return () => { generation.current++; locked.current = false; clearInterval(poll); };
  }, [request]);

  const url = group && window.location.origin + '/games?crew=' + group.code;
  const game = gameFor(group?.game);
  const resume = resumeFriendSeat(group);
  const target = resume || (game && game.route + '?' + new URLSearchParams({mode:'online',tableId:group.tableId}));
  const entry = packRequired && game?.offlinePack !== false
    ? '/?returnTo=' + encodeURIComponent(target) + '#app-download' : target;
  const invited = invite && invite !== group?.code && /^[a-f0-9]{32}$/.test(invite);

  async function copy(event) {
    const field = event.currentTarget.previousElementSibling;
    try { await navigator.clipboard.writeText(url); note('Invitation copied.'); }
    catch { field.select(); note('Select and copy the invitation above.'); }
  }
  return <section className="friends-table">
    <strong>Private group {group && '· ' + group.count + ' / 4'}</strong>
    {group ? <>
      <p>{group.matches} matches started · {group.host ? 'You host' : 'Waiting for the host’s choice'}</p>
      <div><input aria-label="Group invitation" value={url} readOnly /><button onClick={copy}>Copy link</button></div>
      {group.count === 1 && <p>Invite a friend for Air Hockey or Pool. Up to four can play Ludo.</p>}
      {group.host && !group.occupied && <div>{group.games.map(slug =>
        <button key={slug} disabled={busy} onClick={()=>request('choose',slug)}>
          {slug === group.game ? 'New round · ' : ''}{gameFor(slug)?.name}
        </button>)}</div>}
      {group.started && group.host && <button disabled={busy} onClick={()=>request('next',undefined,group.tableId)}>Plan next round</button>}
      {group.started && !resume && <p>Current match in progress. Resume on the original tab if your seat is still active.</p>}
      {game && (!group.started || resume) && <>
        <Link to={entry}>{group.resume ? 'Resume seat' : 'Open lobby'} · {game.name}</Link>
        {!resume && <p>Choose matching settings and confirm your stake individually in the game. Joining the group costs nothing.</p>}
      </>}
      {invited && <p>Leave this group to use the new invitation.</p>}
      <button disabled={busy} onClick={()=>request('leave')}>Leave group</button>
    </> : group === null ? <>
      <p>Keep the same group across matches. The private link expires after two hours of inactivity.</p>
      <button disabled={busy} onClick={()=>request(invited ? 'join' : 'create')}>{invited ? 'Join group' : 'Create group'}</button>
    </> : !message && <p>Checking your group…</p>}
    {message && <p role="status">{message}</p>}
    {group === undefined && message && <button disabled={busy} onClick={()=>request('read')}>Retry</button>}
  </section>;
}
