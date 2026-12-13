import { expect, test, vi } from 'vitest';
import { createStreetMarks } from './streetMarks';
import { markInterval, markLifetime, startStreetKit } from './streetKit.mjs';

test('street marks use a bounded shared mesh, including on a raised street and after the last mark expires',()=>{
  const bag=startStreetKit();
  const renderer=createStreetMarks();
  const {geometry,material}=renderer.mesh;
  const release=vi.spyOn(geometry,'dispose'), finish=vi.spyOn(material,'dispose');
  for(let time=0;time<markLifetime;time+=markInterval) {
    bag.marks.push({x:time*5,y:.07,z:2,yaw:.7,time,kind:'nova'});
  }
  const now=markLifetime-markInterval+.3;
  renderer.update(bag,now,false);
  const count=geometry.drawRange.count;
  expect(count).toBeLessThanOrEqual(geometry.index!.count);
  expect(renderer.mesh.visible).toBe(true);
  const position=geometry.getAttribute('position');
  renderer.update(bag,now,true);
  expect(geometry.drawRange.count).toBeLessThan(count);
  for(let i=0;i<geometry.drawRange.count;i++) {
    const at=geometry.index!.getX(i);
    expect(position.getY(at)).toBeCloseTo(.108);
  }
  renderer.update(bag,now+markLifetime,false);
  expect(renderer.mesh.visible).toBe(false);
  expect(geometry.drawRange.count).toBe(0);
  renderer.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(finish).toHaveBeenCalledOnce();
});
