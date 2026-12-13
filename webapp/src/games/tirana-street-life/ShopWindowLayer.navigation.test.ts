import * as T from 'three';
import {afterEach, expect, it, vi} from 'vitest';
import {ShopWindowLayer} from './ShopWindowLayer';
import {windowPlan} from './shopWindows.mjs';

const plan = windowPlan({id:'cafe', buildingId:'42', width:4, kind:'cafe'})!;
const origin = new T.Matrix4().makeTranslation(3,0,4);
const layers:ShopWindowLayer[]=[];
function layer(limit=48) {
  const display=new ShopWindowLayer(limit);
  layers.push(display);
  return display;
}
function draw(display:ShopWindowLayer,distance=5,battery=false) {
  display.begin();
  display.add(plan,origin,distance,battery);
  display.end();
}
afterEach(()=>{
  layers.splice(0).forEach(display=>display.dispose());
  vi.restoreAllMocks();
});

it('loads one deferred atlas across both street layers and frees it with the last user',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const street=layer(), district=layer();
  draw(street,80); draw(district,43,true);
  expect(request).not.toHaveBeenCalled();
  draw(street); draw(district);
  expect(street.mesh.visible).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
  const texture=street.mesh.material.map!;
  expect(district.mesh.material.map).toBe(texture);
  const dispose=vi.spyOn(texture,'dispose');
  request.mock.calls[0][1]!(new Image());
  draw(street);
  expect(street.mesh.count).toBe(2);
  expect(street.mesh.visible).toBe(true);
  const matrix=new T.Matrix4();
  street.mesh.getMatrixAt(0,matrix);
  expect(matrix.elements[12]).toBeCloseTo(3+plan.panes[0].x);
  expect(matrix.elements[14]).toBeCloseTo(4+plan.panes[0].z);
  expect(street.mesh.material.emissiveIntensity).toBe(0);
  street.setNightRetail();
  expect(street.mesh.material.emissiveIntensity).toBeGreaterThan(0);
  draw(street,80);
  expect(street.mesh.visible).toBe(false);
  street.dispose(); street.dispose();
  expect(dispose).not.toHaveBeenCalled();
  draw(district);
  expect(district.mesh.count).toBe(2);
  district.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
});

it('never leaves half a display or revives a disposed layer after an image response',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const previous=layer(), current=layer(3);
  draw(previous);
  const stale=previous.mesh.material.map!;
  previous.dispose();
  draw(current);
  request.mock.calls[0][1]!(new Image());
  draw(current);
  expect(stale.image).toBeNull();
  expect(current.mesh.visible).toBe(false);
  request.mock.calls[1][1]!(new Image());
  draw(current);
  current.add(plan,origin,2,false);
  expect(current.mesh.count).toBe(2);
  draw(previous);
  expect(previous.mesh.visible).toBe(false);
  expect(request).toHaveBeenCalledTimes(2);
});

it('leaves the base glazing alone on a failed request without retrying every update',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const display=layer();
  draw(display);
  request.mock.calls[0][3]!(new Error('offline'));
  draw(display); draw(display);
  expect(display.mesh.visible).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
});

it('packs each retail fitting and flip in the existing room attribute without changing the atlas',()=>{
  const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const display=layer();
  draw(display);
  request.mock.calls[0][1]!(new Image());
  const rooms=display.mesh.geometry.getAttribute('room');
  for(const fitting of [1,2,3])for(const flip of [false,true]){
    display.begin();
    display.add({...plan,fitting,flip},origin,2,false);
    display.end();
    expect(rooms.getX(0)).toBe(plan.tile);
    expect(rooms.getY(1)).toBe(fitting*2+Number(flip));
    expect(rooms.getZ(0)).toBe(Math.fround(plan.width));
  }
});
