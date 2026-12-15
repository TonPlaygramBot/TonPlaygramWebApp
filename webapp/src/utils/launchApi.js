import { API_BASE_URL } from './api.js';
import { loadGoogleCredential } from './google.js';

export const SALE_CHECKS = {
  reviews: 'Legal, security and economic reviews',
  eligibility: 'Eligible countries and participation rules',
  contract: 'Verified contract and network',
  terms: 'Price, allocation and risks',
  settlement: 'Delivery dates and restrictions'
};

export function rewardAccount() {
  try {
    const signed = window.Telegram?.WebApp?.initData || loadGoogleCredential();
    return signed ? localStorage.getItem('accountId') || null : null;
  } catch {
    return null;
  }
}

async function request(path, signal, accountId, body) {
  const headers = { Accept: 'application/json' };
  // No credentials on public reads. Native metadata and cached profiles are
  // not proofs of identity. Send exactly one signed credential for claims.
  if (accountId) {
    if (accountId !== rewardAccount()) throw new Error('account_mismatch');
    const initData = window.Telegram?.WebApp?.initData;
    if (initData) headers['X-Telegram-Init-Data'] = initData;
    else headers['X-Google-Id-Token'] = loadGoogleCredential();
    headers['X-Tpc-Account-Id'] = accountId;
  }
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API_BASE_URL + path, {
    method: body ? 'POST' : 'GET', signal, cache: 'no-store', redirect: 'error',
    headers, body: body && JSON.stringify(body)
  });
  if (res.status === 401 || res.status === 403) throw new Error('sign_in');
  if (res.status === 429) throw new Error('rate_limit');
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'unavailable');
  return data;
}

export async function readPresale(signal) {
  const data = await request('/api/presale/status', signal);
  const ids = Object.keys(SALE_CHECKS);
  if (data?.version !== 1 || data.status !== 'closed' || data.purchasesEnabled !== false ||
      !Array.isArray(data.checks) || data.checks.length !== ids.length ||
      !ids.every(id => data.checks.some(item => item?.id === id && item.status === 'pending'))) {
    throw new Error('unsupported_status');
  }
  return data;
}

export const REWARDS = ['signup', 'referral'];

export async function welcomeRequest(signal, accountId, reward) {
  if (reward && (!accountId || !REWARDS.includes(reward))) throw new Error('invalid_claim');
  const data = await request('/api/airdrop/welcome' + (reward ? '/claim' : ''),
    signal, accountId, reward && { accountId, reward });
  if (data?.accountId !== accountId || accountId !== rewardAccount()) throw new Error('account_mismatch');
  if (!['closed', 'scheduled', 'open', 'ended'].includes(data.status) ||
      (data.status !== 'closed' && !(Date.parse(data.endsAt) > Date.parse(data.startsAt))) ||
      !REWARDS.every(key => ['locked', 'ready', 'claimed', 'ineligible'].includes(data[key]) &&
        Number.isSafeInteger(data[key + 'TPG']) && data[key + 'TPG'] > 0 &&
        (data[key] !== 'ready' || (accountId && data.status === 'open'))) ||
      (reward && data[reward] !== 'claimed')) throw new Error('invalid_status');
  return data;
}
