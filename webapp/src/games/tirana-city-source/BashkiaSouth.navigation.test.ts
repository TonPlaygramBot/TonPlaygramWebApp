// @vitest-environment jsdom
import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {BASHKIA_DECORATIVE_IRON} from './BashkiaFront';
import {bashkiaSouthPortal} from './bashkiaSouth.mjs';
import {ReferenceFacades} from './ReferenceFacades';

it('fits both administration gate leaves, blue plaque and approach to the southern arc only in Career',()=>{
  const id='175108137',ids=new Set([id]);
  const hall=WORLD.buildings.find(b=>b.id===id)!;
  const p=bashkiaSouthPortal(hall.p)!;
  expect(p.nz).toBeGreaterThan(.8);
  expect(p.nx).toBeLessThan(-.5);
  const before=JSON.stringify(hall.p);
  const normal=new T.Vector3(p.nx,0,p.nz),right=new T.Vector3(p.nz,0,-p.nx);
  function at(u:number,y:number,d:number){
    return new T.Vector3(p.x,y,p.z).addScaledVector(right,u).addScaledVector(normal,d);
  }
  const weather={value:new T.Vector2()};
  const standard=new ReferenceFacades(WORLD,ids,{civicWeather:weather});
  try {
    standard.group.updateMatrixWorld(true);
    const ray=(u:number,y:number)=>new T.Raycaster(at(u,y,3),normal.clone().negate(),0,3.05);
    const material=(hit:T.Intersection)=>(hit.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material;
    expect(material(ray(.23,1.425).intersectObject(standard.group,true)[0]).color.getHex()).not.toBe(BASHKIA_DECORATIVE_IRON);
    for(const civicWeather of [weather,undefined]){
      const layer=new ReferenceFacades(WORLD,ids,{careerDetail:true,abdiToptani:true,civicWeather});
      try {
        layer.group.updateMatrixWorld(true);
        expect(layer.group.children[0].children.length).toBe(standard.group.children[0].children.length);
        for(const u of [-.23,.23]){
          const leaf=ray(u,1.425).intersectObject(layer.group,true)[0];
          expect(material(leaf).color.getHex()).toBe(BASHKIA_DECORATIVE_IRON);
          expect(leaf.distance).toBeCloseTo(3-.564,3);
        }
        const plate=ray(-1.30,2.535).intersectObject(layer.group,true)[0];
        expect(plate.distance).toBeCloseTo(3-.805,3);
        const color=(plate.object as T.Mesh).geometry.getAttribute('color');
        expect(color.getZ(plate.face!.a)).toBeGreaterThan(color.getX(plate.face!.a)*6);
        const down=new T.Vector3(0,-1,0);
        for(const [d,h] of [[1.84,.10],[1.53,.20],[1.27,.30],[.85,.40]]){
          const step=new T.Raycaster(at(.12,1.1,d),down).intersectObject(layer.group,true)[0];
          expect(step.point.y).toBeCloseTo(h,3);
        }
      } finally {layer.dispose();}
    }
    expect(JSON.stringify(hall.p)).toBe(before);
  } finally {standard.dispose();}
},30000);

it('renders the plaque lettering only at reading distance and releases its single texture',()=>{
  const hall=WORLD.buildings.find(b=>b.id==='175108137')!;
  const p=bashkiaSouthPortal(hall.p)!;
  const at=(d:number)=>({x:p.x+d*p.nx,z:p.z+d*p.nz});
  const ctx={fillText:vi.fn(),fillRect:vi.fn()};
  const layer=new ReferenceFacades(WORLD,new Set([hall.id]),{careerDetail:true,abdiToptani:true});
  const standard=new ReferenceFacades(WORLD,new Set([hall.id]));
  const label='Bashkia · Hyrja për Administratën';
  try{
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    standard.update(at(3));
    layer.update(at(20)); layer.update(at(11),true); layer.update(at(-2));
    expect(ctx.fillText).not.toHaveBeenCalled();
    layer.update(at(3));
    const sign=layer.group.getObjectByName(label) as T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>;
    expect(sign.visible).toBe(true);
    expect(ctx.fillText.mock.calls.map(c=>c[0])).toContain('për Administratën');
    expect(sign.position.clone().sub(new T.Vector3(p.x,0,p.z)).dot(new T.Vector3(p.nx,0,p.nz))).toBeCloseTo(.816,3);
    const dispose=vi.spyOn(sign.material.map!,'dispose');
    layer.update(at(18));expect(sign.visible).toBe(false);
    layer.update(at(4),true);expect(layer.group.getObjectByName(label)).toBe(sign);
    layer.dispose();layer.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  }finally{vi.restoreAllMocks();layer.dispose();standard.dispose();}
});
