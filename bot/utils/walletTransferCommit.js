/** Commit both account ledger legs together; the caller owns post-commit notifications. */
export async function commitWalletTransfer({ User, senderFilter, receiverFilter, ownsSender, calculateBalance, amount, safeNote, senderHint, receiverHint, txDate }) {
  const err = (status, error) => ({ status, error });
  const session = await User.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      const sender = await User.findOne(senderFilter).session(session).lean();
      if (!sender || !ownsSender(sender)) { outcome = err(403, 'forbidden'); return; }
      if (sender.transactions !== undefined && !Array.isArray(sender.transactions)) {
        outcome = err(409, 'wallet_reconciliation_required'); return;
      }
      const ledger = calculateBalance(sender);
      const persisted = sender.balance ?? 0;
      if (!Number.isFinite(ledger) || !Number.isFinite(persisted)) {
        outcome = err(409, 'wallet_reconciliation_required'); return;
      }
      // Preserve the established transfer admission rule, without overwriting
      // preexisting spendable balance for older accounts with partial ledgers.
      if (ledger < amount) { outcome = err(400, 'insufficient balance'); return; }
      const existing = await User.findOne(receiverFilter).session(session).lean();
      if (existing && String(existing._id) === String(sender._id)) {
        outcome = err(400, 'cannot transfer to yourself'); return;
      }
      if (existing && ((existing.transactions !== undefined && !Array.isArray(existing.transactions)) ||
          (existing.balance !== undefined && !Number.isFinite(existing.balance)))) {
        outcome = err(409, 'wallet_reconciliation_required'); return;
      }

      const common = { token: 'TPG', status: 'delivered', date: txDate, ...(safeNote ? { detail: safeNote } : {}) };
      const receiverTx = { ...common, amount, type: 'receive',
        fromAccount: String(sender.accountId || senderHint), fromName: sender.nickname || sender.firstName || '' };
      const receiver = await User.findOneAndUpdate(
        existing ? { _id: existing._id } : receiverFilter,
        { $inc: { balance: amount }, $push: { transactions: receiverTx },
          ...(!existing ? { $setOnInsert: { referralCode: String(receiverHint) } } : {}) },
        { upsert: !existing, new: true, setDefaultsOnInsert: true, session }
      ).lean();
      if (!receiver || !Number.isFinite(receiver.balance)) throw new Error('wallet_receiver_not_committed');

      const senderTx = { ...common, amount: -amount, type: 'send',
        toAccount: String(receiver.accountId || receiverHint), toName: receiver.nickname || receiver.firstName || '' };
      const balance = Math.max(ledger, persisted) - amount;
      const updated = await User.updateOne({ _id: sender._id },
        { $set: { balance }, $push: { transactions: senderTx } }, { session });
      if (updated.modifiedCount !== 1) throw new Error('wallet_sender_not_committed');
      outcome = { sender, receiver, balance, senderTx };
    }, { readPreference: 'primary', readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    if (!outcome) throw new Error('wallet_transfer_not_committed');
    return outcome;
  } finally {
    await session.endSession();
  }
}
