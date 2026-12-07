import { selfBalanceMatchesSelectedAccount, verifiedSelfBalanceFilter } from './selfBalanceIdentity.js';

/** A read-only snapshot. Never use a displayed balance to authorize a debit. */
export function createSelfTpgBalanceHandler({
  verifyRequestedIdentity, sendIdentityError, readAccount, resolveAccountBalance
}) {
  return async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    let claims;
    try { claims = await verifyRequestedIdentity(req); }
    catch (error) { return sendIdentityError(res, error); }
    const filter = verifiedSelfBalanceFilter(claims);
    if (!filter) return sendIdentityError(res);
    try {
      const user = await readAccount(filter);
      if (!user) return res.status(404).json({ error: 'account_not_found' });
      if (!selfBalanceMatchesSelectedAccount(user, req.get('x-tpc-account-id'))) {
        return res.status(409).json({ error: 'account_mismatch' });
      }
      return res.json({ balance: resolveAccountBalance(user) });
    } catch (error) { return next(error); }
  };
}
