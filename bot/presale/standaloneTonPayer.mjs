import { createHash, createPublicKey, verify } from 'node:crypto';
import { Address, Cell, contractAddress, loadStateInit } from 'ton-core';

const WALLET_CODE_V4R2 = 'feb5ff6820e2ff0d9483e7e0d62c817d846789fb4ae580c878866d959dabd5c0';
// Wallet hashes: https://docs.ton.org/contracts/standard/wallets/history
const WALLET_CODE_V5R1 = '20834b7b72b112147e1b2fb457b84e74d1a30f04f737d4f62a668e9552d2b72f';
// Only canonical mainnet V5R1 workchain 0, subwallet 0 is supported.
const V5_DEFAULT_ID = 0x7fffff11;
const sha = bytes => createHash('sha256').update(bytes).digest();
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function parseBase64(value, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength) throw new Error('invalid encoding');
  const bytes = Buffer.from(value, 'base64');
  if (!bytes.length || bytes.toString('base64') !== value) throw new Error('invalid encoding');
  return bytes;
}

function verifiedAddress(account, proof, now, DOMAIN) {
  if (account?.chain !== '-239' || typeof account.address !== 'string' ||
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

export function normalizeStandaloneTonWallet(value) {
  if (typeof value !== 'string' || value.length > 66) return null;
  try {
    const parsed = value.includes(':') ? Address.parseRaw(value) : Address.parseFriendly(value);
    const addr = parsed.address ?? parsed;
    return parsed.isTestOnly || addr.workChain !== 0 ? null : addr.toRawString();
  } catch { return null; }
}

export function createStandaloneTonPayerVerifier(origin) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || origin !== url.origin || url.port ||
      !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(url.hostname) ||
      !/[a-z]/.test(url.hostname.split('.').at(-1)) ||
      url.hostname.endsWith('.invalid')) throw new Error('exact standalone HTTPS origin required');
  return (account, proof, now) => {
    if (!Number.isSafeInteger(now) || now <= 0) return null;
    try { return verifiedAddress(account, proof, now, url.hostname); }
    catch { return null; }
  };
}
