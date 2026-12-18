import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import express from 'express';
import router from '../routes/presale.js';

const expected = {
  version: 1, status: 'closed', purchasesEnabled: false,
  checks: ['reviews', 'eligibility', 'contract', 'terms', 'settlement'].map(
    id => ({ id, status: 'pending' })
  )
};
const legacyIds = ['legal', 'security', 'economics', 'eligibility', 'contract', 'terms', 'settlement'];
const ids = ['legal', 'security', 'economics', 'platform', 'eligibility', 'contract', 'terms', 'customerRights', 'settlement'];

async function api(t) {
  const server = express().use('/api/presale', router).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  return (path, init) => fetch('http://127.0.0.1:' + server.address().port + '/api/presale/' + path, init);
}

test('public status ignores launch overrides and exposes only the closed checklist', async t => {
  const request = await api(t);
  const status = await request('status?status=open&purchasesEnabled=true&version=2&address=fake', {
    headers: { 'X-Presale-Enabled': 'true' }
  });
  assert.equal(status.status, 200);
  assert.equal(status.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await status.json(), expected);
  const head = await request('status', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('status is read-only and no purchase or signup route is available', async t => {
  const request = await api(t);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const denied = await request('status', { method });
    assert.equal(denied.status, 405);
    assert.equal(denied.headers.get('allow'), 'GET, HEAD');
  }
  for (const path of ['buy', 'reserve', 'register', 'documents', '']) {
    assert.equal((await request(path, { method: 'POST' })).status, 404);
    assert.equal((await request(path)).status, 404);
  }
  assert.deepEqual(await (await request('status')).json(), expected);
});

const script = fileURLToPath(new URL('../scripts/presalePreflight.js', import.meta.url));
function run(code, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  assert.equal(result.status, code, result.stderr);
  if (code === 2) {
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /private-review|sensitive-field/);
    return;
  }
  assert.equal(result.stderr, '');
  assert.doesNotMatch(result.stdout, /private-review|sensitive-field/);
  return JSON.parse(result.stdout);
}

async function packet(t) {
  const dir = await mkdtemp(join(tmpdir(), 'private-review-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const manifest = join(dir, 'manifest.json');
  const save = value => writeFile(manifest, JSON.stringify(value));
  return { dir, manifest, save };
}

test('offline preflight identifies each missing document and generates an empty template', () => {
  const report = run(1);
  assert.equal(report.evidenceComplete, false);
  assert.deepEqual(report.checks.map(item => item.id), expected.checks.map(item => item.id));
  assert.deepEqual(report.checks.flatMap(item => item.evidence), ids.map(id => ({ id, result: 'missing' })));
  assert.deepEqual(run(0, '--template'), { version: 1, documents: Object.fromEntries(ids.map(id => [id, null])) });
});

test('intact local evidence never activates purchases and any changed file fails the check', async t => {
  const { dir, manifest, save } = await packet(t);
  const documents = {};
  for (const id of ids) {
    const file = 'private-review-' + id + '.txt';
    const content = 'sensitive-field-' + id;
    await writeFile(join(dir, file), content);
    documents[id] = { file, sha256: createHash('sha256').update(content).digest('hex') };
  }
  await save({ version: 1, documents });
  const report = run(0, manifest);
  assert.equal(report.evidenceComplete, true);
  assert.equal(report.status, 'closed');
  assert.equal(report.purchasesEnabled, false);
  await writeFile(join(dir, documents.terms.file), 'changed');
  const changed = run(1, manifest);
  assert.equal(changed.evidenceComplete, false);
  assert.deepEqual(changed.checks.find(c => c.id === 'terms').evidence, [
    { id: 'terms', result: 'hash_mismatch' },
    { id: 'customerRights', result: 'matched' }
  ]);
});

test('legacy evidence alone does not satisfy the payment-channel and customer-rights reviews', async t => {
  const { dir, manifest, save } = await packet(t);
  const documents = {};
  for (const id of legacyIds) {
    const file = 'private-review-' + id + '.txt';
    const content = 'sensitive-field-' + id;
    await writeFile(join(dir, file), content);
    documents[id] = { file, sha256: createHash('sha256').update(content).digest('hex') };
  }
  await save({ version: 1, documents });
  const report = run(1, manifest);
  assert.equal(report.status, 'closed');
  assert.equal(report.purchasesEnabled, false);
  assert.equal(report.evidenceComplete, false);
  assert.deepEqual(report.checks.flatMap(check => check.evidence)
    .filter(item => item.result !== 'matched'), [
    { id: 'platform', result: 'missing' },
    { id: 'customerRights', result: 'missing' }
  ]);
});

test('missing, empty, linked, out-of-folder and malformed evidence fails safely', async t => {
  const { dir, manifest, save } = await packet(t);
  const sha256 = createHash('sha256').digest('hex');
  await writeFile(join(dir, 'empty'), '');
  await symlink('empty', join(dir, 'link'));
  await save({ version: 1, documents: {
    legal: { file: '../private-review', sha256 },
    security: { file: 'empty', sha256 },
    economics: { file: 'link', sha256 },
    eligibility: { file: 'nonexistent', sha256 },
    contract: { file: manifest, sha256 },
    terms: { file: 'empty', sha256: 'invalid' },
    settlement: { file: 'manifest.json', sha256 }
  } });
  const report = run(1, manifest);
  assert.deepEqual(report.checks.flatMap(c => c.evidence.map(e => e.result)), [
    'invalid_entry', 'invalid_file', 'unreadable', 'missing', 'missing', 'invalid_entry', 'invalid_entry', 'missing', 'invalid_entry'
  ]);
});

test('invalid or unrecognized manifests cannot be mistaken for a successful check', async t => {
  const { manifest, save } = await packet(t);
  run(2, manifest);
  await writeFile(manifest, '{sensitive-field');
  run(2, manifest);
  for (const value of [{ version: 2, documents: {} }, { version: 1, documents: { typo: null } },
                       { version: 1, status: 'open', documents: {} }, { version: 1, documents: [] }]) {
    await save(value);
    run(2, manifest);
  }
});
