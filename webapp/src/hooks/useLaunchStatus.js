import { useEffect, useRef, useState } from 'react';
import { rewardAccount, welcomeRequest } from '../utils/launchApi.js';

const identityEvents = ['accountUpdated', 'googleProfileUpdated', 'telegramAuthUpdated', 'social-auth-changed'];
const resumeEvents = ['online', 'focus', 'pageshow'];

// Only a fresh, validated GET or claim response can expose a claim action.
// Never auto-retry a POST, including when its receipt times out.
export default function useLaunchStatus(load) {
  const personal = load === welcomeRequest;
  const [state, setState] = useState({ loading: true });
  const current = useRef(null);
  const execute = useRef(null);
  useEffect(() => {
    let accountId = personal ? rewardAccount() : null;
    let boundaryTimer;
    function run(reward) {
      if (current.current?.reward) return;
      if (reward && (!accountId || rewardAccount() !== accountId)) return refreshIdentity();
      clearTimeout(boundaryTimer);
      current.current?.controller.abort();
      const controller = new AbortController();
      const runId = { controller, reward };
      current.current = runId;
      const timeout = setTimeout(() => controller.abort(), 12000);
      setState(old => reward ? { data: old.data, pending: reward } : { loading: true });
      load(controller.signal, accountId, reward).then(data => {
        if (current.current !== runId) return;
        setState({ data, received: reward });
        if (reward) window.dispatchEvent(new Event('tpgBalanceUpdated'));
        const boundary = data.status === 'scheduled' ? data.startsAt : data.status === 'open' ? data.endsAt : null;
        if (boundary) {
          // The server decides eligibility. Timer only refreshes the view.
          const delay = Math.min(2147483647, Math.max(30000, Date.parse(boundary) - Date.now() + 500));
          boundaryTimer = setTimeout(() => run(), delay);
        }
      }).catch(error => {
        if (current.current === runId) setState({ error: error.message || 'unavailable', uncertain: !!reward });
      }).finally(() => {
        clearTimeout(timeout);
        if (current.current === runId) current.current = null;
      });
    }
    function refreshIdentity() {
      const next = rewardAccount();
      if (next === accountId) return;
      accountId = next;
      current.current?.controller.abort();
      current.current = null;
      run();
    }
    function resume() {
      if (personal && accountId !== rewardAccount()) refreshIdentity();
      else if (!current.current) run();
    }
    function storage(event) {
      if (!event.key || ['accountId', 'googleId', 'accountOwnerKey'].includes(event.key)) refreshIdentity();
    }
    execute.current = run;
    run();
    resumeEvents.forEach(name => window.addEventListener(name, resume));
    if (personal) {
      identityEvents.forEach(name => window.addEventListener(name, refreshIdentity));
      window.addEventListener('storage', storage);
    }
    return () => {
      clearTimeout(boundaryTimer);
      current.current?.controller.abort();
      current.current = execute.current = null;
      resumeEvents.forEach(name => window.removeEventListener(name, resume));
      identityEvents.forEach(name => window.removeEventListener(name, refreshIdentity));
      window.removeEventListener('storage', storage);
    };
  }, [load, personal]);
  return { ...state, refresh: () => execute.current?.(), claim: reward => execute.current?.(reward) };
}
