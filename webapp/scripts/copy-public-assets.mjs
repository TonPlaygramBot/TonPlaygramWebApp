import { copyFile, link, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { arenaAssetFilter } from './external-assets/retired-environments.mjs';

// External game assets are immutable build inputs. Hard links avoid keeping two
// copies of a multi-gigabyte download on the build machine; hosts still receive
// ordinary files. Other public files can be rewritten after bundling, so copy them.
export async function copyPublicAssets(publicDir, outDir, emittedFiles = []) {
  const externalRoot = path.join(publicDir, 'assets', 'external') + path.sep;
  const { exclude, copies } = await arenaAssetFilter(publicDir);
  const emittedPaths = new Set(emittedFiles);
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const source = path.join(directory, entry.name);
      const relative = path.relative(publicDir, source);
      // Retired wall media must not ship in the full-app download.
      if (relative.split(path.sep)[0].toLowerCase() === 'protestvideo') continue;
      // Vite normally copies public files before emitting transformed entries.
      // This post-build copy must preserve those emitted entries, including
      // index.html, when a public file has the same output path.
      const file = relative.split(path.sep).join('/');
      if (emittedPaths.has(file) || exclude(file)) continue;
      const target = path.join(outDir, relative);
      if (entry.isDirectory()) {
        await mkdir(target, { recursive: true });
        await walk(source);
      } else if (entry.isFile()) {
        await mkdir(path.dirname(target), { recursive: true });
        if (copies.has(file)) {
          // Never write through a previous hard link to the original manifest.
          await rm(target, { force: true });
          await writeFile(target, copies.get(file));
          continue;
        }
        if (source.startsWith(externalRoot)) {
          try { await link(source, target); continue; }
          catch (error) {
            if (error.code === 'EEXIST') {
              // A repeated output pass may already contain a public copy. Unlink
              // that destination before replacing it: copying over a hard link
              // could otherwise overwrite the immutable source itself.
              await rm(target, { force: true });
              try { await link(source, target); continue; }
              catch (retryError) { error = retryError; }
            }
            if (!['EXDEV', 'EPERM', 'ENOTSUP', 'EACCES'].includes(error.code)) throw error;
          }
        }
        await copyFile(source, target);
      }
    }
  }
  await walk(publicDir);
}

export function copyPublicAssetsPlugin() {
  let config;
  return {
    name: 'tonplaygram-copy-public-assets',
    apply: 'build',
    configResolved(resolved) { config = resolved; },
    async writeBundle(_output, bundle) {
      if (config.publicDir) await copyPublicAssets(config.publicDir, path.resolve(config.root, config.build.outDir), Object.keys(bundle));
    }
  };
}
