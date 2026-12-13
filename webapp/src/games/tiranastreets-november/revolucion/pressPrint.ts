import * as T from 'three';

// Both Turi GLBs share a metre-scale bind pose and a single clothing
// material. Project onto that rest pose before skinning so folds, shoulder
// movement and the wardrobe tint survive. Only the reporter owns the print.
export function printPressClothing(model:T.Object3D) {
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=144;
  const ctx=canvas.getContext('2d')!;
  ctx.font='900 139px sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineJoin='round';ctx.lineWidth=10;
  ctx.strokeStyle='#12171f';
  ctx.strokeText('PRESS',256,82,484);
  ctx.fillStyle='#f9f9f6';
  ctx.fillText('PRESS',256,82,484);
  const ink=new T.CanvasTexture(canvas);
  ink.colorSpace=T.SRGBColorSpace;
  const prints:T.Material[]=[];
  model.traverse(node=>{
    if(!(node instanceof T.SkinnedMesh))return;
    const original=node.material;
    if(!(original instanceof T.MeshStandardMaterial) || original.name!=='model')return;
    const cloth=original.clone();
    cloth.name='PRESS · front and back';
    const cache=original.customProgramCacheKey();
    cloth.customProgramCacheKey=()=>cache+'|press-print';
    cloth.onBeforeCompile=(shader,renderer)=>{
      original.onBeforeCompile(shader,renderer);
      shader.uniforms.pressInk={value:ink};
      shader.vertexShader='varying vec3 vShirt;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvShirt=position;');
      shader.fragmentShader='varying vec3 vShirt; uniform sampler2D pressInk;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float pressSide = vShirt.z > 0.0 ? 1.0 : -1.0;
        vec2 inkUV = vec2(.5 + pressSide * vShirt.x / .262, .5 + (vShirt.y - 1.304) / (pressSide>0.0 ? .104 : .088));
        vec4 pressPixel = texture2D(pressInk, inkUV);
        diffuseColor.rgb = mix(diffuseColor.rgb, pressPixel.rgb, pressPixel.a);`);
    };
    node.material=cloth;
    prints.push(cloth);
  });
  return ()=>{for(const cloth of prints)cloth.dispose();ink.dispose();};
}
