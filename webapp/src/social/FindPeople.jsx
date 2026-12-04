import { useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { searchUsers, sendFriendRequest } from '../utils/api.js';

const ids = (...values) => values.filter(value => value != null && value !== '').map(String);
const nameOf = person => person.nickname || `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'Player';

export default function FindPeople({ socialId, accountId, friends, requests, onRequestSent }) {
  const self = ids(socialId, accountId);
  const existing = new Set(friends.flatMap(person => ids(person.socialId, person.accountId, person.telegramId)));
  const incoming = new Set();
  const outgoing = new Set();
  for (const request of requests) {
    const from = ids(request.fromId, request.fromAccountId, request.fromTelegramId, request.from);
    const to = ids(request.toId, request.toAccountId, request.toTelegramId, request.to);
    if (from.some(id => self.includes(id))) to.forEach(id => outgoing.add(id));
    if (to.some(id => self.includes(id))) from.forEach(id => incoming.add(id));
  }
  const [query, setQuery] = useState('');
  const [state, setState] = useState({ status: 'idle', results: [] });
  const [pending, setPending] = useState({});
  const [notice, setNotice] = useState('');
  const searching = useRef(0);
  const sending = useRef(new Set());

  async function search(event) {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 2) return;
    const token = ++searching.current;
    setState({ status: 'loading', results: [] });
    setNotice('');
    try {
      const response = await searchUsers(term, { directory: true });
      if (!Array.isArray(response)) throw new Error(response?.error || 'Could not search for people.');
      const unique = new Map();
      response.forEach(person => {
        const id = String(person?.socialId || '');
        if (id && !self.includes(id) && !existing.has(id) && !unique.has(id)) unique.set(id, person);
      });
      if (token === searching.current) setState({ status: 'done', results: [...unique.values()] });
    } catch (cause) {
      if (token === searching.current) setState({ status: 'error', error: cause?.message || 'Could not search for people.', results: [] });
    }
  }

  async function add(person) {
    const id = String(person.socialId);
    if (!socialId || sending.current.has(id) || existing.has(id) || outgoing.has(id) || incoming.has(id)) return;
    sending.current.add(id);
    setPending(current => ({ ...current, [id]: 'sending' }));
    setNotice('');
    try {
      const response = await sendFriendRequest(socialId, id);
      // A linked Telegram account may be stored under a numeric participant ID.
      // Discovery only exposes the opaque account ID used in the request.
      if (response?.status !== 'pending' || typeof response?._id !== 'string' || !response._id) {
        throw new Error('The server did not confirm the request. Please try again.');
      }
      setPending(current => ({ ...current, [id]: 'sent' }));
      setNotice(`Friend request sent to ${nameOf(person)}.`);
      onRequestSent?.();
    } catch (cause) {
      sending.current.delete(id);
      setPending(current => ({ ...current, [id]: 'error' }));
      setNotice(cause?.message || 'Could not send the friend request.');
    }
  }

  return <div>
    <p className="hub-sheet-copy">Find new players by name or nickname and send a friend request.</p>
    <form onSubmit={search}>
      <label className="hub-search"><Search aria-hidden="true" /><input type="search" aria-label="Player name or nickname" value={query} maxLength={80} onChange={event => {
        searching.current++;
        setQuery(event.target.value);
        setState({ status: 'idle', results: [] });
      }} placeholder="Name or nickname" /></label>
      <button className="hub-primary hub-full" disabled={query.trim().length < 2 || state.status === 'loading'}>{state.status === 'loading' ? 'Searching…' : 'Search people'}</button>
    </form>
    {state.status === 'error' && <p className="hub-error" role="alert">{state.error}</p>}
    {state.status === 'done' && !state.results.length && <p className="hub-caption" role="status">No new people found. Try another name.</p>}
    {notice && <p className="hub-caption" role="status">{notice}</p>}
    {state.results.filter(person => !existing.has(String(person.socialId))).map(person => {
      const id = String(person.socialId);
      const label = incoming.has(id) ? 'Incoming request' : outgoing.has(id) || pending[id] === 'sent' ? 'Request sent' : pending[id] === 'sending' ? 'Sending…' : 'Add friend';
      return <article className="hub-request" key={id}>
        <div><strong>{nameOf(person)}</strong></div>
        <footer><button className="hub-primary" disabled={label !== 'Add friend'} onClick={() => add(person)}>{label}</button></footer>
      </article>;
    })}
  </div>;
}
