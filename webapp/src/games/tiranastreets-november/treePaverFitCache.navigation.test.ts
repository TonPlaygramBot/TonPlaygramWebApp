import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
import {TREE_PAVER_FIT_VERSION} from '../tirana-neighbourhood/sidewalkTreeSoil';
import {REVIEWED_TREE_PAVER_FITS,TREE_PAVER_FIT_CENSUS,TREE_PAVER_FIT_SHA256} from './treePaverFits.generated';
it('pins the full aligned modeled-city census to the exact 817 unique accepted poses',()=>{
 expect(REVIEWED_TREE_PAVER_FITS.version).toBe(TREE_PAVER_FIT_VERSION);
 expect(TREE_PAVER_FIT_CENSUS).toEqual({active:13429,owners:278,pavementCells:281,sidewalkCenters:1728,accepted:817});
 expect(REVIEWED_TREE_PAVER_FITS.rows).toHaveLength(817);
 expect(new Set(REVIEWED_TREE_PAVER_FITS.rows.map(([id])=>id)).size).toBe(817);
 expect(createHash('sha256').update(JSON.stringify(REVIEWED_TREE_PAVER_FITS.rows)).digest('hex')).toBe(TREE_PAVER_FIT_SHA256);
});
