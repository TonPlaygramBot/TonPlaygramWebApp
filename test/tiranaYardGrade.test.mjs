import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paintYard} from '../webapp/src/games/tirana-environment/YardArt.ts';
import {onYardGrade} from '../webapp/src/games/tirana-environment/yardGrade.ts';
import {cityAltitude} from '../webapp/src/games/tirana-east/cityTerrain.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../webapp/src/games/tirana-environment/yardInfillData.mjs';

test('long iron rails, lattice, plaster and horizontal blades follow the actual terrain under their posts',()=>{
  const yards=new Set([2562991347,2563792918,2562991320,4100909919]);
  const rows=RESIDENTIAL_YARD_ROWS.filter(r=>yards.has(r[7]));
  assert.equal(new Set(rows.map(r=>r[5])).size,4);
  for(const near of [true,false]){
    let cuts=0;
    for(const row of rows)paintYard(row,near,(x,y,z,w,h,d,yaw,col,roll)=>{
      const parts=[];
      onYardGrade((...p)=>parts.push(p),near)(x,y,z,w,h,d,yaw,col,roll);
      if(roll || w<1){assert.equal(parts.length,1);return;}
      cuts+=parts.length-1;
      const ux=Math.cos(yaw),uz=-Math.sin(yaw);
      let along=-w*.5;
      for(const [cx,cy,cz,width,height,depth,angle,tint] of parts){
        assert.deepEqual([cy,height,depth,angle,tint],[y,h,d,yaw,col]);
        assert.ok(Math.abs(cx-x-(along+width/2)*ux)<1e-7);
        assert.ok(Math.abs(cz-z-(along+width/2)*uz)<1e-7);
        const at=t=>cityAltitude(cx+width*(t-.5)*ux,cz+width*(t-.5)*uz);
        const a=at(0),b=at(1);
        for(let i=1;i<64;i++){
          const t=i/64;
          assert.ok(Math.abs(at(t)-a-(b-a)*t)<=(near ? .00601 : .02501));
        }
        along+=width;
      }
      assert.ok(Math.abs(along-w*.5)<1e-7);
    });
    assert.ok(cuts>0);
  }
});

test('the shafts under the caps touch at a shallow garden bend from both distances',()=>{
  const rows=YARD_INFILL_ROWS.filter(r=>r[7]===3352488444&&(r[0]===-3246.98||r[2]===-3246.98));
  assert.equal(rows.length,2);
  const [x,z]=[-3246.98,-2723.18];
  for(const near of [true,false]){
    const posts=rows.map(row=>{
      const p=[];
      paintYard(row,near,(cx,y,cz,w,h,d,yaw)=>{
        if(h>1 && Math.hypot(cx-x,cz-z)<.2)p.push({cx,cz,w,d,yaw});
      });
      assert.equal(p.length,1);
      return p[0];
    });
    // Separating-axis test in the horizontal plane at body height.
    for(const post of posts)for(const axis of [post.yaw,post.yaw+Math.PI/2]){
      const reach=posts.reduce((sum,p)=>sum+.5*(Math.abs(Math.cos(p.yaw-axis))*p.w+Math.abs(Math.sin(p.yaw-axis))*p.d),0);
      const gap=(posts[1].cx-posts[0].cx)*Math.cos(axis)-(posts[1].cz-posts[0].cz)*Math.sin(axis);
      assert.ok(Math.abs(gap)<reach);
    }
  }
});
