/** Emit a standalone review map. No remote images, telemetry or runtime imports. */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {auditInventory} from './tirana-street-coverage.mjs';

export function streetIndex(world){
  const {totals,segments}=auditInventory(world);
  const {origin}=world;
  if(!segments.length || !Array.isArray(origin) || !Number.isFinite(origin[0]) || !Number.isFinite(origin[1]))
    throw Error('A street review requires at least one segment and a geographic origin');

  // Preserve short links and keep the entire inventory usable offline on mobile.
  // Each row stores both endpoints as signed millimetres, X/Z, little endian.
  const coords=Buffer.alloc(segments.length*16);
  const labels=new Map();
  for(const [i,s] of segments.entries()){
    const points=[...s.a,...s.b];
    for(let j=0;j<4;j++)coords.writeInt32LE(Math.round(points[j]*1000),i*16+4*j);
    for(const name of s.names){
      if(!labels.has(name))labels.set(name,[]);
      labels.get(name).push(i);
    }
  }
  const list=Array.from(labels).sort((a,b)=>a[0].localeCompare(b[0],'sq'));
  const payload=JSON.stringify({origin,totals,list,coords:coords.toString('base64')}).replaceAll('<','\\u003c');
  const template=readFileSync(new URL('./tirana-street-index.html',import.meta.url),'utf8');
  return template.replace('__SOURCE__',()=>payload);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {WORLD}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  process.stdout.write(streetIndex(WORLD));
}
