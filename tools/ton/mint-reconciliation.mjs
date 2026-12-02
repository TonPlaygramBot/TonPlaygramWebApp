// Offline decision gate for the capped TPG candidate. No network, broadcast,
// state mutation or retry. Inputs must be sourced from a persisted intent
// and verified/indexed traces, never browser or operator-entered flags.
const CAP = 10_000_000_000n * 1_000_000_000n;
const hash = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const address = x => typeof x === 'string' && /^0:[a-f0-9]{64}$/.test(x) &&
  x !== '0:'+'0'.repeat(64);
const units = x => typeof x === 'string' && /^(0|[1-9][0-9]{0,19})$/.test(x) &&
  BigInt(x) <= CAP;
const validReader = x => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x);
const locked = reason => ({ status: 'hold', reason, nextMintBlocked: true });
const bindings = ['intentId', 'master', 'masterCodeHash', 'receiverWallet', 'receiverCodeHash',
  'submissionHash', 'amountUnits'];
const observations = ['masterTxHash', 'receiverTxHash', 'mintMessageHash', 'anchorHash',
  'supplyBefore', 'supplyAfter', 'balanceBefore', 'balanceAfter', 'outcome'];

export function reviewMintReconciliation(input) {
  const { intent, readers, reports } = input ?? {};
  if (!intent || intent.network !== 'ton-mainnet' || !hash(intent.intentId) ||
      !hash(intent.submissionHash) || !hash(intent.masterCodeHash) || !hash(intent.receiverCodeHash) ||
      !address(intent.master) || !address(intent.receiverWallet) || intent.master === intent.receiverWallet ||
      !units(intent.amountUnits) || intent.amountUnits === '0' ||
      !units(intent.supplyBefore) || !units(intent.balanceBefore) ||
      BigInt(intent.balanceBefore) > BigInt(intent.supplyBefore) ||
      BigInt(intent.supplyBefore) + BigInt(intent.amountUnits) > CAP) {
    return locked('invalid-persisted-intent');
  }
  if (!Array.isArray(readers) || readers.length !== 2 || !readers.every(validReader) ||
      new Set(readers).size !== 2 || !Array.isArray(reports) || reports.length !== 2 ||
      new Set(reports.map(x => x?.reader)).size !== 2 ||
      !reports.every(x => readers.includes(x?.reader))) return locked('two-configured-reports-required');
  const [a, b] = reports;
  for (const report of reports) {
    if (report.network !== intent.network || !bindings.every(k => report[k] === intent[k]) ||
        report.supplyBefore !== intent.supplyBefore || report.balanceBefore !== intent.balanceBefore) {
      return locked('report-does-not-match-intent');
    }
    if (report.outcome !== 'delivered' || report.finality !== 'verified' ||
        report.masterReceiverTrace !== 'verified' ||
        !['masterTxHash','receiverTxHash','mintMessageHash','anchorHash'].every(k => hash(report[k])) ||
        report.masterTxHash === report.receiverTxHash || !units(report.supplyAfter) ||
        !units(report.balanceAfter)) return locked('final-delivery-not-proven');
  }
  if (!observations.every(k => a[k] === b[k])) return locked('reports-disagree');
  const minted = BigInt(intent.amountUnits);
  if (BigInt(a.supplyAfter) - BigInt(a.supplyBefore) !== minted ||
      BigInt(a.balanceAfter) - BigInt(a.balanceBefore) !== minted) {
    return locked('supply-or-receiver-balance-mismatch');
  }
  // This never authorizes another mint. The result must be verified and
  // reconciled atomically into the issuance ledger before any separate approval.
  return { status: 'eligible-for-reconciliation', nextMintBlocked: true,
    masterTxHash: a.masterTxHash, receiverTxHash: a.receiverTxHash };
}
