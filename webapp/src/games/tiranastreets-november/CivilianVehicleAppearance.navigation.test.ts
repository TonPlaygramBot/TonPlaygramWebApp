import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {applyCivilianAppearance} from './CivilianVehicleAppearance';
import {CivilianPlateRegistry} from './shared/civilianAppearance.mjs';

afterEach(()=>{vi.restoreAllMocks();});

it('draws one shared AL texture lazily, retaining both mounts and the registered digits',()=>{
 const ctx={
  fillRect:vi.fn(),fillText:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),fill:vi.fn()
 };
 const get=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const registry=new CivilianPlateRegistry(),root=new T.Group();
 const registration=registry.plateFor('traffic-43');
 const appearance=applyCivilianAppearance(root,new T.Group(),'ford','traffic-43','x',registry);
 appearance.showPlates(false);
 expect(get).not.toHaveBeenCalled();
 appearance.showPlates(true);
 const plate=root.getObjectByName('Fictional Albanian registration') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const texture=plate.material.map!;
 const canvas=texture.image as HTMLCanvasElement;
 expect(canvas.width).toBe(256);
 expect(canvas.height).toBe(64);
 expect(plate.geometry.index?.count).toBe(12);
 const [country,...characters]=ctx.fillText.mock.calls;
 expect(country[0]).toBe('AL');
 expect(characters.map(([c])=>c).join('')).toBe(registration.replace(/ /g,''));
 const gaps=characters.slice(1).map(([,x],i)=>x-characters[i][1]);
 expect(gaps[1]).toBeGreaterThan(gaps[0]);
 expect(gaps[4]).toBeGreaterThan(gaps[5]);
 const dispose=vi.spyOn(texture,'dispose');
 appearance.showPlates(false);
 expect(plate.visible).toBe(false);
 appearance.showPlates(true);
 expect(get).toHaveBeenCalledTimes(1);
 appearance.dispose();
 expect(dispose).toHaveBeenCalledTimes(1);
 expect(root.children).toHaveLength(0);
});
