import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getTelegramId } from '../utils/telegram.js';
import { loadGoogleProfile } from '../utils/google.js';

const prefix = 'tpg.quickPractice.v1.';
const session = new Map();

// A single record per local profile across both tables. Replays and React
// effect remounts never count a second player. No match data leaves the device.
export function hasFinishedPractice(scope) {
  const key = prefix + scope;
  if (session.has(key)) return session.get(key) === 'finished';
  try {
    return Boolean(scope) && localStorage.getItem(key) === 'finished';
  } catch {
    return false;
  }
}

function record(scope, finished) {
  if (hasFinishedPractice(scope)) return;
  const key = prefix + scope;
  const value = finished ? 'finished' : 'started';
  try {
    if (scope) {
      localStorage.setItem(key, value);
      session.delete(key);
      return;
    }
  } catch {
    // A storage-restricted webview can still play a full match.
  }
  session.set(key, value);
}

export function practiceTotals() {
  const records = new Map();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) records.set(key, localStorage.getItem(key));
    }
  } catch { /* Use only this session. */ }
  for (const [key, status] of session) records.set(key, status);
  const values = [...records.values()];
  const finished = values.filter(status => status === 'finished').length;
  return { started: finished + values.filter(status => status === 'started').length, finished };
}

export default function useQuickPractice(local, started, finished) {
  const { search, state } = useLocation();
  const params = new URLSearchParams(search);
  const quick = local && params.get('mode') === 'ai' && params.get('practice') === 'quick';
  const scope = state?.practiceScope;
  useEffect(() => {
    if (quick && started) record(scope, finished);
  }, [quick, scope, started, finished]);

  if (!quick || !finished) return false;
  try {
    return !getTelegramId() && !loadGoogleProfile()?.id;
  } catch {
    return false;
  }
}
