import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';

const isPanorama = url => /\.(?:hdr|exr)(?:[?#]|$)/i.test(url);
const roomName = url => url.match(/\/HDRIs\/(?:hdr|exr)\/\d+k\/([^/]+)_\d+k\.(?:hdr|exr)/i)?.[1];
const json = value => JSON.stringify(value, null, 2) + '\n';

async function readOptional(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

// Both fresh imports and previously verified caches are valid build inputs.
// Only the output directory gets a reduced copy of the manifests. Preserve
// source checksums, aliases, and the original provider files on disk.
export async function arenaAssetFilter(publicDir) {
  const external = path.join(publicDir, 'assets/external');
  const [manifest, vendor, lock] = await Promise.all([
    readOptional(path.join(external, 'manifest.json')),
    readOptional(path.join(publicDir, 'assets/vendor-originals/manifest.json')),
    readOptional(new URL('./source-lock.json', import.meta.url))
  ]);
  const names = new Set([...Object.keys(lock.sourcePins), ...Object.keys(manifest?.urlMap || {})]
    .map(roomName).filter(Boolean));
  const retired = url => isPanorama(url) || names.has(
    url?.match(/^https:\/\/(?:api\.polyhaven\.com\/files|cdn\.polyhaven\.com\/asset_img\/thumbs)\/([\w-]+)(?:\.png)?(?:\?|$)/i)?.[1]
  );
  const skip = new Set();
  const copies = new Map();
  const retain = entry => {
    if (!retired(entry.sourceUrl)) return true;
    skip.add(entry.url);
    return false;
  };

  if (vendor?.assets?.some(entry => retired(entry.sourceUrl))) {
    vendor.assets = vendor.assets.filter(retain);
    copies.set('assets/vendor-originals/manifest.json', json(vendor));
  }
  // The offline importer keeps every checksum from previous releases even
  // when its newly generated runtime map already contains no environments.
  if (manifest?.sourcePins && Object.keys(manifest.sourcePins).some(retired)) {
    for (const url of Object.keys(manifest.sourcePins)) if (retired(url)) delete manifest.sourcePins[url];
    copies.set('assets/external/manifest.json', json(manifest));
  }
  if (manifest?.urlMap && Object.keys(manifest.urlMap).some(retired)) {
    // A stale or tampered map must still fail the build before we rewrite it.
    const mapping = await readOptional(path.join(external, 'url-map.json'));
    const script = await readFile(path.join(external, 'url-map.js'), 'utf8');
    const assignment = script.replace(/^\s*\/\*[\s\S]*?\*\//, '').trim()
      .match(/^self\.__TONPLAYGRAM_EXTERNAL_ASSETS__\s*=\s*(\{[\s\S]*\})\s*;?$/);
    if (!isDeepStrictEqual(mapping, manifest.urlMap) ||
        !assignment || !isDeepStrictEqual(JSON.parse(assignment[1]), manifest.urlMap)) {
      throw new Error('The external game asset runtime mappings differ from the completed import manifest.');
    }
    manifest.assets = manifest.assets.filter(retain);
    manifest.groups = manifest.groups.filter(group => !retired(group.sourceUrl));
    for (const url of Object.keys(manifest.urlMap)) if (retired(url)) delete manifest.urlMap[url];
    for (const url of Object.values(manifest.urlMap)) skip.delete(url);
    copies.set('assets/external/manifest.json', json(manifest));
    copies.set('assets/external/url-map.json', json(manifest.urlMap));
    copies.set('assets/external/url-map.js', 'self.__TONPLAYGRAM_EXTERNAL_ASSETS__ = ' + JSON.stringify(manifest.urlMap) + ';\n');
  }
  return { copies, exclude: file => isPanorama(file) || skip.has('/' + file) };
}
