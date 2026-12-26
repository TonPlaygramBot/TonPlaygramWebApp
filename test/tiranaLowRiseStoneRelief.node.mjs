import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../webapp/src/games/tirana-neighbourhood/lowRiseRelief.ts',import.meta.url),'utf8');
const block=source.slice(source.indexOf('float skirt=.135+.016*style;'),source.indexOf('float relief=max(stoneRelief'));
assert.ok(block.startsWith('float skirt=')&&block.includes('stoneRelief='));
const max=Math.max,abs=Math.abs,floor=Math.floor;
const fract=x=>x-floor(x),step=(edge,x)=>Number(x>=edge);
const smoothstep=(lo,hi,x)=>{if(lo===hi)return step(lo,x);const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return t*t*(3-2*t);};
const stone=new Function('bay','y','ax','ay','seed','style','step','fract','floor','abs','max','smoothstep',
 block.replace(/\bfloat\b/g,'let')+'return stoneRelief;');
const evaluate=(x,y,ax,ay,seed)=>stone({x},y,ax,ay,seed,seed%4,step,fract,floor,abs,max,smoothstep);
test('stone joints remain bounded, ordinary skirt only and coarsely filtered',()=>{
 let positives=0;
 for(let seed=0;seed<16;seed++){
   const cap=.135+.016*(seed%4);
   for(const [ax,ay] of [[.0001,.0001],[.001,.0017],[.004,.0068],[.012,.0204]]){
     for(let i=0;i<200;i++)for(let j=0;j<=100;j++){
       const y=j/100,x=i/100;
       const h=evaluate(x,y,ax,ay,seed);
       assert.ok(Number.isFinite(h)&&h>=0&&h<=.014+1e-9);
       if(y<=0||y>=cap||ax*5>=.03||ay>=.012)assert.equal(h,0);
       if(h>0)positives++;
     }
   }
 }
 assert.ok(positives>0);
});
test('height is continuous at cap, foot and staggered course junction',()=>{
 for(let seed=0;seed<16;seed++){
   const cap=.135+.016*(seed%4);
   for(let i=0;i<100;i++)for(const y of [0,cap/2,cap]){
     const a=evaluate(i/100,y-1e-8,.001,.0017,seed),b=evaluate(i/100,y+1e-8,.001,.0017,seed);
     assert.ok(Math.abs(a-b)<1e-5);
   }
 }
});
test('existing facade gates restrict relief to ordinary shell and ready maps',async()=>{
 const host=await readFile(new URL('../webapp/src/games/tirana-neighbourhood/facadePhotomaterials.ts',import.meta.url),'utf8');
 assert.match(host,/if\(packedFinish>=256\. && closeDetail>0\. && coverage<1\.\)/);
 assert.match(host,/if\(useOrdinaryPlaster && \(abs\(sourceFinish-4\.\)<\.5 \|\| abs\(sourceFinish-6\.\)<\.5\)\)/);
 assert.match(host,/ordinaryWallReliefMask=closeDetail\*\(1\.-smoothstep\(\.001,\.10,coverage\)\)/);
});
