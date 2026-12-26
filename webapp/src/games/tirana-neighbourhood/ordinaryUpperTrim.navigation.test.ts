import * as T from 'three';
import {expect,it} from 'vitest';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {ordinaryUpperWallHeightGLSL} from './upperWallRelief';

function compile(response:boolean,coating:boolean){
 const material=new T.MeshStandardMaterial();
 material.userData.tiranaStreetGlass=true;
 const result=installFacadePhotomaterials(material,undefined,false,undefined,response,coating);
 const shader={...T.ShaderLib.standard,uniforms:{}};
 try{
  material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
  return shader;
 }finally{result.dispose();material.dispose();}
}
it('only equips the active reviewed shader, with identical texture and geometry interfaces',()=>{
 const full=compile(true,true),basic=compile(true,false),fallback=compile(false,false);
 for(const shader of [full,basic]){
  expect(shader.fragmentShader).toContain(ordinaryUpperWallHeightGLSL);
  expect(shader.fragmentShader.match(/ordinaryUpperWallHeight\(/g)).toHaveLength(2);
  expect(shader.fragmentShader).toContain("if(useOrdinaryPlaster && (abs(sourceFinish-4.)<.5 || abs(sourceFinish-6.)<.5))");
  expect(shader.fragmentShader).toContain("ordinaryWallReliefMask=closeDetail*(1.-smoothstep(.001,.10,coverage))*trimClearance;");
  expect(shader.fragmentShader).toContain("if (ordinaryWallReliefMask>.001 && projectedPane<.001)");
  expect(shader.fragmentShader.match(/uniform sampler2D city\w+;/g)).toHaveLength(4);
  expect(shader.fragmentShader.match(/dFdx\(ordinaryWallReliefHeight\)/g)).toHaveLength(1);
  expect(shader.vertexShader).not.toContain('ordinaryUpperWallHeight');
 }
 expect(fallback.fragmentShader).not.toContain('ordinaryUpperWallHeight');
 expect(fallback.fragmentShader).not.toContain('ordinaryWallReliefHeight');
 expect(basic.vertexShader).toEqual(fallback.vertexShader);
});
it('reuses the original dimensionless projection and bounded metre-scale profiles',()=>{
 expect(ordinaryUpperWallHeightGLSL).toContain('rim-.032,.031,pixel');
 expect(ordinaryUpperWallHeightGLSL).toContain('cell.y+pane.y+.056,.019,aa.y');
 expect(ordinaryUpperWallHeightGLSL).toContain('.5-abs(cell.y),.029,aa.y');
 expect(ordinaryUpperWallHeightGLSL).toContain('(1.-y)*floors-.063,.041,aa.y');
 expect(ordinaryUpperWallHeightGLSL).toContain('max(.020*moulding,max(.038*sill,max(.029*course,.034*cap)))');
 expect(ordinaryUpperWallHeightGLSL).not.toMatch(/texture|sampler|displacement/);
});
