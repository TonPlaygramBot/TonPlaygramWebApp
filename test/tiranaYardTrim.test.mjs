import test from 'node:test';
import assert from 'node:assert/strict';
import {paintYard} from '../webapp/src/games/tirana-environment/YardArt.ts';
import {RESIDENTIAL_YARD_ROWS as rows} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {yardGatePlan} from '../webapp/src/games/tirana-environment/yardGatePlan.mjs';

test('pedestrian spindles bridge a real finger gap within the existing pier line on both windings',()=>{
  const hands=new Set(),styles=new Set();
  let count=0;
  for(const row of rows){
    const [ax,az,bx,bz,,style,gap,seed]=row;
    const length=Math.hypot(bx-ax,bz-az),door=yardGatePlan(length,gap,seed)?.wicket;
    if(!door)continue;
    const ux=(bx-ax)/length, uz=(bz-az)/length;
    const parts=[];
    paintYard(row,true,(x,y,z,w,h,d)=>{
      if(!(w===.099&&h===.19||w===.033&&h===.037||w===.137&&h===.032))return;
      const u=(x-ax)*ux+(z-az)*uz,v=(x-ax)*uz-(z-az)*ux;
      parts.push({u,y,w,front:v+d/2,back:v-d/2});
    });
    assert.equal(parts.length,3);
    const [plate,pin,lever]=parts.sort((a,b)=>a.front-b.front);
    assert.ok(Math.abs(plate.u-pin.u)<1e-6&&pin.y===lever.y);
    assert.ok(plate.back<pin.back&&plate.front>pin.back&&pin.front>lever.back);
    assert.ok(lever.back-plate.front>=.05);
    assert.ok(lever.front<=.15);
    assert.ok(Math.abs(lever.u-pin.u)+pin.w/2<lever.w/2);
    assert.ok(Math.abs(lever.u-door.center)+lever.w/2<door.width/2);
    assert.ok((lever.u-plate.u)*door.side>0);
    hands.add(door.side);styles.add(style);count++;
  }
  assert.deepEqual([hands.size,styles.size,count],[2,4,4532]);
});

test('close trim stays on its intended castings and off the distant proxies',()=>{
  for(const row of rows){
    const [, , , ,height, ,gate,seed]=row;
    const length=Math.hypot(row[2]-row[0],row[3]-row[1]);
    const wicket=yardGatePlan(length,gate,seed)?.wicket;
    for(const near of [true,false]){
      let sheets=0,drains=0,hinges=0,bases=0;
      paintYard(row,near,(x,y,z,w,h,d,yaw,tint)=>{
        if(Math.abs(d-.0575)<.00075&&w>.5&&h>.12){
          assert.ok(d===.057||d===.058);
          sheets++;
        }
        if(Math.hypot(h-.012,d-.122)<.001){
          assert.ok(Math.abs(w-gate+.18)<1e-6&&y+h/2<=.064);
          drains++;
        }
        if(Math.hypot(w-.054,h-.111,d-.103)<.001){
          assert.equal(tint,0x262828);hinges++;
        }
        if(w===.136&&h===.022&&d===.068){
          assert.ok(y+h/2>height-.161-.142/2);
          assert.ok(y-h/2>Math.min(1.064,height*.613)+.113);
          bases++;
        }
      });
      const expected=near&&gate?1:0;
      assert.deepEqual([sheets,drains,hinges,bases],[(wicket?3:2)*expected,expected,4*expected,2*expected]);
    }
  }
});
