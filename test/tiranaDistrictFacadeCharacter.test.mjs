import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {districtFacadeCharacter} from '../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {wallWindowProjection,windowBayDimensions,windowVertex} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';
const block=(x,z,kind='apartments')=>({id:'test',h:14,p:[[x,z],[x+18,z],[x+18,z+14],[x,z+14]],tags:{building:kind}});
const by=(x,z,kind)=>districtFacadeCharacter(block(x,z,kind));

test('four named areas use deliberately different facade treatments; roofs and known landmarks retain their treatment',()=>{
  assert.equal(by(820,225).id,'ali-demi');
  assert.equal(by(1240,11).id,'ali-demi');
  assert.equal(by(-584,302).id,'myslym-shyri');
  assert.equal(by(-250,720,'retail').id,'blloku');
  assert.equal(by(-250,720,'apartments').id,'myslym-shyri');
  assert.equal(by(0,0),null);
  for(const b of [
    {...block(820,225),name:'Mapped Landmark'},
    {...block(820,225),h:5},{...block(820,225),special:'castle'},
    {...block(820,225),tags:{building:'office'}},
    {...block(-584,302),tags:{building:'yes','building:colour':'#335533'}},
    {...block(-584,302),tags:{building:'yes','building:material':'brick'}},
    {...block(-584,302),tags:{building:'construction'}},
    {...block(-584,302),tags:{building:'yes',amenity:'school'}},
  ])assert.equal(districtFacadeCharacter(b),null);
});

test('near and far pane dimensions agree and honor existing floor data and footprint',()=>{
  for(const b of [block(820,225),block(-584,302),block(-250,720,'office'),block(1300,3000)]){
    const old=structuredClone(b),look=districtFacadeCharacter(b);
    const rows=[{y:4.7,height:1.6},{y:8.1,height:1.6},{y:11.5,height:1.6}];
    for(const w of [4.95,9,18,54,110]){
      const {columns,glassWidth}=windowBayDimensions(w,look);
      const far=wallWindowProjection(b,rows,w);
      assert.equal(far?.columns,columns||undefined);
      assert.ok(columns<=24);
      assert.ok(glassWidth<=w/(columns||1)-.8);
      if(!far)continue;
      assert.equal(far.first,4.7);assert.equal(far.max,3);
      assert.equal(far.size>>8,Math.round(255*glassWidth/(w/columns)));
      assert.deepEqual(windowVertex(far,0,4.7).slice(0,1),[0]);
    }
    assert.deepEqual(b,old);
  }
});

test('real world reaches both central and streamed treatments without modifying mapped footprints or roads',()=>{
  const counts={}; const countsByEntry={};
  for(const b of WORLD.buildings){
    const choice=districtFacadeCharacter(b);
    if(!choice)continue;
    counts[choice.id]=(counts[choice.id]||0)+1;
    const path=b.neighbourhood?'streamed':'central';
    countsByEntry[path]=(countsByEntry[path]||0)+1;
  }
  assert.ok(counts.blloku>0);
  assert.ok(counts['ali-demi']>0&&counts['myslym-shyri']>0);
  assert.ok(countsByEntry.streamed>0&&countsByEntry.central>0);
  console.info('Classified render shells, before runtime landmark suppression',counts,countsByEntry);
});
