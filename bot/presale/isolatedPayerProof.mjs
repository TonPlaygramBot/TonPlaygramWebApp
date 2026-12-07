// Offline rehearsal only. No HTTP, chain access, production identity or payments.
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import { Address, Cell, contractAddress, loadStateInit } from '@ton/core';

const DOMAIN = 'checkout.example.invalid';
const WALLET_CODE_V4R2 = 'feb5ff6820e2ff0d9483e7e0d62c817d846789fb4ae580c878866d959dabd5c0';
// Wallet hashes: https://docs.ton.org/contracts/standard/wallets/history
const WALLET_CODE_V5R1 = '20834b7b72b112147e1b2fb457b84e74d1a30f04f737d4f62a668e9552d2b72f';
// Fixture accepts the canonical V5R1 workchain 0, subwallet 0 mainnet-style StateInit.
const V5_DEFAULT_ID = 0x7fffff11;
const sha = bytes => createHash('sha256').update(bytes).digest();
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const fixtureIdentity = identity => identity?.kind === 'authenticated-presale-fixture' &&
  typeof identity.buyerId === 'string' && /^fixture:[a-z0-9-]{1,48}$/.test(identity.buyerId) &&
  hex(identity.sessionId);
function parseBase64(value, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength) throw new Error('invalid encoding');
  const bytes = Buffer.from(value, 'base64');
  if (!bytes.length || bytes.toString('base64') !== value) throw new Error('invalid encoding');
  return bytes;
}

function verifiedAddress(account, proof, now) {
  if (account?.chain !== 'fixture-ton' || typeof account.address !== 'string' ||
      !/^0:[a-f0-9]{64}$/.test(account.address) || !hex(proof?.payload) ||
      proof.domain?.value !== DOMAIN || proof.domain.lengthBytes !== Buffer.byteLength(DOMAIN) ||
      !Number.isSafeInteger(proof.timestamp) || proof.timestamp < now - 120 ||
      proof.timestamp > now + 5) return null;
  const address = Address.parseRaw(account.address);
  const cells = Cell.fromBoc(parseBase64(account.walletStateInit, 5500));
  if (cells.length !== 1) return null;
  const slice = cells[0].beginParse();
  const init = loadStateInit(slice);
  slice.endParse();
  const codeHash = init.code?.hash().toString('hex');
  if (![WALLET_CODE_V4R2, WALLET_CODE_V5R1].includes(codeHash) || !init.data ||
      init.splitDepth != null || init.special != null || init.libraries?.size ||
      !address.equals(contractAddress(0, init))) return null;
  const data = init.data.beginParse();
  if (codeHash === WALLET_CODE_V5R1 && !data.loadBit()) return null;
  if (data.loadUint(32) !== 0) return null;
  const walletId = data.loadUint(32);
  if (codeHash === WALLET_CODE_V5R1 && walletId !== V5_DEFAULT_ID) return null;
  const key = data.loadBuffer(32);
  if (data.loadBit()) return null;
  data.endParse();
  if (account.publicKey !== undefined && account.publicKey !== key.toString('hex')) return null;
  const wc = Buffer.alloc(4);
  wc.writeInt32BE(address.workChain);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(Buffer.byteLength(DOMAIN));
  const timestamp = Buffer.alloc(8);
  timestamp.writeBigUInt64LE(BigInt(proof.timestamp));
  const message = Buffer.concat([Buffer.from('ton-proof-item-v2/'), wc, address.hash,
    length, Buffer.from(DOMAIN), timestamp, Buffer.from(proof.payload)]);
  const digest = sha(Buffer.concat([Buffer.from([255, 255]), Buffer.from('ton-connect'), sha(message)]));
  const publicKey = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key]),
    format: 'der', type: 'spki' });
  const signature = parseBase64(proof.signature, 88);
  return signature.length === 64 && verify(null, digest, publicKey, signature) ? address.toRawString() : null;
}

export async function openIsolatedPayerProof({ client, databaseName, purpose, now = Date.now }) {
  if (purpose !== 'isolated-presale-payer-proof' || typeof now !== 'function' ||
      !/^tpg_presale_isolated_[a-z0-9_]{1,44}$/.test(databaseName ?? '') ||
      !client?.options?.hosts?.length ||
      !client.options.hosts.every(host => host.host === '127.0.0.1') ||
      !/^tpg_fixture_[a-f0-9]{16}$/.test(client.options.replicaSet ?? '')) {
    throw new Error('disposable presale replica set required');
  }
  const challenges = client.db(databaseName).collection('presale_fixture_payer_challenges');
  await challenges.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return {
    async issue(identity) {
      if (!fixtureIdentity(identity)) throw new Error('signed fixture identity required');
      const payload = randomBytes(32).toString('hex');
      await challenges.insertOne({ _id: payload, buyerId: identity.buyerId, sessionId: identity.sessionId,
        expiresAt: new Date(now() + 120_000), consumedAt: null });
      return payload;
    },
    async bind(identity, account, proof) {
      if (!fixtureIdentity(identity)) return null;
      const at = now();
      let address;
      try { address = verifiedAddress(account, proof, Math.floor(at / 1000)); }
      catch { return null; }
      if (!address) return null;
      const { modifiedCount } = await challenges.updateOne({ _id: proof.payload, buyerId: identity.buyerId,
        sessionId: identity.sessionId, expiresAt: { $gt: new Date(at) }, consumedAt: null },
      { $set: { consumedAt: new Date(at), payerAddress: address } });
      return modifiedCount === 1 ? Object.freeze({ buyerId: identity.buyerId, payerAddress: address }) : null;
    },
  };
}
