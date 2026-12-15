import * as T from 'three';
import {afterEach,expect,it,vi} from 'vitest';
import {GuideSigns} from './GuideSigns';
import {GUIDE_SIGNS} from './guideSignsData.mjs';

afterEach(()=>vi.restoreAllMocks());

function fixture(){
  const noop=()=>{},print=vi.fn(),rotate=vi.fn();
  const canvas={createLinearGradient:()=>({addColorStop:noop}),save:noop,restore:noop,
    translate:noop,rotate,strokeRect:noop,fillRect:noop,fillText:print,
    beginPath:noop,moveTo:noop,lineTo:noop,arc:noop,fill:noop,closePath:noop};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(canvas as unknown as CanvasRenderingContext2D);
  const sites=GUIDE_SIGNS.slice(0,8).map(row=>({row,x:row[1],z:row[2]}));
  const near=vi.fn(({x}: {x:number},_radius:number,limit:number)=>sites.slice(x,x+limit));
  const layer=new GuideSigns(near);
  const [support,face]=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  return {layer,sites,near,support,face,print,rotate,texture:face.material.map!};
}

it('faces signs towards oncoming drivers only and keeps both arrow rotations and Albanian labels',()=>{
  const {layer,support,face,sites,print,rotate,texture}=fixture();
  layer.update({x:0,z:0},false);
  expect(layer.group.children).toHaveLength(2);
  expect(support.count).toBe(4);
  expect(face.count).toBe(4);
  expect(face.material.side).toBe(T.FrontSide);
  expect(texture.image).toMatchObject({width:1024,height:448});
  const uv=face.geometry.getAttribute('guideTile');
  const tiles=new Set<string>();
  for(let i=0;i<4;i++){
    const {row}=sites[i],matrix=new T.Matrix4();
    face.getMatrixAt(i,matrix);
    expect(matrix.elements[12]).toBeCloseTo(row[1],2);
    expect(matrix.elements[14]).toBeCloseTo(row[2],2);
    expect(matrix.elements[8]).toBeCloseTo(Math.sin(row[3]));
    expect(matrix.elements[10]).toBeCloseTo(Math.cos(row[3]));
    for(const j of [0,1] as const){
      const line=j===0?row[4]:row[5];
      expect(print.mock.calls[i*2+j][0]).toBe(line[0]);
      expect(rotate.mock.calls[i*2+j][0]).toBe(line[1]*Math.PI/2);
    }
    tiles.add(uv.getX(i)+','+uv.getY(i));
  }
  expect(tiles.size).toBe(4);
  const bounds=new T.Box3();
  for(const mesh of [support,face]){
    const p=mesh.geometry.getAttribute('position');
    for(let i=0;i<p.count;i++)bounds.expandByPoint(new T.Vector3().fromBufferAttribute(p,i));
  }
  expect(bounds.min.y).toBeLessThan(.07);
  expect(bounds.max.y).toBeLessThan(3.65);
  expect(Math.hypot(bounds.max.x,Math.max(-bounds.min.z,bounds.max.z))).toBeLessThan(1.5);
  layer.dispose();
});

it('has a single front surface across both legends, a metal back and two embedded feet',()=>{
  const {layer,support,face}=fixture();
  const frame=new T.Mesh(support.geometry,support.material);
  const legend=new T.Mesh(face.geometry,face.material);
  const ray=new T.Raycaster();
  for(const x of [-1.37,-.31,.82,1.37])for(const y of [2.406,2.68,3.32,3.594]){
    ray.set(new T.Vector3(x,y,165),new T.Vector3(0,0,-1));
    const front=ray.intersectObjects([frame,legend]);
    expect(front[0]?.object).toBe(legend);
    // A second face inside a 24-bit depth step (about 11 mm at 165 m)
    // competes with the artwork in both the city and racing cameras.
    expect(front.some(hit=>hit.object===frame&&hit.distance-front[0].distance<.012)).toBe(false);
    ray.set(new T.Vector3(x,y,-10),new T.Vector3(0,0,1));
    const rear=ray.intersectObjects([frame,legend]);
    expect(rear[0]?.object).toBe(frame);
    expect(rear.some(hit=>hit.object===legend)).toBe(false);
  }
  for(const x of [-.86,.86]){
    ray.set(new T.Vector3(x,-.04,1),new T.Vector3(0,0,-1));
    expect(ray.intersectObject(frame).length).toBeGreaterThan(0);
  }
  layer.dispose();
});

it('updates only changed inscriptions, scales down on battery and releases the whole layer once',()=>{
  const {layer,near,support,face,print,texture}=fixture();
  layer.update({x:0,z:0},false);
  const uploaded=texture.version;
  layer.update({x:0,z:0},false);
  expect(texture.version).toBe(uploaded);
  layer.update({x:1,z:0},false);
  expect(print).toHaveBeenCalledTimes(10);
  layer.update({x:2,z:0},true);
  expect(near).toHaveBeenLastCalledWith({x:2,z:0},95,2);
  expect(face.count).toBe(2);
  expect(print).toHaveBeenCalledTimes(10);
  layer.update({x:9,z:0},false);
  expect(layer.group.visible).toBe(false);
  const release=[support,face,support.material,face.material,support.geometry,face.geometry,texture].map(o=>vi.spyOn(o,'dispose'));
  const scene=new T.Scene();
  scene.add(layer.group);
  layer.dispose();layer.dispose();layer.update({x:0,z:0},false);
  expect(scene.children.length).toBe(0);
  expect(layer.group.visible).toBe(false);
  for(const fn of release)expect(fn).toHaveBeenCalledTimes(1);
});
