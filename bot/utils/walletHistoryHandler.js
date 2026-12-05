import { verifiedSelfBalanceFilter } from './selfBalanceIdentity.js';

/** Private Wallet history: the requested account is only a bound selector. */
export function createWalletHistoryHandler({ verifyRequestedIdentity, sendIdentityError, readHistory, ensureTransactionArray }) {
  return async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    const accountId = req.body?.accountId;
    if (typeof accountId !== 'string' || !accountId || accountId.length > 255) {
      return res.status(400).json({ error: 'accountId required' });
    }
    let claims;
    try { claims = await verifyRequestedIdentity(req); }
    catch (error) { return sendIdentityError(res, error); }
    const owner = verifiedSelfBalanceFilter(claims);
    if (!owner) return sendIdentityError(res);
    try {
      const user = await readHistory({ ...owner, accountId });
      if (!user) return res.status(404).json({ error: 'account_not_found' });
      ensureTransactionArray(user);
      return res.json({ transactions: user.transactions });
    } catch (error) { return next(error); }
  };
}
