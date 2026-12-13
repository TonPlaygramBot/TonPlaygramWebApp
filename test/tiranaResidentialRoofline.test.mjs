import test from 'node:test';
import assert from 'node:assert/strict';
import {roofGeometry,roofFor} from '../webapp/src/games/tirana-environment/yardRoofs.ts';

// One courtyard, with both polygon windings and all four starting corners.
const house={id:'corner',tags:{building:'yes'},h:3.2,heightSource:'unknown',
  p:[[0,0],[10,0],[10,8],[0,8]]};
const gate=[-1,-2,11,-2,1.4,0,3.2,7];

test('the vent foot straddles the roof surface and stays inside its height envelope',()=>{
  for (const reverse of [false,true]) for(const shift of [0,1,2,3]) {
    const source=house.p.slice(shift).concat(house.p.slice(0,shift));
    const b={...house,p:reverse?source.reverse():source};
    const roof=roofFor(b,7);
    const near=roofGeometry([[b,7,gate]],3,2,true);
    const {position,normal,color,uv}=near.attributes;
    assert.equal(position.count,164*3);
    for(const attr of [position,normal,color,uv]) {
      assert.equal(attr.count,position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    const eave=roof.eaves.find(p=>p[2]<0), peak=roof.ends[0];
    const slope=(peak[1]-eave[1])/(peak[2]-eave[2]);
    let above=false,below=false;
    for(let i=78;i<78+82*3;i++) {
      const x=position.getX(i)+3,y=position.getY(i),z=position.getZ(i)+2;
      assert.ok(x>0&&x<10&&z>0&&z<4);
      assert.ok(y<eave[1]+2.09);
      if(i<78+24) {
        const offset=y-eave[1]-(z-eave[2])*slope;
        assert.ok(Math.abs(offset)<.024);
        if(offset>0)above=true;
        if(offset<0)below=true;
      }
    }
    assert.ok(above&&below);
    for(let i=78+80*3;i<78+82*3;i++) assert.ok(normal.getY(i)>.999);
    near.dispose();
  }
});

test('near detail respects the yard identity, seed variation, distance and protected roofs',()=>{
  const build=(seed,front,near=true)=>roofGeometry([[house,seed,front]],0,0,near);
  const vent=build(7,gate);
  const metal=build(33,[...gate.slice(0,7),33]);
  const far=build(7,gate,false);
  const other=build(7,[...gate.slice(0,7),33]);
  const miss=build(7,[...gate.slice(0,6),0,7]);
  const again=build(7,gate);
  assert.equal(far.attributes.position.count,66);
  assert.equal(other.attributes.position.count,126);
  assert.equal(miss.attributes.position.count,126);
  assert.equal(metal.attributes.position.count,82*3);
  assert.deepEqual(vent.attributes.position.array,again.attributes.position.array);
  assert.equal(roofGeometry([[{...house,roofShape:'pitched'},7,gate]],0,0,true),null);
  for(const geometry of [vent,metal,far,other,miss,again])geometry.dispose();
});

test('the same street side is selected after rotating and translating to another cell',()=>{
  const offset=[-720,360];
  const rotate=([x,z])=>[offset[0]+z,offset[1]-x];
  const shifted={...house,p:house.p.map(rotate)};
  const street=[...rotate(gate),...rotate(gate.slice(2)),...gate.slice(4)];
  const a=roofGeometry([[house,7,gate]],0,0,true);
  const b=roofGeometry([[shifted,7,street]],...offset,true);
  const {position:p}=a.attributes,{position:q}=b.attributes;
  assert.equal(q.count,p.count);
  const dy=q.getY(0)-p.getY(0);
  for(let i=0;i<p.count;i++) {
    assert.ok(Math.abs(q.getX(i)-p.getZ(i))<1e-5);
    assert.ok(Math.abs(q.getZ(i)+p.getX(i))<1e-5);
    assert.ok(Math.abs(q.getY(i)-p.getY(i)-dy)<1e-5);
  }
  a.dispose();
  b.dispose();
});
