import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Run on the build Mac, before cap sync ios. WKWebView does not implement
// Android's interception of the paths in android-media.txt.
const origin = 'https://tonplaygram-bot.onrender.com';
const manifestPath = 'pwa/game-packs/tonplaygram-app.json';

async function valid(file, asset) {
  const stat = await lstat(file).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!stat) return false;
  if (!stat.isFile()) throw new Error('Expected regular file: ' + file);
  if (stat.size !== asset.size) return false;
  const hash = createHash('sha256');
  for await (const part of createReadStream(file)) hash.update(part);
  return hash.digest('hex') === asset.sha256;
}

async function download(file, asset, fetchImpl) {
  const temp = file + '.' + randomUUID() + '.part';
  await mkdir(path.dirname(file), { recursive: true });
  try {
    const response = await fetchImpl(origin + asset.url, {
      redirect: 'error', signal: AbortSignal.timeout(300000)
    });
    if (response.status !== 200 || !response.body) {
      throw new Error('HTTP ' + response.status + ' for ' + asset.url);
    }
    const hash = createHash('sha256');
    let size = 0;
    await pipeline(response.body, async function* (source) {
      for await (const chunk of source) {
        size += chunk.byteLength;
        if (size > asset.size) throw new Error('Media too large: ' + asset.url);
        hash.update(chunk);
        yield chunk;
      }
    }, createWriteStream(temp, { flags: 'wx' }));
    if (size !== asset.size || hash.digest('hex') !== asset.sha256) {
      throw new Error('Media checksum mismatch: ' + asset.url);
    }
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function restoreIosMedia(dist, fetchImpl = fetch) {
  const pack = JSON.parse(await readFile(path.join(dist, manifestPath), 'utf8'));
  const list = await readFile(path.join(dist, 'pwa/game-packs/android-media.txt'), 'utf8');
  const media = new Set(list.trim().split('\n'));
  if (pack.id !== 'tonplaygram-app' || !pack.assetCount || pack.assets.length !== pack.assetCount) {
    throw new Error('Invalid app manifest');
  }
  const seen = new Set();
  const jobs = pack.assets.map(asset => {
    const url = decodeURIComponent(asset.url);
    if (!url.startsWith('/') || url.startsWith('//') || /[\\\0\r\n?#]/.test(url) ||
        path.posix.normalize(url) !== url || url.split('/').map(encodeURIComponent).join('/') !== asset.url ||
        !Number.isSafeInteger(asset.size) || asset.size < 0 || !/^[a-f0-9]{64}$/.test(asset.sha256) || seen.has(url)) {
      throw new Error('Invalid asset path or digest: ' + asset.url);
    }
    seen.add(url);
    const remote = media.delete(url);
    if (remote && (!url.startsWith('/assets/') || !/\.(?:jpe?g|png|webp|avif|glb|gltf|bin|ktx2|dds|basis)$/i.test(url) ||
        asset.sourceUrl !== asset.url)) throw new Error('Invalid media: ' + url);
    return { asset, remote, file: path.join(dist, url.slice(1)) };
  });
  if (media.size || pack.assets.reduce((sum, a) => sum + a.size, 0) !== pack.totalBytes) {
    throw new Error('Incomplete media manifest');
  }
  let completed = 0;
  let failure;
  async function worker() {
    while (jobs.length && !failure) {
      const { asset, remote, file } = jobs.pop();
      try {
        if (!(await valid(file, asset))) {
          if (!remote) throw new Error('Damaged local bundle: ' + asset.url);
          await download(file, asset, fetchImpl);
        }
        if (++completed % 100 === 0) console.info('Verified', completed, '/', pack.assetCount);
      } catch (error) {
        failure = error;
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  if (failure) throw failure;
  return completed;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  console.info('Verified app files:', await restoreIosMedia(dist));
}
