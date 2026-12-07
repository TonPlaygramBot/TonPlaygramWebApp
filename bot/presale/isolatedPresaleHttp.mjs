// Node HTTP adapter for a loopback rehearsal only. Never add this to the production app.
const base = '/_fixture/presale';
const maxBody = 12_288;
const addresses = new Set(['127.0.0.1', '::ffff:127.0.0.1']);

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  return res.end(JSON.stringify({ ...body, canPay: false, canDeliver: false }));
}
function exact(object, keys) {
  return object !== null && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
}
async function json(req) {
  if (req.headers['content-type'] !== 'application/json' || req.headers['transfer-encoding'] != null) return null;
  const length = req.headers['content-length'];
  if (typeof length !== 'string' || !/^[1-9][0-9]{0,4}$/.test(length) || Number(length) > maxBody) return null;
  const parts = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBody) return null;
    parts.push(chunk);
  }
  if (bytes !== Number(length)) return null;
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return null; }
}

export function createIsolatedPresaleHttp({ purpose, origin, getSignedFixtureIdentity, orders, payerProof } = {}) {
  const expected = new URL(origin);
  if (purpose !== 'isolated-presale-loopback-http' || expected.protocol !== 'http:' ||
      expected.hostname !== '127.0.0.1' || !expected.port || expected.origin !== origin ||
      typeof getSignedFixtureIdentity !== 'function' || typeof orders?.reserve !== 'function' ||
      typeof orders.recover !== 'function' || typeof payerProof?.issue !== 'function') {
    throw new Error('isolated loopback HTTP dependencies required');
  }
  return async function handle(req, res) {
    const fail = (status, result) => reply(res, status, {status: result});
    if (!addresses.has(req.socket?.localAddress) || !addresses.has(req.socket?.remoteAddress) ||
        req.headers.host !== expected.host || ['forwarded', 'x-forwarded-for', 'x-forwarded-host',
          'x-forwarded-proto', 'via'].some(key => req.headers[key] != null)) return fail(403,'fixture_network_required');
    const read = req.method === 'GET' && req.url === base + '/order';
    const issue = req.method === 'POST' && req.url === base + '/challenge';
    const reserve = req.method === 'POST' && req.url === base + '/order';
    if (!read && !issue && !reserve) return fail(404,'unavailable');
    if ((req.headers.origin !== undefined || !read) && req.headers.origin !== origin) return fail(403,'origin_required');
    try {
      const identity = await getSignedFixtureIdentity(req);
      if (identity?.kind !== 'authenticated-presale-fixture' ||
          typeof identity.buyerId !== 'string' || !/^fixture:[a-z0-9-]{1,48}$/.test(identity.buyerId) ||
          typeof identity.sessionId !== 'string' || !/^[a-f0-9]{64}$/.test(identity.sessionId)) {
        return fail(401,'fixture_identity_required');
      }
      if (read) {
        const state = await orders.recover(identity);
        return reply(res,state.orderId ? 200 : 404,state);
      }
      const input = await json(req);
      if (issue) {
        if (!exact(input,[])) return fail(400,'invalid_request');
        return reply(res,200,{status:'fixture_challenge',payload:await payerProof.issue(identity)});
      }
      if (!exact(input,['account','proof']) || !exact(input.account, Object.hasOwn(input.account ?? {}, 'publicKey') ?
        ['address','chain','walletStateInit','publicKey'] : ['address','chain','walletStateInit']) ||
        !exact(input.proof,['timestamp','domain','payload','signature']) ||
        !exact(input.proof.domain,['lengthBytes','value'])) return fail(400,'invalid_request');
      const state = await orders.reserve(identity,input);
      const code = state.orderId ? 200 : (state.status === 'closed' ? 409 : 422);
      return reply(res,code,state.status === 'payer_proof_required' ? { status: 'wallet_not_verified' } : state);
    } catch {
      return fail(503,'fixture_unavailable');
    }
  };
}
