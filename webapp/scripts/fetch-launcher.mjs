import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { androidLauncher } from '../src/config/androidLauncher.js';

export async function fetchLauncher({ env = process.env, root = fileURLToPath(new URL('../', import.meta.url)), fetchImpl = fetch } = {}) {
  const launcher = androidLauncher(env.LAUNCHER_URL || env.VITE_LAUNCHER_URL, env.LAUNCHER_SHA256 || env.VITE_LAUNCHER_SHA256);
  if (!launcher) throw new Error('Set LAUNCHER_URL to a public HTTPS .apk URL and LAUNCHER_SHA256 to its SHA-256 digest.');

  const response = await fetchImpl(launcher.href);
  if (response.status !== 200 || !response.body || !response.url.startsWith('https://')) {
    throw new Error(`APK download failed (${response.status}).`);
  }

  // A launcher can be hundreds of MB. Stream outside public/ until verified.
  const temp = await mkdtemp(path.join(root, '.launcher-'));
  const output = path.join(root, 'public', 'tonplaygram-launcher.apk');
  try {
    const file = path.join(temp, 'launcher.apk');
    const hash = createHash('sha256');
    let header = Buffer.alloc(0);
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        if (header.length < 4) header = Buffer.concat([header, chunk.subarray(0, 4 - header.length)]);
        hash.update(chunk);
        yield chunk;
      }
    }, createWriteStream(file));
    if (header.toString('hex') !== '504b0304') throw new Error('Expected an APK archive.');
    if (hash.digest('hex') !== launcher.sha256) throw new Error('Launcher SHA-256 mismatch.');
    await mkdir(path.dirname(output), { recursive: true });
    await rename(file, output);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  return output;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.info(`Saved launcher to ${await fetchLauncher()}`);
}
