// The September refactor was a rename/preservation contract, not a ban on
// subsequent, deliberately reviewed product changes. Both snapshots are pinned.
// No environment variable or workflow input can select an arbitrary baseline.
import { spawnSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REGION_SOURCE_POLICY = Object.freeze({
  historicalCommit: '1c8520c618f4c2922ffc669e869315d2aa143b01',
  reviewedCommit: '3caf5ed2fa2fe332f9ce4b922b07aaee1f351187',
  paths: Object.freeze([
    Object.freeze({
      path: 'webapp/src/games/tirana-expansion/BaseWorldEnhancements.ts',
      historicalBlob: '209b115fcd9e7d7c9016dc28b650d547389563a1',
      reviewedBlob: '2fdf7fed95a2d45631ad7eec0676a05b7fb61b25',
    }),
    Object.freeze({
      path: 'webapp/src/games/tiranastreets/map/CityMapCore.tsx',
      historicalBlob: '8aba7d1b3a21f20d268fe3b7fc7e3844a69800b5',
      reviewedBlob: '7473bce00b467e2436de06aafa37a230daa23753',
    }),
  ]),
});

function sha(value, label) {
  if (typeof value !== 'string' || !/^[0-9a-f]{40}$/.test(value) || /^0{40}$/.test(value)) {
    throw new Error(`${label} must be a nonzero full Git SHA`);
  }
  return value;
}

function git(dir, ...args) {
  const result = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    throw new Error(`Git ${args.join(' ')} failed in ${dir}: ${result.stderr || result.error || result.status}`);
  }
  return result.stdout.trim();
}

function checkout(dir, expected, label) {
  const root = realpathSync(dir);
  if (realpathSync(git(root, 'rev-parse', '--show-toplevel')) !== root) {
    throw new Error(`${label} is not a separate repository root`);
  }
  if (git(root, 'rev-parse', '--verify', 'HEAD') !== expected || git(root, 'cat-file', '-t', expected) !== 'commit') {
    throw new Error(`${label} checkout is not the expected commit ${expected}`);
  }
  return root;
}

function pinnedFile(dir, path, expected, label) {
  const [mode, type, blob] = git(dir, 'ls-tree', 'HEAD', '--', path).split(/\s+/);
  if (mode !== '100644' || type !== 'blob' || blob !== expected ||
      git(dir, 'cat-file', '-t', expected) !== 'blob') {
    throw new Error(`${label}: protected tree entry ${path} differs from reviewed blob ${expected}`);
  }
  if (!lstatSync(resolve(dir, path)).isFile() ||
      git(dir, 'hash-object', '--no-filters', '--', path) !== expected) {
    throw new Error(`${label}: protected working file ${path} differs from its tree entry`);
  }
  return blob;
}

// Policy injection is for local, real-Git fixture tests only. The command entry
// point below always uses the immutable checked-in policy.
export function verifyRegionSourceContract({
  candidateDir, historicalDir, baseDir, eventName, candidateSha, prBaseSha,
}, policy = REGION_SOURCE_POLICY) {
  const historicalSha = sha(policy.historicalCommit, 'Historical checkpoint');
  const reviewedSha = sha(policy.reviewedCommit, 'Reviewed checkpoint');
  const testedSha = sha(candidateSha, 'Tested commit');
  if (!['pull_request', 'push', 'workflow_dispatch'].includes(eventName)) {
    throw new Error(`Unsupported source-contract event: ${eventName}`);
  }
  // Manual dispatch and the legacy push trigger never compare against HEAD.
  const baseSha = eventName === 'pull_request' ? sha(prBaseSha, 'Event PR base') : reviewedSha;
  const historical = checkout(historicalDir, historicalSha, 'Historical');
  const base = checkout(baseDir, baseSha, 'Base');
  const candidate = checkout(candidateDir, testedSha, 'Candidate');
  if (new Set([historical, base, candidate]).size !== 3) {
    throw new Error('Historical, base and candidate roots must be separate');
  }
  if (eventName === 'pull_request') {
    // Read the raw commit header, which exposes parent SHAs even in a shallow
    // checkout of the synthetic merge. Do not compare a fork head or moving ref.
    const headers = git(candidate, 'cat-file', '-p', testedSha).split('\n\n', 1)[0];
    const parents = headers.split('\n').filter(line => line.startsWith('parent ')).map(line => line.slice(7));
    if (parents.length !== 2 || parents[0] !== baseSha) {
      throw new Error('Tested PR merge commit does not have the event base as its first parent');
    }
  }
  return policy.paths.map(({ path, historicalBlob, reviewedBlob }) => ({
    path,
    historical: pinnedFile(historical, path, sha(historicalBlob, 'Historical blob'), 'Historical'),
    base: pinnedFile(base, path, sha(reviewedBlob, 'Reviewed blob'), 'Base'),
    candidate: pinnedFile(candidate, path, reviewedBlob, 'Candidate'),
  }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = verifyRegionSourceContract({
      candidateDir: process.cwd(),
      historicalDir: resolve('.ci-region-contract/original'),
      baseDir: resolve('.ci-region-contract/base'),
      eventName: process.env.GITHUB_EVENT_NAME,
      candidateSha: process.env.GITHUB_SHA,
      prBaseSha: process.env.TIRANA_PR_BASE_SHA,
    });
    console.log(JSON.stringify(result, null, 2));
    console.log('Historical preservation and reviewed candidate source scope verified.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
