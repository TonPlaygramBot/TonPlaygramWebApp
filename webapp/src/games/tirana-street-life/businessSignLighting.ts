import * as T from 'three';
import type {StreetPart,StreetSign} from './streetModels.mjs';

// The second component is a mask. Bus timetables, posters and shelter maps
// share this atlas but keep the original, uniform lighting.
export function careerSignFace(shader:T.WebGLProgramParametersWithUniforms,nearby:{value:T.Texture|null}){
 shader.uniforms.nearbyLetters=nearby;
 const varyings='varying vec2 vSignPower; varying vec4 vSignFace; varying float vNearRow;\n';
 shader.vertexShader=varyings+'attribute float instanceNearRow; attribute vec4 instanceAtlas; attribute vec2 instanceShopPower;\n'+
  shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   vSignPower=instanceShopPower;
   vNearRow=instanceNearRow;
   vMapUv=uv*instanceAtlas.zw+instanceAtlas.xy;
   vSignFace=vec4(uv,instanceAtlas.zw);
  `);
 shader.fragmentShader='uniform sampler2D nearbyLetters;\n'+varyings+shader.fragmentShader
  .replace('#include <map_fragment>',`
   #include <map_fragment>
   // Sample the original ink again at higher density only where the
   // projected size needs it. Gradients stay valid across the LOD fade.
   vec2 inkUV=vec2(.025,.03)+vSignFace.xy*vec2(.95,.94);
   inkUV.y=(4.-vNearRow+inkUV.y)*.25;
   vec2 du=dFdx(inkUV), dv=dFdy(inkUV);
   float nearMix=1.-smoothstep(6.,12.,length(vViewPosition));
   if(vNearRow>.5 && nearMix>0.){
     vec3 ink=textureGrad(nearbyLetters,inkUV,du,dv).rgb;
     diffuseColor.rgb=mix(diffuseColor.rgb,ink,nearMix);
   }
  `)
  .replace('#include <emissivemap_fragment>',`
   // The map and emissive map are the same sRGB atlas. Use the second read
   // for light diffused around the strokes, keeping the ink itself sharp.
   vec3 face=diffuseColor.rgb;
   float detail=1.-smoothstep(.06,.24,fwidth(vSignFace.y));
   if(vSignPower.y>.5 && emissive.r>0.){
     vec2 edge=min(vSignFace.xy,1.-vSignFace.xy);
     float rim=smoothstep(0.,.105,min(edge.x*4.,edge.y));
     float bright=max(face.r,max(face.g,face.b));
     vec3 scatter=vec3(0.);
     if(detail>0.){
       // Clamp after interpolation. Clamping the four corners instead
       // would stretch the glow past the first and last letters.
       vec2 inset=clamp(vSignFace.xy,vec2(.06,.13),vec2(.94,.87));
       vec2 sampleUv=vMapUv+(inset-vSignFace.xy)*vSignFace.zw;
       scatter=max(textureLod(map,sampleUv,1.65).rgb-face,vec3(0.));
     }
     face*=mix(.42,1.23,smoothstep(.07,.45,bright));
     face=(face+scatter*.13*detail)*mix(1.,.52+.48*rim,detail);
   }
   totalEmissiveRadiance*=face*vSignPower.x;
  `);
}

// Bounce only on the actual frame, fascia and lintel. A second, transparent
// plane over a shallow mount would float off the wall at grazing angles.
export function installSignSpill(mesh:T.InstancedMesh,material:T.MeshStandardMaterial){
 const field=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*2),2).setUsage(T.DynamicDrawUsage);
 mesh.geometry.setAttribute('signSpill',field);
 material.userData.environmentLight='business';
 material.userData.nightIntensity=.94;
 material.emissiveIntensity=0;
 const base=material.onBeforeCompile, key=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>key+'-sign-spill-v2';
 material.onBeforeCompile=(shader,renderer)=>{
  base.call(material,shader,renderer);
  const varyings='varying vec2 vSignSpill;\n';
  shader.vertexShader=varyings+'attribute vec2 signSpill;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vSignSpill=vec2(signSpill.x+position.y*length(instanceMatrix[1].xyz),signSpill.y);
  `);
  shader.fragmentShader=varyings+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   // TransitFinish supplies the metre scale of this same box draw.
   // Restrict the recessed seal and polished return to mapped sign
   // surrounds. Filter out the centimetre detail before it can shimmer.
   if(vSignSpill.y>0. && vUnit.z>.499 && vFinish<.5){
    vec2 edge=(.5-abs(vUnit.xy))*vExtent.xy;
    float d=min(edge.x,edge.y);
    float pixel=max(.0005,fwidth(d));
    float trim=(1.-smoothstep(.009,.034,pixel))*smoothstep(.026,.063,min(vExtent.x,vExtent.y));
    float seal=1.-smoothstep(.006-pixel,.011+pixel,d);
    float bevel=1.-smoothstep(.001,.005+pixel,abs(d-.013));
    float upper=step(edge.y,edge.x)*step(.0,vUnit.y);
    diffuseColor.rgb*=1.+trim*(-.43*seal+bevel*(.24-.39*upper));
    roughnessFactor=mix(roughnessFactor,.34,trim*bevel);
   }
   float falloff=1.+8.*abs(vSignSpill.x);
   totalEmissiveRadiance*=(diffuseColor.rgb+.055)*vSignSpill.y/(falloff*falloff);
  `);
 };
 return field;
}

export function setSignSpill(field:T.InstancedBufferAttribute,i:number,p:StreetPart,face:StreetSign|undefined,power:number){
 if(!face||face.yaw||p.pitch||Math.abs(p.p[2]-face.p[2])>.28||
   Math.abs(p.p[0]-face.p[0])>face.s[0]*.5+.1||Math.abs(p.p[1]-face.p[1])>p.s[1]*.5+.8){
  field.setXY(i,0,0);
  return;
 }
 // The lower lip is the source. Keep the distance in metres so the wash
 // dies away down a tall jamb as quickly as it does on a short moulding.
 field.setXY(i,p.p[1]-face.p[1]+face.s[1]*.5,power);
}
