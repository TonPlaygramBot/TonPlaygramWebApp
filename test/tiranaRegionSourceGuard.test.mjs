import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REGION_SOURCE_POLICY, verifyRegionSourceContract } from '../webapp/scripts/verify-tirana-preserved-sources.mjs';

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
const paths = REGION_SOURCE_POLICY.paths.map(p => p.path);
function setFile(dir, path, content) {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
function init(dir) {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Region guard fixture');
  git(dir, 'config', 'user.email', 'region-fixture@example.invalid');
}
function commit(dir, message) {
  git(dir, 'add', '--all');
  git(dir, 'commit', '-qm', message);
  return git(dir, 'rev-parse', 'HEAD');
}
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tirana-source-contract-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const historicalDir = join(root, 'original'), baseDir = join(root, 'base'), candidateDir = join(root, 'candidate');
  init(historicalDir);
  init(baseDir);
  for (const path of paths) {
    setFile(historicalDir, path, `historical ${path}\n`);
    setFile(baseDir, path, `reviewed current ${path}\n`);
  }
  const historicalCommit = commit(historicalDir, 'Historical preservation');
  const reviewedCommit = commit(baseDir, 'Reviewed update');
  const policy = {
    historicalCommit, reviewedCommit,
    paths: paths.map(path => ({
      path,
      historicalBlob: git(historicalDir, 'rev-parse', `HEAD:${path}`),
      reviewedBlob: git(baseDir, 'rev-parse', `HEAD:${path}`),
    })),
  };
  execFileSync('git', ['clone', '-q', '--no-hardlinks', baseDir, candidateDir], { stdio: 'ignore' });
  git(candidateDir, 'config', 'user.name', 'Region guard fixture');
  git(candidateDir, 'config', 'user.email', 'region-fixture@example.invalid');
  git(candidateDir, 'switch', '-qc', 'topic');
  setFile(candidateDir, 'unrelated.txt', 'allowed edit\n');
  commit(candidateDir, 'Edit unrelated file');
  git(candidateDir, 'switch', '-q', 'main');
  git(candidateDir, 'merge', '-q', '--no-ff', '--no-edit', 'topic');
  const input = {
    historicalDir, baseDir, candidateDir,
    eventName: 'pull_request', candidateSha: git(candidateDir, 'rev-parse', 'HEAD'), prBaseSha: reviewedCommit,
  };
  return { root, input, policy };
}

test('actual policy pins the September and reviewed snapshots and both protected blobs', () => {
  assert.equal(REGION_SOURCE_POLICY.historicalCommit, '1c8520c618f4c2922ffc669e869315d2aa143b01');
  assert.equal(REGION_SOURCE_POLICY.reviewedCommit, '3caf5ed2fa2fe332f9ce4b922b07aaee1f351187');
  assert.deepEqual(REGION_SOURCE_POLICY.paths.map(p => p.historicalBlob), [
    '209b115fcd9e7d7c9016dc28b650d547389563a1', '8aba7d1b3a21f20d268fe3b7fc7e3844a69800b5',
  ]);
  assert.deepEqual(REGION_SOURCE_POLICY.paths.map(p => p.reviewedBlob), [
    '2fdf7fed95a2d45631ad7eec0676a05b7fb61b25', '7473bce00b467e2436de06aafa37a230daa23753',
  ]);
});

test('historical bytes differ from reviewed bytes while an unchanged real PR merge passes', t => {
  const { input, policy } = fixture(t);
  const result = verifyRegionSourceContract(input, policy);
  assert.equal(result.length, 2);
  for (const value of result) {
    assert.notEqual(value.historical, value.base);
    assert.equal(value.candidate, value.base);
  }
});

test('the raw merge parent check works in an actual depth-one checkout', t => {
  const { input, policy, root } = fixture(t);
  const shallow = join(root, 'shallow');
  execFileSync('git', ['clone', '-q', '--depth=1', `file://${input.candidateDir}`, shallow], { stdio: 'ignore' });
  assert.equal(git(shallow, 'rev-parse', '--is-shallow-repository'), 'true');
  assert.equal(verifyRegionSourceContract({ ...input, candidateDir: shallow }, policy).length, 2);
});

test('manual dispatch and legacy push use fixed baseline, ignoring the PR input', t => {
  const { input, policy } = fixture(t);
  for (const eventName of ['workflow_dispatch', 'push']) {
    assert.equal(verifyRegionSourceContract({ ...input, eventName, prBaseSha: 'invalid' }, policy).length, 2);
  }
  const wrong = { ...input, eventName: 'workflow_dispatch', baseDir: input.candidateDir };
  assert.throws(() => verifyRegionSourceContract(wrong, policy), /Base checkout/);
});

test('reject missing, zero or malformed event base and candidate SHA', t => {
  const { input, policy } = fixture(t);
  for (const prBaseSha of [undefined, '', '0'.repeat(40), 'main', 'a'.repeat(39)]) {
    assert.throws(() => verifyRegionSourceContract({ ...input, prBaseSha }, policy), /Event PR base/);
  }
  assert.throws(() => verifyRegionSourceContract({ ...input, candidateSha: 'HEAD' }, policy), /Tested commit/);
  assert.throws(() => verifyRegionSourceContract({ ...input, eventName: 'pull_request_target' }, policy), /Unsupported/);
});

test('reject a valid but wrong base checkout and a branch head that is not the tested merge', t => {
  const { input, policy } = fixture(t);
  assert.throws(() => verifyRegionSourceContract({ ...input, prBaseSha: policy.historicalCommit }, policy), /Base checkout/);
  git(input.candidateDir, 'switch', '-q', 'topic');
  assert.throws(() => verifyRegionSourceContract({
    ...input, candidateSha: git(input.candidateDir, 'rev-parse', 'HEAD'),
  }, policy), /first parent/);
});

test('reject an actual merge commit that changes either protected file', t => {
  for (const path of paths) {
    const { input, policy } = fixture(t);
    const dir = input.candidateDir;
    git(dir, 'reset', '--hard', policy.reviewedCommit);
    git(dir, 'switch', '-qc', 'bad');
    setFile(dir, path, 'unauthorised edit\n');
    commit(dir, 'Edit protected source');
    git(dir, 'switch', '-q', 'main');
    git(dir, 'merge', '-q', '--no-ff', '--no-edit', 'bad');
    assert.throws(() => verifyRegionSourceContract({ ...input, candidateSha: git(dir, 'rev-parse', 'HEAD') }, policy), /Candidate: protected tree entry/);
  }
});

test('reject working tree tampering even when commit SHA is correct', t => {
  const { input, policy } = fixture(t);
  setFile(input.candidateDir, paths[0], 'uncommitted tampering\n');
  assert.throws(() => verifyRegionSourceContract(input, policy), /Candidate: protected working file/);
});

test('reject unexpected earlier historical commit and historical working file tampering', t => {
  const { input, policy } = fixture(t);
  assert.throws(() => verifyRegionSourceContract(input, { ...policy, historicalCommit: policy.reviewedCommit }), /Historical checkout/);
  setFile(input.historicalDir, paths[1], 'modified historical file\n');
  assert.throws(() => verifyRegionSourceContract(input, policy), /Historical: protected working file/);
});

test('reject base drift even if the candidate would match that different baseline', t => {
  const { input, policy } = fixture(t);
  setFile(input.baseDir, paths[0], 'unreviewed base edit\n');
  const prBaseSha = commit(input.baseDir, 'Unreviewed base drift');
  // This is an otherwise valid branch and merge against the newer base.
  git(input.candidateDir, 'fetch', '-q', input.baseDir, 'main');
  git(input.candidateDir, 'reset', '--hard', prBaseSha);
  git(input.candidateDir, 'switch', '-qc', 'new-topic');
  setFile(input.candidateDir, 'new.txt', 'unrelated\n');
  commit(input.candidateDir, 'Edit unrelated after base drift');
  git(input.candidateDir, 'switch', '-q', 'main');
  git(input.candidateDir, 'merge', '-q', '--no-ff', '--no-edit', 'new-topic');
  assert.throws(() => verifyRegionSourceContract({
    ...input, prBaseSha, candidateSha: git(input.candidateDir, 'rev-parse', 'HEAD'),
  }, policy), /Base: protected tree entry/);
});

test('reject missing checkout or a directory falling back into enclosing candidate git root', t => {
  const { input, policy } = fixture(t);
  const nested = join(input.candidateDir, 'not-a-repo');
  mkdirSync(nested);
  assert.throws(() => verifyRegionSourceContract({ ...input, historicalDir: nested }, policy), /separate repository root/);
  assert.throws(() => verifyRegionSourceContract({ ...input, historicalDir: join(nested, 'missing') }, policy));
});

test('reject working-copy symlinks and missing paths rather than following them', t => {
  const { input, policy } = fixture(t);
  const work = join(input.candidateDir, paths[0]);
  rmSync(work);
  symlinkSync(join(input.baseDir, paths[0]), work);
  assert.throws(() => verifyRegionSourceContract(input, policy), /Candidate: protected working file/);
  rmSync(work);
  assert.throws(() => verifyRegionSourceContract(input, policy));
});

test('workflow binds exact immutable snapshots, covers shared city, and retains aggregate release gates', () => {
  const workflow = readFileSync(new URL('../.github/workflows/tirana-region-details.yml', import.meta.url), 'utf8');
  assert.ok(workflow.includes(`ref: '${REGION_SOURCE_POLICY.historicalCommit}'`));
  assert.ok(workflow.includes(`github.event.pull_request.base.sha || '${REGION_SOURCE_POLICY.reviewedCommit}'`));
  assert.ok(workflow.includes('TIRANA_PR_BASE_SHA: ${{ github.event.pull_request.base.sha }}'));
  assert.ok(workflow.includes("webapp/src/games/tirana-*/**"));
  assert.ok(workflow.includes("webapp/src/games/tiranastreets-november/**"));
  assert.ok(workflow.includes("needs: [source-contracts, webapp, export-assets, asset-browser, blender]"));
  assert.ok(workflow.includes("matrix:\n        check: [build, types]"));
  assert.ok(workflow.includes("node webapp/scripts/verify-tirana-preserved-sources.mjs"));
  const rootInstall = workflow.indexOf('Install root test dependencies from the existing lockfile');
  const discovery = workflow.indexOf('All discovered city, career, FPS and racing Node regression files');
  assert.ok(rootInstall > 0 && rootInstall < discovery);
  assert.ok(workflow.slice(rootInstall, discovery).includes('npm ci --ignore-scripts --no-audit --no-fund'));
  assert.doesNotMatch(workflow, /pull_request_target|continue-on-error:/);
});
