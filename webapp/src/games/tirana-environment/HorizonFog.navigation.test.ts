// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {CinematicAtmosphere} from './CinematicAtmosphere';
import {matchAcesHorizonFog} from './horizonFog';
import {urbanDaylight} from './urbanDaylight.mjs';

vi.mock('./RainPuddles',()=>({RainPuddles:class{
 group=new T.Group();
 update(){}
 dispose(){}
}}));

it('targets the actual r164 display-domain fog order',()=>{
 const source=T.ShaderLib.standard.fragmentShader;
 expect(source.indexOf('#include <tonemapping_fragment>')).toBeLessThan(source.indexOf('#include <colorspace_fragment>'));
 expect(source.indexOf('#include <colorspace_fragment>')).toBeLessThan(source.indexOf('#include <fog_fragment>'));
 expect(source).toContain('#include <tonemapping_fragment>');
});

it('preserves the supplied sky and has no effect with a different mapper',()=>{
 const horizon=new T.Color('#253449'), target=new T.Color(), original=horizon.clone();
 expect(matchAcesHorizonFog(target,horizon,T.NoToneMapping,1.1)).toBe(target);
 expect(target.equals(original)).toBe(true);
 matchAcesHorizonFog(target,horizon,T.ACESFilmicToneMapping,1.1);
 expect(horizon.equals(original)).toBe(true);
 expect(target.r).toBeLessThan(horizon.r);
 expect(target.g).toBeLessThan(horizon.g);
 expect(target.b).toBeLessThan(horizon.b);
 const low=target.clone();
 matchAcesHorizonFog(target,horizon,T.ACESFilmicToneMapping,1.3);
 expect(target.b).toBeGreaterThan(low.b);
});

it('changes only fog colour for the enabled city view at the same daylight and density',()=>{
 const scene=new T.Scene(), ordinary=new T.Scene(),camera=new T.PerspectiveCamera();
 const renderer=()=>({shadowMap:{enabled:false},toneMapping:T.ACESFilmicToneMapping} as T.WebGLRenderer);
 const city=new CinematicAtmosphere(scene,renderer(),529,true);
 const baseline=new CinematicAtmosphere(ordinary,renderer(),529);
 for(const seconds of [1,720,1600]){
  city.update(seconds,camera,true);
  baseline.update(seconds,camera,true);
  const actual=scene.fog as T.FogExp2, old=ordinary.fog as T.FogExp2;
  expect(actual.density).toBe(old.density);
  expect(city.current).toEqual(baseline.current);
  const expected=matchAcesHorizonFog(new T.Color(),old.color,T.ACESFilmicToneMapping,urbanDaylight(city.current).exposure);
  expect(actual.color.equals(expected)).toBe(true);
  const sky=(city.group.children[0] as T.Mesh<T.SphereGeometry,T.ShaderMaterial>).material;
  expect(sky.uniforms.horizon.value.equals(old.color)).toBe(true);
 }
 city.dispose();baseline.dispose();
});
