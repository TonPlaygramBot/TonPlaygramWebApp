// Input: raw software CityRenderer fullCensus JSON produced with the fit cache
// omitted from a disposable QA checkout. Never generate from visual samples or
// from a run using the production cache. The game rechecks live pavement.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const [input, revision, option] = process.argv.slice(2);
if (!input || !/^[0-9a-f]{40}$/.test(revision ?? '') || (option && option !== '--check')) {
  throw Error('Usage: node scripts/generate-tirana-paver-fits.mjs FULL-CENSUS.json REVISION [--check]');
}
const report = JSON.parse(await readFile(input, 'utf8'));
const { totals, metrics } = report;
if (!totals || !Array.isArray(metrics) || !totals.accepted ||
    metrics.length !== totals.ownerCells || totals.qualifiedCenters <= totals.accepted ||
    metrics.reduce((n,c)=>n+c.qualifiedCenters,0) !== totals.qualifiedCenters) {
  throw Error('Expected a full uncached pavement-owner census.');
}
const rows = metrics.flatMap(({ sites }) =>
  sites.map(({ id, x, z, half, offsetX, offsetZ, angle }) => [id, x, z, half, offsetX, offsetZ, angle]));
rows.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
if (rows.length!==totals.accepted || new Set(rows.map(r=>r[0])).size!==rows.length ||
    rows.some(([id, x,z,half,offsetX,offsetZ,angle])=>
      typeof id!=='string'||!id||![x,z,half,offsetX,offsetZ,angle].every(Number.isFinite)||
      !(half>=.28&&half<=.62&&Math.round(half*1000)/1000===half)||Math.hypot(offsetX,offsetZ)>.1300001||Math.abs(angle)>Math.PI*.25+1e-7)) {
  throw Error('Unstable root positions or unsupported fit dimensions in input.');
}
const digest=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const t=totals;
const data=[
 '// Verified position cache; geometry is still clipped and built from live donors.',
 '// Generated from the aligned complete-world owner/pavement census on '+revision.slice(0,7)+'.',
 '// Schema changes or shifted roots fail closed. Do not hand-edit the rows.',
 "import {type TreePaverFit,type TreePaverFitCache} from '../tirana-neighbourhood/sidewalkTreeSoil';",
 "export const TREE_PAVER_FIT_SNAPSHOT='"+revision+"';",
 'export const TREE_PAVER_FIT_CENSUS={active:'+t.activeRendererRoots+',owners:'+t.ownerCells+',pavementCells:'+t.pavementCells+',sidewalkCenters:'+t.qualifiedCenters+',accepted:'+t.accepted+'};',
 "export const TREE_PAVER_FIT_SHA256='"+digest+"';",
 'const rows:readonly TreePaverFit[]=[',
 ...rows.map(r=>' '+JSON.stringify(r)+','),
 '];',
 'export const REVIEWED_TREE_PAVER_FITS:TreePaverFitCache={',
 " version:'tirana-aligned-paver-v1', rows,",
 '};',
 '',
].join('\n');
const output=fileURLToPath(new URL('../src/games/tiranastreets-november/treePaverFits.generated.ts',import.meta.url));
if(option==='--check'){
 if(await readFile(output,'utf8')!==data)throw Error('Committed tree-fit rows do not match the aligned census.');
}else await writeFile(output,data);
console.log('Tirana tree-fit rows:',rows.length,'SHA-256:',digest);
