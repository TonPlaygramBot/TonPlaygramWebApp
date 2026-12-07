import User from '../models/User.js';
import { verifyRequestedIdentity, sendIdentityError } from './accountIdentity.js';
import { resolveAccountBalance } from '../utils/userUtils.js';
import { createSelfTpgBalanceHandler } from '../utils/selfTpgBalanceHandler.js';

export default createSelfTpgBalanceHandler({
  verifyRequestedIdentity,
  sendIdentityError,
  resolveAccountBalance,
  readAccount: filter => User.findOne(filter).select('accountId balance transactions.amount').lean()
});
