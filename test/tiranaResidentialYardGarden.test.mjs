import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createYardGarden} from '../webapp/src/games/tirana-environment/yardGarden.ts';
import {RESIDENTIAL_YARD_ROWS} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';

const front = [0,0,12,0,1.25,2,3.2,1];
const side = [12,0,12,8,1.25,2,0,1];

test('garden crowns fit the reserved corner of every eligible plot and respect the near-cell budget',()=>{
  let total=0, planted=0, flowering=0;
  for(const row of RESIDENTIAL_YARD_ROWS) {
    const [ax,az,bx,bz,height,,gate]=row;
    if(!gate) continue;
    total++;
    const len=Math.hypot(bx-ax,bz-az), ux=(bx-ax)/len, uz=(bz-az)/len;
    const mesh=createYardGarden([row],ax,az);
    if(!mesh) continue;
    planted++;
    const {position,normal,color}=mesh.attributes;
    assert.ok(!mesh.index && position.count/3<=300 && position.count/3>=200);
    assert.ok(position.count===color.count && position.count===normal.count && color.normalized);
    let valid=true, high=-Infinity, blooms=false;
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i), z=position.getZ(i);
      const u=x*ux+z*uz, depth=z*ux-x*uz;
      valid &&= depth>=.19 && depth<=1.055 && u>.3 && len-u>.3 &&
        Math.abs(u-len/2)>gate/2+.4 && normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2>.99;
      blooms ||= color.getX(i)>.55;
      high=Math.max(high,position.getY(i));
    }
    if(blooms) flowering++;
    assert.ok(valid && high>height && Number.isFinite(mesh.boundingSphere.radius),String(row[7]));
    mesh.dispose();
  }
  assert.ok(planted/total>.65 && planted/total<.75);
  assert.ok(flowering/planted>.3 && flowering/planted<.7);
});

test('a return wall cannot spawn duplicates and each near cell owns independent buffers',()=>{
  assert.equal(createYardGarden([side, [0,0,5,0,1.3,2,3.2,4], [0,0,12,0,1.3,6,3,3]],0,0),null);
  const first=createYardGarden([front,side],0,0);
  const repeat=createYardGarden([front],0,0);
  const combined=createYardGarden([front,[20,0,32,0,1.25,2,3.2,2]],0,0);
  assert.ok(first && repeat && combined);
  for(const key of ['color','normal','position']) {
    assert.notEqual(first.attributes[key].array.buffer,repeat.attributes[key].array.buffer);
    assert.deepEqual(first.attributes[key].array,repeat.attributes[key].array);
  }
  assert.ok(combined.attributes.position.count>first.attributes.position.count);
  for(const g of [first,repeat,combined]) g.dispose();
});

test('terrain elevation uses WORLD metres while the merged vertices use cell-local coordinates',()=>{
  const row=[6410,0,6422,0,1.25,2,3.2,1];
  const g=createYardGarden([row],6410,0);
  const p=g.attributes.position;
  // The first stem starts on the ground, half a stem-width off its root.
  assert.ok(p.getX(0)>0 && p.getX(0)<12 && p.getY(0)>0);
  assert.ok(Math.abs(p.getY(0)-groundHeight(6410+p.getX(0)+.052,p.getZ(0)))<.001);
  g.dispose();
});
