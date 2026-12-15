// Use the webapp loader for KalajaGate's TypeScript and local typeface JSON.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const web=createRequire(new URL('../../webapp/package.json',import.meta.url));
const entry=new URL('../../webapp/src/games/tirana-environment/MappedPerimeterWalls.ts',import.meta.url);
const fixture=await web('esbuild').build({
  entryPoints:[fileURLToPath(entry)],platform:'node',format:'esm',bundle:true,write:false,logLevel:'silent'
});
export const {MappedPerimeterWalls}=await import('data:text/javascript;base64,'+
  Buffer.from(fixture.outputFiles[0].contents).toString('base64'));
