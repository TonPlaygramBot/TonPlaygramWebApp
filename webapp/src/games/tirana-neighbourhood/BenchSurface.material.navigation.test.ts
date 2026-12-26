import * as T from 'three';
import {expect,it} from 'vitest';
import {benchDepth,benchSurface,supportShader} from './BenchSurface';
import {benchKit} from './BenchKits';

it('changes only the stone finish response and keeps shared support/depth contracts',()=>{
 const material=benchSurface(),depth=benchDepth();
 const shader={...T.ShaderLib.standard} as Parameters<typeof material.onBeforeCompile>[0];
 const shadow={...T.ShaderLib.depth} as Parameters<typeof depth.onBeforeCompile>[0];
 try{
  material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  depth.onBeforeCompile(shadow,{} as T.WebGLRenderer);
  expect(material.customProgramCacheKey()).toBe('tirana-bench-surface-v2-stone');
  expect(depth.customProgramCacheKey()).toBe('tirana-bench-support-depth-v1');
  expect(shadow.vertexShader).toBe(supportShader(T.ShaderLib.depth.vertexShader));
  expect(shader.vertexShader).toContain('if(benchFinish<.5 && position.y<.39');
  const fragment=shader.fragmentShader;
  const stone=fragment.slice(fragment.indexOf('if(vSeat.w>1.5 && vSeat.w<2.5)'),fragment.indexOf('}else if(vSeat.w>.5 && vSeat.w<1.5)'));
  expect(stone).toContain('coat=.78;metal=0.;');
  expect(stone).toContain('smoothstep(.25,.75,max(fwidth(micro.x),fwidth(micro.y)))');
  expect(stone).toContain('grain=(.10*(fleck-.5)-.13*pore)*poreFade;');
  const nonStone=fragment.slice(fragment.indexOf('}else if(vSeat.w>.5 && vSeat.w<1.5)'));
  expect(nonStone).toContain('coat=.59;metal=0.;');
  expect(nonStone).toContain('grain=.091*sin(thread)+.064*sin(1.93*thread)+.052*sin(3.7*thread);');
  expect(nonStone).toContain('coat=.33;metal=.58;');
  for(const [style,expected] of [[0,1],[2,2],[4,3]] as const){
   const geometry=benchKit(style);
   const finish=geometry.getAttribute('benchFinish');
   expect(Array.from(finish.array)).toContain(expected);
   geometry.dispose();
  }
 }finally{material.dispose();depth.dispose()}
});
