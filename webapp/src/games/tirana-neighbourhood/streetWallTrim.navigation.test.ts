import * as T from 'three';
import {expect,it} from 'vitest';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {linkStreetSky} from './streetSky';
import {ordinaryStreetHeightGLSL} from './upperWallRelief';

function shaderFor(reviewed:boolean, coating=false) {
 const weather={value:new T.Vector2()},economy={value:false};
 const material=new T.MeshStandardMaterial();
 material.userData.tiranaStreetGlass=true;
 material.userData.streetGlassWeather=weather;
 linkStreetSky(weather,{economy});
 const owner=installFacadePhotomaterials(material,undefined,false,undefined,reviewed,coating);
 const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
 try{
   material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
   expect(shader.uniforms.paneEconomy).toBe(economy);
   return shader;
 }finally{owner.dispose();material.dispose();}
}

it('adds ground trim to the existing ordinary scan only, sharing the same four maps and gradient',()=>{
 const legacy=shaderFor(false);
 expect(legacy.fragmentShader).not.toContain(ordinaryStreetHeightGLSL);
 for(const coating of [true,false]){
   const {vertexShader,fragmentShader:src}=shaderFor(true,coating);
   expect(vertexShader).toBe(legacy.vertexShader);
   expect(src.match(/uniform sampler2D city\w+;/g)).toHaveLength(4);
   expect(src).toContain(ordinaryStreetHeightGLSL);
   expect(src).toContain('(lowTrim || streetBase) && useOrdinaryPlaster && !paintedPlaster && !entryFace');
   expect(src).toContain('!paneEconomy && closeDetail>0. && coverage<.10');
   expect(src.match(/dFdx\(ordinaryWallReliefHeight\)/g)).toHaveLength(1);
   expect(src.indexOf('weight*streetTrimHeight(')).toBeLessThan(src.indexOf('dFdx(ordinaryWallReliefHeight)'));
   expect(src.indexOf('weight*streetShutterHeight(')).toBeGreaterThan(src.indexOf('if(lowTrim)'));
   expect(ordinaryStreetHeightGLSL).not.toMatch(/texture|sampler|fwidth|dFdx|dFdy/);
 }
});

it('keeps the cast underneath the painted sill for each existing profile',()=>{
 const src=shaderFor(true).fragmentShader;
 const profiles=[
   ['.028','.024','vec3(.052,.005,2.)'], // Single row, no upper-floor slab
   ['.05','.025','vec3(.075,.023,.413)'],
   ['.056','.019','vec3(.075,.022,.47)']
 ];
 for(const [offset,radius,profile] of profiles){
   expect(src).toContain('cell.y+pane.y+'+offset+','+radius+',aa.y');
   expect(src).toContain(profile);
   const edge=Number(profile.slice(5,profile.indexOf(',')));
   expect(edge).toBeCloseTo(Number(offset)+Number(radius),6);
 }
 expect(src).toContain('float below=-cell.y-pane.y-profile.x');
 expect(src).toContain('vec3(.064,0.,.423)'); // Separate central panel path
 expect(src.indexOf('float shade=projectedTrimShade(')).toBeGreaterThan(src.indexOf('#include <lights_fragment_end>'));
});
