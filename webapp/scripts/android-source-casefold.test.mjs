import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

const codeExt = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.json']);
const src = fileURLToPath(new URL('../src/', import.meta.url));

async function walk(root) {
  const names = await readdir(root, {withFileTypes:true});
  const children = await Promise.all(names.map(async entry => {
    const filename = path.join(root, entry.name);
    return entry.isDirectory() ? walk(filename) : entry.isFile() ? [filename] : [];
  }));
  return children.flat();
}

function collisions(files) {
  const stems = new Map();
  for (const file of [...files].sort()) {
    const ext = path.extname(file);
    if (!codeExt.has(ext)) continue;
    const stem = file.slice(0,-ext.length).toLowerCase();
    if (!stems.has(stem)) stems.set(stem,[]);
    stems.get(stem).push(file);
  }
  return [...stems.values()].filter(paths => paths.length > 1);
}

test('flags extensionless module ambiguity on case-insensitive Android build hosts', () => {
  assert.deepEqual(collisions(['map/Navigation.jsx', 'map/navigation.mjs']), [['map/Navigation.jsx', 'map/navigation.mjs']]);
  assert.deepEqual(collisions(['map/NavigationView.jsx', 'map/navigation.mjs']), []);
});

test('browser source is safe to resolve on case-insensitive Android build hosts', async () => {
  assert.deepEqual(collisions((await walk(src)).map(file => path.relative(src,file))), []);
});
