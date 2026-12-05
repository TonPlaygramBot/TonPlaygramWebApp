import { createHash } from 'node:crypto';

export const validWalletTransferRequest = value =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const failure = (status, error) => ({ status, error });

export async function commitAccountTransfer({ User, fromAccount, toAccount, amount, requestId, safeNote,
  feeTargets, ownsSender, date = new Date() }) {
  if (!validWalletTransferRequest(requestId)) return failure(400, 'invalid_transfer_request_id');
  if (fromAccount === toAccount) return failure(400, 'cannot transfer to yourself');
  const feeSender = Math.round(amount * 0.02);
  const feeReceiver = Math.round(amount * 0.01);
  const debit = amount + feeSender;
  if (!Number.isFinite(debit) || debit <= 0) return failure(400, 'amount must be positive');
  const requestPrefix = 'account-send-' + createHash('sha256').update(JSON.stringify([fromAccount, requestId])).digest('hex') + '-';
  const receiptId = requestPrefix + createHash('sha256').update(JSON.stringify([toAccount, amount, safeNote || ''])).digest('hex');
  const session = await User.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const sender = await User.findOne({ accountId: fromAccount }).session(session).lean();
      if (!sender || !ownsSender(sender)) { result = failure(403, 'forbidden'); return; }
      if (!Array.isArray(sender.transactions) && sender.transactions !== undefined) {
        result = failure(409, 'wallet_reconciliation_required'); return;
      }
      const previous = sender.transactions?.find(tx => tx?.transactionId?.startsWith(requestPrefix));
      if (previous) {
        if (previous.transactionId !== receiptId || previous.type !== 'send' || previous.toAccount !== toAccount ||
            previous.amount !== -debit || (previous.detail || '') !== (safeNote || '')) {
          result = failure(409, 'transfer_request_mismatch'); return;
        }
        result = { balance: sender.balance, transaction: previous, replay: true };
        return;
      }
      if (!Number.isFinite(sender.balance) || sender.balance < debit) {
        result = failure(400, 'insufficient balance'); return;
      }
      const receiver = await User.findOne({ accountId: toAccount }).session(session).lean();
      if (receiver && String(receiver._id) === String(sender._id)) {
        result = failure(400, 'cannot transfer to yourself'); return;
      }
      const common = { token: 'TPG', status: 'delivered', date };
      const detail = safeNote ? { detail: safeNote } : {};
      const transaction = { ...common, ...detail, transactionId: receiptId, amount: -debit,
        type: 'send', toAccount, toName: receiver?.nickname || receiver?.firstName || '' };
      const received = { ...common, ...detail, amount: amount - feeReceiver, type: 'receive',
        fromAccount, fromName: sender.nickname || sender.firstName || '' };
      const legs = new Map();
      function add(accountId, row, entry) {
        if (!accountId) return;
        const leg = legs.get(accountId) || { row, delta: 0, entries: [] };
        leg.delta += entry.amount;
        leg.entries.push(entry);
        legs.set(accountId, leg);
      }
      add(fromAccount, sender, transaction);
      add(toAccount, receiver, received);
      for (const [id, fee] of [[feeTargets.receiver, feeReceiver], [feeTargets.sender, feeSender]]) {
        if (!id) continue;
        const row = legs.has(id) ? legs.get(id).row : await User.findOne({ accountId: id }).session(session).lean();
        add(id, row, { ...common, amount: fee, type: 'fee', fromAccount, toAccount: id });
      }
      for (const leg of legs.values()) {
        if (leg.row && ((leg.row.transactions !== undefined && !Array.isArray(leg.row.transactions)) ||
            (leg.row.balance !== undefined && !Number.isFinite(leg.row.balance)))) {
          result = failure(409, 'wallet_reconciliation_required'); return;
        }
        if (!Number.isFinite((leg.row?.balance ?? 0) + leg.delta)) {
          result = failure(409, 'wallet_reconciliation_required'); return;
        }
      }
      for (const [accountId, leg] of legs) {
        if (!leg.row) {
          const user = new User({ accountId, balance: leg.delta, transactions: leg.entries });
          await user.save({ session });
          continue;
        }
        const updated = await User.updateOne({ _id: leg.row._id },
          { $inc: { balance: leg.delta }, $push: { transactions: { $each: leg.entries } } }, { session });
        if (updated.modifiedCount !== 1) throw new Error('account_transfer_leg_not_committed');
      }
      result = { balance: sender.balance + legs.get(fromAccount).delta, transaction,
        receiverTelegramId: receiver?.telegramId, replay: false };
    }, { readPreference: 'primary', readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    if (!result) throw new Error('account_transfer_not_committed');
    return result;
  } finally {
    await session.endSession();
  }
}
