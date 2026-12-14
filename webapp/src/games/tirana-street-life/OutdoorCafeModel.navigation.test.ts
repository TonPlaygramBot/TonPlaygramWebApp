// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {cafeCloseGeometry,cafeMidGeometry} from './outdoorCafeGeometry';

type Model=ReturnType<typeof cafeCloseGeometry>;

function measure(model:Model){
 let triangles=0,radius=0,floor=Infinity,height=0,valance=2.5,minimumNormal=1;
 const p=new T.Vector3(),n=new T.Vector3();
 for(const geometry of [model.body,model.trim]){
  const {position,normal,color}=geometry.attributes;
  expect(position.count).toBeGreaterThan(0);
  expect(normal.count).toBe(position.count);
  expect(color.count).toBe(position.count);
  expect(color.array.every(Number.isFinite)).toBe(true);
  triangles+=(geometry.index?.count??position.count)/3;
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i);
   const r=Math.hypot(p.x,p.z);
   radius=Math.max(radius,r);floor=Math.min(floor,p.y);height=Math.max(height,p.y);
   if(r>.93)valance=Math.min(valance,p.y);
   minimumNormal=Math.min(minimumNormal,n.fromBufferAttribute(normal,i).length());
  }
 }
 return {triangles,radius,height,floor,valance,minimumNormal};
}

it.each([0,1,2])('keeps both levels of terrace %i inside the original clearance and triangle limits',variant=>{
 const close=cafeCloseGeometry(variant),mid=cafeMidGeometry(variant);
 try{
  const near=measure(close),middle=measure(mid);
  expect(near.triangles).toBeLessThan(2800);
  expect(middle.triangles).toBeLessThan(970);
  expect(middle.triangles).toBeLessThan(near.triangles*.4);
  for(const result of [near,middle]){
   expect(result.minimumNormal).toBeGreaterThan(.999);
   expect(result.floor).toBeCloseTo(-.11);
   expect(result.radius).toBeGreaterThan(.96);
   expect(result.radius).toBeLessThan(.99);
   expect(result.height).toBeGreaterThan(2.8);
   expect(result.height).toBeLessThan(2.88);
   expect(result.valance).toBeGreaterThan(2.1);
   expect(result.valance).toBeLessThan(2.2);
  }
  expect(Math.abs(near.valance-middle.valance)).toBeLessThan(.02);
 }finally{
  for(const model of [close,mid]){model.body.dispose();model.trim.dispose();}
 }
});

it('keeps both seated rig anchors and the tabletop under all three place settings',()=>{
 const material=new T.MeshBasicMaterial({side:T.DoubleSide});
 try{
  for(const build of [cafeCloseGeometry,cafeMidGeometry]){
   const settings:number[]=[];
   for(let variant=0;variant<3;variant++){
    const {body,trim}=build(variant);
    try{
     const objects=[body,trim].map(g=>new T.Mesh(g,material));
     const top=(x:number,z:number)=>{
      const ray=new T.Raycaster(new T.Vector3(x,1.08,z),new T.Vector3(0,-1,0),0,1);
      return ray.intersectObjects(objects,false)[0]?.point.y;
     };
     for(const side of [-1,1]){
      expect(top(.595*side,side>0?.04:-.034)).toBeCloseTo(.49,4);
     }
     expect(top(.08,.08)).toBeCloseTo(.773,3);
     // Rim height distinguishes espresso cups, coolers and plates.
     settings.push(top(.207,.05));
    }finally{body.dispose();trim.dispose();}
   }
   expect(settings[1]).toBeGreaterThan(settings[0]+.03);
   expect(settings[0]).toBeGreaterThan(settings[2]+.03);
  }
 }finally{material.dispose();}
});
