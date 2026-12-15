import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { PRESALE_EVIDENCE, PRESALE_STATUS } from '../config/presale.js';

const ids = Object.values(PRESALE_EVIDENCE).flat();
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const readOnly = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

async function readManifest(file) {
  const handle = await open(file, readOnly);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > 65536) throw new Error('Invalid manifest file');
    const manifest = JSON.parse(await handle.readFile('utf8'));
    if (!isRecord(manifest) || manifest.version !== 1 || !isRecord(manifest.documents) ||
        Object.keys(manifest).some(key => key !== 'version' && key !== 'documents') ||
        Object.keys(manifest.documents).some(id => !ids.includes(id))) {
      throw new Error('Invalid manifest format');
    }
    return manifest.documents;
  } finally {
    await handle.close();
  }
}

async function checkDocument(manifestFile, entry) {
  if (entry == null) return 'missing';
  if (!isRecord(entry) || Object.keys(entry).length !== 2 ||
      typeof entry.file !== 'string' || !entry.file.trim() || /[/\\:\0]/.test(entry.file) ||
      entry.file === '.' || entry.file === '..' ||
      typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(entry.sha256)) {
    return 'invalid_entry';
  }
  const file = join(dirname(manifestFile), entry.file);
  if (file === manifestFile) return 'invalid_entry';
  try {
    const handle = await open(file, readOnly);
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.size === 0) return 'invalid_file';
      const hash = createHash('sha256');
      for await (const chunk of handle.createReadStream({ autoClose: false })) hash.update(chunk);
      return hash.digest('hex') === entry.sha256.toLowerCase() ? 'matched' : 'hash_mismatch';
    } finally {
      await handle.close();
    }
  } catch (error) {
    return error.code === 'ENOENT' ? 'missing' : 'unreadable';
  }
}

async function main(args) {
  if (args.length === 1 && args[0] === '--template') {
    const documents = Object.fromEntries(ids.map(id => [id, null]));
    console.log(JSON.stringify({ version: 1, documents }, null, 2));
    return;
  }
  if (args.length > 1 || args[0]?.startsWith('-')) throw new Error('Invalid arguments');
  const manifestFile = args.length ? resolve(args[0]) : null;
  const documents = manifestFile ? await readManifest(manifestFile) : {};
  const checks = [];
  for (const [id, required] of Object.entries(PRESALE_EVIDENCE)) {
    const evidence = [];
    for (const key of required) {
      evidence.push({ id: key, result: await checkDocument(manifestFile, documents[key]) });
    }
    checks.push({ id, evidence });
  }
  const evidenceComplete = checks.every(check => check.evidence.every(item => item.result === 'matched'));
  const { status, purchasesEnabled } = PRESALE_STATUS;
  console.log(JSON.stringify({ status, purchasesEnabled, evidenceComplete, checks }, null, 2));
  if (!evidenceComplete) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(() => {
  // Keep private paths, JSON contents and underlying filesystem errors out of CI logs.
  console.error('Invalid arguments or manifest. Use node bot/scripts/presalePreflight.js --template for the required format.');
  process.exitCode = 2;
});
