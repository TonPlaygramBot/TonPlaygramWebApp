import { arenaAssetFilter } from './external-assets/retired-environments.mjs';
import { CAREER_TURI } from '../src/config/playerCharacter.js';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, lstat, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifestPath = 'pwa/game-packs/tonplaygram-app.json';
const mediaList = 'pwa/game-packs/android-media.txt';
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const gameMedia = /^\/assets\/(?:tirana-streets|tirana-city-game|kart-royale|snooker-royal|pool-royale|chess-tokens|table-tennis)\//;
const mediaExtension = /\.(?:jpe?g|png|webp|avif|glb|bin|ktx2|dds|basis)$/i;
const gameMediaThreshold = 128 * 1024;
// The playable rig and generated city geometry must match the client, even
// while the host is serving a different release or a connection drops.
const localModels = new Set([CAREER_TURI.url, '/assets/tirana-streets/street-furniture.glb']);

// The app manifest remains complete. WebView can request these exact media
// paths from its HTTPS origin. All entry points, scripts and maps stay local.
function launcherMedia(manifest) {
  if (manifest.id !== 'tonplaygram-app' || !manifest.assets?.length) {
    throw new Error('Build the complete app before preparing the Android launcher.');
  }
  const media = new Map();
  let externalCount = 0;
  for (const asset of manifest.assets) {
    const url = decodeURIComponent(asset.url);
    const external = url.startsWith('/assets/external/') && mediaExtension.test(url);
    // Only large game resources join the remote list. Keep app icons, sounds,
    // map data, decoders, scripts and every unrecognized directory in the APK.
    const largeGameAsset = gameMedia.test(url) && asset.size >= gameMediaThreshold &&
      (mediaExtension.test(url) || /\.gltf$/i.test(url));
    if (localModels.has(url) || (!external && !largeGameAsset)) continue;
    if (/[\\\r\n?#]/.test(url) || url.includes('..') || path.posix.normalize(url) !== url ||
        url.split('/').map(encodeURIComponent).join('/') !== asset.url || media.has(url) ||
        asset.sourceUrl !== asset.url || !/^[a-f0-9]{64}$/.test(asset.sha256) ||
        !Number.isSafeInteger(asset.size) || asset.size <= 0) {
      throw new Error(`Invalid Android media entry: ${asset.url}`);
    }
    if (external) externalCount++;
    media.set(url, asset);
  }
  if (!externalCount) throw new Error('No external media found in the complete application manifest.');
  return media;
}

export function inspectLauncher(manifest) {
  const media = launcherMedia(manifest);
  const totals = { bundledBytes: 0, externalBytes: 0, gameMediaBytes: 0, streamedFiles: media.size };
  for (const asset of manifest.assets) {
    if (!media.has(decodeURIComponent(asset.url))) totals.bundledBytes += asset.size;
    else if (asset.url.startsWith('/assets/external/')) totals.externalBytes += asset.size;
    else totals.gameMediaBytes += asset.size;
  }
  return totals;
}

async function verifyBundledAppFiles(directory, manifest, media) {
  if (!Number.isSafeInteger(manifest.assetCount) || manifest.assetCount !== manifest.assets.length ||
      !Number.isSafeInteger(manifest.totalBytes)) {
    throw new Error('Incomplete Android application manifest.');
  }
  let bytesInManifest = 0;
  let hasIndex = false;
  let hasRuntime = false;
  const seen = new Set();
  for (const asset of manifest.assets) {
    const url = decodeURIComponent(asset.url);
    if (!url.startsWith('/') || url.startsWith('//') || /[\\\r\n?#]/.test(url) ||
        path.posix.normalize(url) !== url || url.split('/').map(encodeURIComponent).join('/') !== asset.url ||
        seen.has(url) || !Number.isSafeInteger(asset.size) || asset.size < 0 || !/^[a-f0-9]{64}$/.test(asset.sha256)) {
      throw new Error(`Invalid bundled application manifest entry: ${asset.url}`);
    }
    seen.add(url);
    bytesInManifest += asset.size;
    if (media.has(url)) continue; // CI compares these omitted rows with the hosted manifest instead.
    if (url === '/index.html') hasIndex = true;
    if (/^\/assets\/.+\.[cm]?js$/i.test(url)) hasRuntime = true;
    const file = path.join(directory, url.slice(1));
    const info = await lstat(file).catch(error => {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
      throw error;
    });
    if (!info?.isFile() || info.size !== asset.size) {
      throw new Error(`Bundled Android file missing or wrong size: ${asset.url}`);
    }
    const digest = createHash('sha256');
    for await (const chunk of createReadStream(file)) digest.update(chunk);
    if (digest.digest('hex') !== asset.sha256) {
      throw new Error(`Bundled Android file SHA-256 mismatch: ${asset.url}`);
    }
  }
  if (!hasIndex || !hasRuntime || manifest.totalBytes !== bytesInManifest) {
    throw new Error('Incomplete Android application manifest.');
  }
}

export async function stageLauncher(distDir, stageDir) {
  const manifest = await readJson(path.join(distDir, manifestPath));
  const media = launcherMedia(manifest);
  // An offline staging job can bypass Vite's public asset filter. Reject an
  // unfiltered manifest before copying instead of desynchronizing its hashes.
  const { exclude, copies } = await arenaAssetFilter(distDir);
  if (copies.size || manifest.assets.some(asset => {
    const file = decodeURIComponent(asset.url).slice(1);
    return /^ProtestVideo\//i.test(file) || exclude(file);
  })) {
    throw new Error('Retired assets in Android input. Rebuild the filtered web distribution first.');
  }
  await verifyBundledAppFiles(distDir, manifest, media);
  await cp(distDir, stageDir, {
    recursive: true,
    filter: file => {
      const url = '/' + path.relative(distDir, file).split(path.sep).join('/');
      return !media.has(url) && !/\.apk$/i.test(url);
    }
  });
  await writeFile(path.join(stageDir, mediaList), [...media.keys()].join('\n') + '\n');
  return media.size;
}

export async function verifyHostedMedia(assetsDir, fetchImpl = fetch) {
  const { server } = await readJson(path.join(assetsDir, 'capacitor.config.json'));
  if (server?.androidScheme !== 'https' || !/^[\w.-]+$/.test(server.hostname || '') || server.url) {
    throw new Error('Android launcher requires a local shell with an HTTPS origin.');
  }
  const publicDir = path.join(assetsDir, 'public');
  const localManifest = await readJson(path.join(publicDir, manifestPath));
  const local = launcherMedia(localManifest);
  const paths = await readFile(path.join(assetsDir, 'public', mediaList), 'utf8');
  if (paths !== [...local.keys()].join('\n') + '\n') {
    throw new Error('Android media list differs from the synchronized manifest.');
  }
  await verifyBundledAppFiles(publicDir, localManifest, local);
  const response = await fetchImpl(`https://${server.hostname}/${manifestPath}`, {
    redirect: 'error', signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`Hosted app manifest unavailable (${response.status}).`);
  const hosted = launcherMedia(await response.json());
  for (const [url, asset] of local) {
    const remote = hosted.get(url);
    if (remote?.sha256 !== asset.sha256 || remote.size !== asset.size) {
      throw new Error(`Hosted media missing or changed: ${url}`);
    }
  }
  return local.size;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.includes('--inspect')) {
    console.info(inspectLauncher(await readJson(path.join(root, 'dist', manifestPath))));
  } else if (process.argv.includes('--check-host')) {
    const count = await verifyHostedMedia(path.join(root, 'android/app/src/main/assets'));
    console.info(`Matched ${count} media hashes in the hosted manifest.`);
  } else {
    const stageDir = path.join(root, 'android/build/launcher');
    await rm(stageDir, { recursive: true, force: true });
    const count = await stageLauncher(path.join(root, 'dist'), stageDir);
    console.info(`Android launcher will load ${count} media files from the web origin.`);
    execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android'], {
      cwd: root, env: { ...process.env, ANDROID_LAUNCHER: 'true' }, stdio: 'inherit'
    });
  }
}
