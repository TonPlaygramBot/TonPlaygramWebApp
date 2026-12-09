import { withProxy } from './proxyAgent.js';

const TELEGRAM_INFO_DEADLINE_MS = 2500;

export async function fetchTelegramInfo(telegramId) {
  const token = process.env.BOT_TOKEN;
  if (!token) return null;
  try {
    const endpoint = new URL('https://api.telegram.org/bot' + token + '/getChat');
    endpoint.searchParams.set('chat_id', String(telegramId));
    const resp = await fetch(endpoint, withProxy({
      signal: AbortSignal.timeout(TELEGRAM_INFO_DEADLINE_MS),
      redirect: 'error'
    }));
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.ok || !data.result) return null;
    return {
      firstName: data.result.first_name || '',
      lastName: data.result.last_name || '',
      // Let callers use their standard fallback. Authenticated file URLs
      // must never be generated for storage or handed to clients.
      photoUrl: ''
    };
  } catch {
    // Fetch and proxy errors can contain request details. Never log them.
    console.warn('[telegram-profile] optional enrichment unavailable');
    return null;
  }
}
