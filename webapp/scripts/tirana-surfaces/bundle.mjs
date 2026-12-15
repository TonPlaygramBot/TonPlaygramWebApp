import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const [out, base] = args.filter((arg) => arg !== '--racing');
const entry = args.includes('--racing') ? 'racing.ts' : 'capture.ts';
const git = (...args) => execFileSync('git', args, { cwd: dir, maxBuffer: 8e7 });
const files = base
  ? new Set(git('diff', '--name-only', base, '--', 'src/games').toString().split('\n'))
  : null;
await build({
  entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
  outfile: resolve(out),
  jsx: 'automatic',
  bundle: true,
  minify: true,
  alias: { splaytree: resolve(dir, 'node_modules/splaytree/dist/splaytree.js') },
  plugins: base
    ? [
        {
          name: 'base',
          setup(b) {
            b.onLoad({ filter: /\.(ts|mjs|tsx|js)$/ }, ({ path }) => {
              const name = 'webapp/' + relative(dir, path);
              if (files.has(name))
                return {
                  contents: git('show', base + ':' + name),
                  loader: path.endsWith('.ts') ? 'ts' : path.endsWith('.tsx') ? 'tsx' : 'js'
                };
            });
          }
        }
      ]
    : [],
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.BASE_URL': '"/"',
    'import.meta.env': '{}'
  }
});
