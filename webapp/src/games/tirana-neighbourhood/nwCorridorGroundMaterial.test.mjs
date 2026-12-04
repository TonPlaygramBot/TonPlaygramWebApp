import {WORLD} from '../tiranastreets/shared/world.mjs';
import {WORLD as NOV} from '../tiranastreets-november/shared/world.mjs';
import assert from 'node:assert/strict';
import {nwCorridorGroundMaterialId as nw} from './nwCorridorGroundMaterial.mjs';
const classify=(world)=>{const out={}; for(const r of world.roads){const id=nw(r);if(!id)continue; const name=r.name+'|'+id;out[name]??={records:0,length:0};out[name].records++;out[name].length+=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);}for(const x of Object.values(out))x.length=Math.round(x.length);return Object.entries(out).sort(([a],[b])=>a.localeCompare(b));};
const p={name:'Rruga Dritan Hoxha',way:'1',a:[-2001,0],b:[-2000,1],tags:{surface:'asphalt'}};
assert.equal(nw(p),2);assert.equal(nw(p,true),0);
for(const patch of [{bridge:true},{tunnel:true},{layer:'1'},{walk:true},{cycle:true},{access:'no'},{tags:{}},{a:[0,0]},{name:'Unknown'},{tags:{surface:'gravel'}},{tags:{surface:'asphalt',bridge:'yes'}}])assert.equal(nw({...p,...patch}),0);
const s=classify(WORLD), n=classify(NOV);assert.deepEqual(s,n);assert.equal(s.length,13);assert.equal(s.reduce((sum,[_,v])=>sum+v.records,0),480);
