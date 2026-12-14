import {test} from 'node:test';
import assert from 'node:assert/strict';
import {yardGatePlan} from '../webapp/src/games/tirana-environment/yardGatePlan.mjs';
import {paintYard} from '../webapp/src/games/tirana-environment/YardArt.ts';
import {RESIDENTIAL_YARD_ROWS as rows} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {fenceCloseUp} from '../webapp/src/games/tirana-environment/perimeterFinishes.ts';

test('wickets stay on the unplanted side of a wide driveway and leave an outer wall bay',()=>{
  const widths=new Set(),sides=new Set(),styles=new Set();
  let count=0, gardens=0, paired=0;
  for(const [ax,az,bx,bz,,style,gate,seed] of rows){
    const length=Math.hypot(bx-ax,bz-az);
    const plan=yardGatePlan(length,gate,seed);
    if(!gate){assert.equal(plan,undefined);continue;}
    assert.deepEqual(plan,yardGatePlan(length,gate,seed));
    if(plan?.garden)gardens++;
    if(!plan?.wicket)continue;
    const {side,center,width,pitch,inner}=plan.wicket;
    count++;
    sides.add(side);widths.add(width);styles.add(style);
    assert.ok((length-gate)/2-pitch>=1.25);
    assert.ok(Math.abs(center-length/2)-width/2>=gate/2+.275);
    assert.ok(Math.abs(inner-(length/2+side*(gate/2+.151)))<1e-9);
    if(plan.garden){
      const {origin,span}=plan.garden;
      assert.ok((origin-length/2)*side<0);
      assert.ok(Math.abs(center-origin)-width/2-span/2>gate);
      paired++;
    }
  }
  // acca560 brought the base pack to 5,736 entrances. Its two new
  // driveways both have wickets and one has a planted corner.
  assert.deepEqual([count,gardens,paired],[4532,3975,3149]);
  assert.equal(styles.size,4);assert.equal(sides.size,2);assert.equal(widths.size,3);
  for(const args of [[NaN,3,17],[12,Infinity,17],[10,3,NaN],[7.35,3.3,152],[12,0,1]]){
    assert.equal(yardGatePlan(...args)?.wicket,undefined);
  }
});

test('both driveway leaves survive distance culling, with a separate threshold and handle at each side door',()=>{
  for(const row of rows){
    const [ax,az,bx,bz,,,gate,seed]=row;
    if(!gate)continue;
    const length=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/length,uz=(bz-az)/length;
    const gatePlan=yardGatePlan(length,gate,seed)?.wicket;
    for(const near of [false,true]){
      let leaves=0,count=0,sills=0,grips=0,doors=0,drains=0,facets=0;
      paintYard(row,near,(x,y,z,w,h,d)=>{
        const u=(x-ax)*ux+(z-az)*uz, v=(z-az)*ux-(x-ax)*uz;
        count++;
        if(v>.18 && y>.1)leaves|=u<length/2?1:2;
        if(d===.122 && h===.012 && v<0){
          assert.ok(Math.abs(u-length/2)<1e-5);
          assert.ok(w<gate && y+h/2<.07);
          drains++;
        }
        if(!gatePlan) return;
        const {center,width}=gatePlan;
        if(Math.abs(u-center)<1e-5){
          if(w===width && h===.055 && d===.243)sills++;
          if(d===.09 && y===h/2)doors++;
        }
        // No filler strip should be drawn through a closed pedestrian gate.
        if(Math.abs(u-center)<width/2){
          assert.ok(d<.15 || h<=.055);
          if(h===.018 && d===.018 && v<-.03)facets++;
          if(v<-.06 && w===.137 && h===.032)grips++;
        }
      });
      assert.equal(leaves,3);
      assert.equal(drains,near?1:0);
      assert.equal(facets,near&&gatePlan?8:0);
      if(!near)assert.ok(count<=9);
      if(gatePlan)assert.deepEqual([doors,sills,grips],near?[0,1,1]:[1,0,0]);
    }
  }
});

test('forged metal pickets have alternating, mirrored facets inside the original triangle budget',()=>{
  const geometry=fenceCloseUp('metal-rail');
  try{
    const {position:p,normal:n}=geometry.attributes;
    const tips=new Map();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i);
      if(Math.abs(x)<.41 && y>.86 && p.getZ(i)===0){
        tips.set(x,y);
        assert.ok(n.getY(i)>0);
      }
    }
    assert.equal(tips.size,10);
    for(const [x,y] of tips)assert.equal(tips.get(-x),y);
    assert.ok(new Set(tips.values()).size>=4);
    assert.ok(geometry.index.count/3<=252);
  }finally{geometry.dispose();}
});
