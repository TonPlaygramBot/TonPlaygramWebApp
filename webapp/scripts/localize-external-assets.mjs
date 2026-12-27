import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEBAPP = fileURLToPath(new URL('../', import.meta.url));
export async function readExternalAssetMap(root = WEBAPP) {
  try {
    const map = JSON.parse(await readFile(path.join(root, 'public/assets/external/url-map.json'), 'utf8'));
    // The existing Pool table probes this optional local import before its exact
    // CDN original. Point that probe at the verified bundled original as well.
    const showood = map['https://cdn.jsdelivr.net/gh/ekiefl/pooltool@main/pooltool/models/table/seven_foot_showood/seven_foot_showood.glb'];
    if (showood) map['/models/pool-royale/showood-seven-foot/seven_foot_showood.glb'] = showood;
    return map;
  }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

const compiledAssetMaps = new WeakMap();
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compileAssetMap(map) {
  const entries = Object.entries(map).sort((a, b) => b[0].length - a[0].length);
  const replacements = new Map();
  for (const [source, target] of entries) {
    replacements.set(source, target);
    if (source.includes('/')) replacements.set(source.replaceAll('/', '\\/'), target.replaceAll('/', '\\/'));
  }
  // A single expression with thousands of full URLs is expensive to compile
  // and runs even on modules that contain no assets. Scan for short prefixes
  // and walk a literal trie only at candidate offsets. Remember the deepest
  // terminal for URLs that share a prefix (e.g. a model and its sidecar).
  const root = new Map();
  const prefixes = new Set();
  for (const literal of replacements.keys()) {
    if (!literal) continue;
    prefixes.add(literal.slice(0, 8));
    let node = root;
    for (let i = 0; i < literal.length; i++) {
      const ch = literal[i];
      if (!node.has(ch)) node.set(ch, new Map());
      node = node.get(ch);
    }
    node.set(null, literal);
  }
  const matcher = prefixes.size ? new RegExp([...prefixes].map(escapeRegExp).join('|'), 'g') : null;
  function scan(code, detectOnly = false) {
    if (!matcher) return detectOnly ? false : code;
    let output = '', start = 0;
    matcher.lastIndex = 0;
    for (let match; (match = matcher.exec(code));) {
      let node = root, literal;
      for (let i = match.index; i < code.length; i++) {
        node = node.get(code[i]);
        if (!node) break;
        if (node.has(null)) literal = node.get(null);
      }
      if (!literal) {
        matcher.lastIndex = match.index + 1;
        continue;
      }
      if (detectOnly) return true;
      output += code.slice(start, match.index) + replacements.get(literal);
      start = matcher.lastIndex = match.index + literal.length;
    }
    return detectOnly ? false : start ? output + code.slice(start) : code;
  }
  const chained = [...replacements.values()].some(target => scan(target, true));
  return { entries, scan, chained };
}

export function replaceExternalAssetUrls(code, map) {
  let compiled = compiledAssetMaps.get(map);
  if (!compiled) {
    compiled = compileAssetMap(map);
    compiledAssetMaps.set(map, compiled);
  }
  const { entries, scan, chained } = compiled;
  if (chained) {
    let output = code;
    for (const [source, target] of entries) {
      output = output.split(source).join(target);
      output = output.split(source.replaceAll('/', '\\/')).join(target.replaceAll('/', '\\/'));
    }
    return output;
  }
  return scan(code);
}

export function localizeExternalAssetPlugin() {
  let map = {};
  return {
    name: 'tonplaygram-local-game-assets',
    enforce: 'pre',
    async buildStart() { map = await readExternalAssetMap(); },
    transform(code, id) {
      if (id.includes('node_modules') || !/\.[cm]?[jt]sx?(?:\?|$)/.test(id)) return null;
      const local = replaceExternalAssetUrls(code, map);
      return local === code ? null : { code: local, map: null };
    },
    transformIndexHtml(html) { return replaceExternalAssetUrls(html, map); }
  };
}

export async function localizeBuiltExternalAssets(distDir) {
  const map = await readExternalAssetMap();
  const walk = async directory => {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, item.name);
      if (item.isDirectory()) {
        if (file === path.join(distDir, 'assets', 'external')) continue;
        await walk(file);
      } else if (/\.(?:html|css|js|json)$/i.test(item.name) &&
                 !file.includes(`${path.sep}pwa${path.sep}`) && item.name !== 'service-worker.js') {
        const original = await readFile(file, 'utf8');
        const result = replaceExternalAssetUrls(original, map);
        if (result !== original) await writeFile(file, result);
      }
    }
  };
  await walk(distDir);
}
