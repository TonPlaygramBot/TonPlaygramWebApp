import { useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { post, searchUsers } from '../utils/api.js';

const HANDLE = /^d_[A-Za-z0-9_-]{32}$/;
const nameOf = person => person.nickname || 'Player';

export default function FindPeople({ socialId, requests, onRequestSent }) {
  const pendingHandles = new Map(requests.filter(item => item.directoryHandle && item.direction)
    .map(item=>[item.directoryHandle,item.direction]));
  const [query, setQuery] = useState('');
  const [state, setState] = useState({ status: 'idle', results: [] });
  const [pending, setPending] = useState({});
  const [notice, setNotice] = useState('');
  const [discoverable, setDiscoverable] = useState(null);
  const [directoryPending, setDirectoryPending] = useState(false);
  const [directoryNotice, setDirectoryNotice] = useState('');
  const searching = useRef(0);
  const sending = useRef(new Set());

  async function setDirectoryPreference(enabled) {
    setDirectoryPending(true);
    setDirectoryNotice('');
    try {
      const data = await post('/api/social/directory-preference', enabled === undefined ? {} : {enabled});
      if (typeof data?.discoverable !== 'boolean') {
        setDirectoryNotice(data?.error === 'set_a_nickname_first' ?
          'Set a player nickname before turning on discovery.' : 'Could not confirm your discovery setting. Try again.');
        return;
      }
      setDiscoverable(data.discoverable);
    } catch {
      setDirectoryNotice('Could not confirm your discovery setting. Try again.');
    } finally { setDirectoryPending(false); }
  }

  async function search(event) {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 2) return;
    const token = ++searching.current;
    setState({ status: 'loading', results: [] });
    setNotice('');
    try {
      const response = await searchUsers(term, { directory: true });
      if (!Array.isArray(response)) throw new Error(response?.error === 'directory_unavailable' ? 'Search is not available yet.' : response?.error || 'Could not search for people.');
      const unique = new Map();
      response.forEach(person => {
        const id = person?.directoryHandle;
        if (typeof id === 'string' && HANDLE.test(id) && !unique.has(id)) unique.set(id, {directoryHandle:id,nickname:person.nickname});
      });
      if (token === searching.current) setState({ status: 'done', results: [...unique.values()] });
    } catch (cause) {
      if (token === searching.current) setState({ status: 'error', error: cause?.message || 'Could not search for people.', results: [] });
    }
  }

  async function add(person) {
    const id = person.directoryHandle;
    if (!socialId || !HANDLE.test(id ?? '') || sending.current.has(id) || pendingHandles.has(id)) return;
    sending.current.add(id);
    setPending(current => ({ ...current, [id]: 'sending' }));
    setNotice('');
    try {
      const response = await post('/api/social/directory-request', {directoryHandle:id});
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
    <p className="hub-sheet-copy">Find players who chose to share their nickname in Messenger.</p>
    <div>
      <p className="hub-caption">Discovery is off by default. If you turn it on, signed-in players can find your chosen nickname and send you a friend request. The directory uses a separate Messenger handle, not your account, wallet or Telegram ID.</p>
      {discoverable === null ? (
        <button type="button" disabled={directoryPending} onClick={() => setDirectoryPreference()}>Manage my discovery</button>
      ) : (
        <button type="button" disabled={directoryPending} onClick={() => setDirectoryPreference(!discoverable)}>
          {discoverable ? 'Hide my nickname from search' : 'Show my nickname in search'}
        </button>
      )}
      {directoryNotice && <p role="status">{directoryNotice}</p>}
    </div>
    <form onSubmit={search}>
      <label className="hub-search"><Search aria-hidden="true" /><input type="search" aria-label="Player nickname" value={query} maxLength={80} onChange={event => {
        searching.current++;
        setQuery(event.target.value);
        setState({ status: 'idle', results: [] });
      }} placeholder="Nickname" /></label>
      <button className="hub-primary hub-full" disabled={query.trim().length < 2 || state.status === 'loading'}>{state.status === 'loading' ? 'Searching…' : 'Search people'}</button>
    </form>
    {state.status === 'error' && <p className="hub-error" role="alert">{state.error}</p>}
    {state.status === 'done' && !state.results.length && <p className="hub-caption" role="status">No new people found. Try another nickname.</p>}
    {notice && <p className="hub-caption" role="status">{notice}</p>}
    {state.results.map(person => {
      const id = person.directoryHandle;
      const label = pendingHandles.get(id) === 'incoming' ? 'Incoming request' : pendingHandles.get(id) === 'outgoing' || pending[id] === 'sent' ? 'Request sent' : pending[id] === 'sending' ? 'Sending…' : 'Add friend';
      return <article className="hub-request" key={id}>
        <div><strong>{nameOf(person)}</strong></div>
        <footer><button className="hub-primary" disabled={label !== 'Add friend'} onClick={() => add(person)}>{label}</button></footer>
      </article>;
    })}
  </div>;
}
