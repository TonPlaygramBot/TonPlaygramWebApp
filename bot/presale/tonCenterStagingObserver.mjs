// Read-only TON Center v3 observations. Not a wallet writer or a trustless block proof.
const V3 = 'https://toncenter.com/api/v3/';
const raw = v => typeof v === 'string' && /^0:[a-fA-F0-9]{64}$/.test(v) ? v.toLowerCase() : null;
const units = v => typeof v === 'string' && /^[1-9][0-9]{0,35}$/.test(v) && BigInt(v) < 2n ** 120n;
const seq = v => Number.isSafeInteger(v) && v > 0;
const extra = v => v != null && (typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== 0);
const hash = v => {
  if (typeof v !== 'string') return null;
  if (/^[a-fA-F0-9]{64}$/.test(v)) return v.toLowerCase();
  if (!/^[a-zA-Z0-9+/]{43}=$/.test(v)) return null;
  const bytes = Buffer.from(v, 'base64');
  return bytes.length === 32 && bytes.toString('base64') === v ? bytes.toString('hex') : null;
};

/** Cell is the trusted Cell export from the server TON SDK, not a client decoder. */
export function createTonCenterPresaleObserver({ enabled = false, collectorAddress,
  fetchImpl = globalThis.fetch, Cell, beginCell, apiKey } = {}) {
  const collector = raw(collectorAddress);
  if (enabled !== true) return async () => ({ status: 'closed' });
  if (!collector || typeof fetchImpl !== 'function' || typeof Cell?.fromBoc !== 'function') {
    throw new Error('staging observer requires canonical collector and TON cell decoder');
  }
  async function get(path, args = {}) {
    const url = new URL(path, V3);
    for (const [key, val] of Object.entries(args)) url.searchParams.set(key, String(val));
    const headers = apiKey ? { 'X-API-Key': apiKey } : {};
    const response = await fetchImpl(url, { method: 'GET', redirect: 'error',
      signal: AbortSignal.timeout(5000), headers });
    if (!response.ok) throw Error('provider unavailable');
    return response.json();
  }
  function comment(message) {
    const body = message?.message_content?.body;
    if (typeof body !== 'string' || body.length > 256 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;
    try {
      const cells = Cell.fromBoc(Buffer.from(body, 'base64'));
      if (cells.length !== 1 || cells[0].isExotic || cells[0].hash().toString('hex') !== hash(message.message_content.hash)) return null;
      const slice = cells[0].beginParse();
      // Only an ordinary single-cell text comment: 32-bit zero opcode and 64 ASCII hex bytes.
      if (slice.remainingRefs !== 0 || slice.remainingBits !== 544 || slice.loadUint(32) !== 0) return null;
      const value = slice.loadBuffer(64).toString('latin1');
      return /^[a-f0-9]{64}$/.test(value) ? value : null;
    } catch { return null; }
  }
  return async ({ transactionHash, expected } = {}) => {
    // expected is server-owned order data, not the submitted receipt body.
    const suppliedHash = hash(transactionHash), payer = raw(expected?.payerAddress);
    const discover = transactionHash === undefined && typeof beginCell === 'function';
    if ((!discover && !suppliedHash) || !payer || payer === collector ||
        (expected?.collectorAddress !== undefined && raw(expected.collectorAddress) !== collector) || !/^[a-f0-9]{64}$/.test(expected?.orderReference ?? '') ||
        !units(expected?.paymentUnits) || !seq(expected?.opensAt) || !seq(expected?.closesAt) ||
        expected.opensAt >= expected.closesAt) return { status: 'invalid_lookup_or_order' };
    const reviewUntil = expected.reviewUntil ?? expected.closesAt;
    if (!seq(reviewUntil) || reviewUntil < expected.closesAt || reviewUntil > expected.closesAt+48*60*60) {
      return { status: 'invalid_lookup_or_order' };
    }
    function matches(tx, queryHash) {
      const desc = tx?.description, msg = tx?.in_msg, action = desc?.action;
      return raw(tx?.account) === collector && hash(tx.hash) === queryHash &&
        tx.emulated !== true && desc?.type === 'ord' && desc.aborted === false &&
        desc.destroyed === false && tx.orig_status === 'active' && tx.end_status === 'active' &&
        desc.bounce == null && desc.compute_ph?.skipped === false && desc.compute_ph.success === true &&
        [0, 1].includes(desc.compute_ph.exit_code) &&
        (action == null || (action.success === true && action.valid === true && action.no_funds === false &&
          action.result_code === 0 && action.msgs_created === 0)) &&
        Array.isArray(tx.out_msgs) && tx.out_msgs.length === 0 &&
        raw(msg?.source) === payer && raw(msg?.destination) === collector && msg.bounced === false &&
        msg.init_state == null && msg.value === expected.paymentUnits && !extra(msg.value_extra_currencies) &&
        units(desc.credit_ph?.credit) && !extra(desc.credit_ph.credit_extra_currencies) &&
        seq(tx.now) && tx.now >= expected.opensAt && tx.now < reviewUntil &&
        comment(msg) === expected.orderReference;
    }
    try {
      let queryHash = suppliedHash;
      if (discover) {
        // Search by the exact server-owned memo, not the wallet callback or latest transfer.
        const bodyHash = beginCell().storeUint(0, 32).storeStringTail(expected.orderReference).endCell().hash().toString('hex');
        const { transactions: rows } = await get('transactionsByMessage', {
          body_hash: bodyHash, direction: 'in', opcode: 0, limit: 10,
        });
        if (!Array.isArray(rows)) return { status: 'provider_unavailable' };
        if (rows.length >= 10) return { status: 'payment_lookup_requires_review' };
        const candidates = new Set(rows.flatMap(tx => {
          const id = hash(tx?.hash);
          return id && matches(tx, id) ? [id] : [];
        }));
        if (candidates.size > 1) return { status: 'payment_lookup_requires_review' };
        if (!candidates.size) return { status: 'payment_not_matched' };
        [queryHash] = candidates;
      }
      const args = { account: collector, hash: queryHash, limit: 2 };
      const first = (await get('transactions', args))?.transactions;
      if (!Array.isArray(first) || first.length !== 1 || !matches(first[0], queryHash)) return { status: 'payment_not_matched' };
      const tx = first[0], mc = tx.mc_block_seqno;
      if (!seq(mc)) return { status: 'masterchain_not_confirmed' };
      const [head, included] = await Promise.all([
        get('masterchainInfo'), get('transactions', { ...args, mc_seqno: mc }),
      ]);
      const atBlock = included?.transactions;
      if (head?.last?.workchain !== -1 || !seq(head.last.seqno) || head.last.seqno < mc ||
          !Array.isArray(atBlock) || atBlock.length !== 1 || !matches(atBlock[0], queryHash) ||
          atBlock[0].mc_block_seqno !== mc || atBlock[0].now !== tx.now ||
          !hash(tx.in_msg.hash) || hash(atBlock[0].in_msg.hash) !== hash(tx.in_msg.hash)) {
        return { status: 'masterchain_not_confirmed' };
      }
      return { status: tx.now >= expected.closesAt ? 'provider_matched_late' : 'provider_matched', trust: 'toncenter-indexer-not-trustless-proof',
        provider: 'toncenter-v3', network: 'mainnet', receiptHash: queryHash, masterchainSeqno: mc,
        orderReference: expected.orderReference, paidUnits: tx.in_msg.value, blockTime: tx.now };
    } catch { return { status: 'provider_unavailable' }; }
  };
}
