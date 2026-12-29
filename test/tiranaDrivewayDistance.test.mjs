import test from 'node:test';
import assert from 'node:assert/strict';
import {paintYard} from '../webapp/src/games/tirana-environment/YardArt.ts';
import {DISTANT_IRON} from '../webapp/src/games/tirana-environment/yardGatePlan.mjs';
import {RESIDENTIAL_YARD_ROWS as rows} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../webapp/src/games/tirana-environment/yardInfillData.mjs';

// Separating axes for the folded leaves and their upright jambs.
function joins([x,y,z,w,h,d,yaw],[u,v,t,W,H,D,turn]){
  if(Math.abs(y-v)*2>=h+H)return false;
  for(const angle of [yaw,yaw+Math.PI/2,turn,turn+Math.PI/2]){
    const span=Math.abs(Math.cos(angle-yaw))*w+Math.abs(Math.sin(angle-yaw))*d
      +Math.abs(Math.cos(angle-turn))*W+Math.abs(Math.sin(angle-turn))*D;
    if(Math.abs((x-u)*Math.cos(angle)-(z-t)*Math.sin(angle))*2>=span)return false;
  }
  return true;
}

test('distant driveway leaves still meet their own supports when the hinge hardware drops out',()=>{
  let count=0;
  for(const row of rows){
    if(!row[6])continue;
    const parts=[];
    paintYard(row,false,(...p)=>parts.push(p));
    assert.equal(parts.length,9);
    const jambs=parts.filter(p=>p[5]===.243 || p[5]===.09);
    const leaves=parts.filter(p=>[.061,DISTANT_IRON.cross,DISTANT_IRON.pickets].includes(p[5]));
    assert.equal(leaves.length,2);
    assert.equal(jambs.length,2);
    for(const leaf of leaves)assert.equal(jambs.filter(j=>joins(leaf,j)).length,1,String(row[7]));
    count++;
  }
  assert.ok(count>5700);
});

test('distant iron spans meet both plinths and the near top rail height across the city',()=>{
  let count=0;
  const local=new Set([1591886907,1591863842]);
  for(const row of rows){
    const [,,,,height,style,gap,seed]=row;
    if(!gap || ![0,2].includes(style))continue;
    const parts=[];
    paintYard(row,false,(...p)=>parts.push(p));
    const rail=style===0 ? DISTANT_IRON.bars : DISTANT_IRON.lattice;
    const leaf=style===0 ? DISTANT_IRON.pickets : DISTANT_IRON.cross;
    assert.equal(parts.filter(p=>p[5]===leaf).length,2);
    const panels=parts.filter(p=>p[5]===rail);
    assert.equal(panels.length,2);
    for(const [x,y,z,w,h] of panels){
      const base=parts.find(p=>p[5]===.194 && p[0]===x && p[2]===z && p[3]===w);
      assert.ok(base);
      assert.ok(Math.abs(y-h*.5-base[4])<1e-8);
      assert.ok(Math.abs(y+h*.5-(height-.141+.0265))<1e-8);
    }
    local.delete(seed);
    count++;
  }
  assert.ok(count>2800);
  assert.equal(local.size,0);
});

test('side and rear walls retain the full grille between both piers at distance',()=>{
  for(const [batch,expected] of [[rows,5004],[YARD_INFILL_ROWS,22943]]){
    let count=0;
    for(const row of batch){
      const [ax,az,bx,bz,height,style,gate]=row;
      if(gate||![0,2].includes(style))continue;
      const parts=[];
      paintYard(row,false,(...p)=>parts.push(p));
      const profile=style===0?DISTANT_IRON.bars:DISTANT_IRON.lattice;
      const rail=parts.find(p=>p[5]===profile);
      const base=parts.find(p=>p[5]===.194);
      const piers=parts.filter(p=>p[5]===.243);
      assert.equal(parts.length,5);
      assert.equal(piers.length,2);
      assert.ok(piers.every(p=>joins(rail,p)));
      assert.ok(Math.abs(rail[3]-Math.hypot(bx-ax,bz-az)+.268)<1e-7);
      assert.ok(Math.abs(rail[1]-rail[4]/2-base[4])<1e-7);
      assert.ok(Math.abs(rail[1]+rail[4]/2-(height-.141+.0265))<1e-7);
      count++;
    }
    assert.equal(count,expected);
  }
});
