import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const s=await readFile(new URL('../webapp/src/games/tirana-neighbourhood/UrbanRoadCells.ts',import.meta.url),'utf8');
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function slope(x,dx,dy){const along=x/.96,signedCut=(along+.5-Math.floor(along+.5)-.5)*.96;
 const spread=clamp(dx,.001,.16),rim=1-smooth(.006,.023+spread,Math.abs(Math.abs(signedCut)-.019));
 const fade=1-smooth(.023,.11,Math.max(spread,dy));
 return -.31*clamp(signedCut/Math.max(.006,spread),-1,1)*rim*fade;}
test('curb relief is symmetric, periodic, bounded and disappears beyond coarse footprint',()=>{
 for(const dx of [.001,.005,.01,.02,.05,.11,.16])for(const dy of [.001,.005,.01,.02,.05,.11,.16])for(let i=-480;i<=480;i++){
  const x=i*.002,h=slope(x,dx,dy);
  assert.ok(Number.isFinite(h)&&Math.abs(h)<=.31+1e-10);
  assert.ok(Math.abs(h+slope(-x,dx,dy))<1e-10);
  assert.ok(Math.abs(h-slope(x+.96,dx,dy))<1e-10);
  if(dx>=.11||dy>=.11) assert.equal(Math.abs(h),0);
 }
 assert.equal(Math.abs(slope(0,.001,.001)),0);
});
test('shader attaches normal slope to existing curb face branch only',()=>{
 const start=s.indexOf('vec3 tone=tiranaPavingEdge(urbanCorridorTone(tilePoint)');
 const block=s.slice(start,s.indexOf('if(slab)',start));
 assert.match(block,/if\(curbFace\)\{\s*float along=vPaving.x\/\.96;/);
 assert.match(block,/pavementTilt.x-=\.31\*clamp\(signedCut\/max\(\.006,spread\),-1\.,1\.\)\*rim\*fade;/);
 assert.match(s,/v20-curb-relief/);
});
