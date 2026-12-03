// Rehearsal-only, single-host latch. Never signs, sends, or unlocks an intent.
import {closeSync, fsyncSync, lstatSync, openSync, writeFileSync} from 'node:fs';
import {isAbsolute, join} from 'node:path';
import {reviewMintReconciliation} from './mint-reconciliation.mjs';

const freeze = status => Object.freeze({status, signingEnabled:false, nextMintBlocked:true});
const keys = ['network','intentId','submissionHash','masterCodeHash','receiverCodeHash',
  'master','receiverWallet','amountUnits','supplyBefore','balanceBefore'];

export function holdUnconfirmedMint(directory, draft) {
  if (typeof directory !== 'string' || !isAbsolute(directory)) return freeze('storage-unavailable');
  let d, f;
  try {
    const ds = lstatSync(directory);
    if (!ds.isDirectory() || (ds.mode & 0o077) !== 0) return freeze('storage-unavailable');
    if (!draft || Object.getPrototypeOf(draft) !== Object.prototype) return freeze('invalid-intent');
    const own = Object.getOwnPropertyDescriptors(draft);
    if (Reflect.ownKeys(own).length !== keys.length ||
        keys.some(k => !Object.hasOwn(own,k) || typeof own[k].value !== 'string')) {
      return freeze('invalid-intent');
    }
    const intent = Object.fromEntries(keys.map(k => [k,own[k].value]));
    if (reviewMintReconciliation({intent}).reason !== 'two-configured-reports-required') {
      return freeze('invalid-intent');
    }
    d = openSync(directory,'r');
    f = openSync(join(directory,'pending-mint.json'),'wx',0o600);
    writeFileSync(f,JSON.stringify({schemaVersion:1,purpose:'rehearsal-only',intent})+'\n');
    fsyncSync(f);
    fsyncSync(d);
    return freeze('recorded-for-review');
  } catch (error) {
    return freeze(error?.code === 'EEXIST' ? 'existing-hold' : 'storage-unavailable');
  } finally {
    // Never remove or overwrite the hold, even after a partial write.
    for (const fd of [f,d]) if (typeof fd === 'number') {
      try { closeSync(fd); } catch { /* no signing capability exists */ }
    }
  }
}
