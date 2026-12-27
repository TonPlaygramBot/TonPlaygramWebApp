import * as T from 'three';

// The two Sprinters share materials, as do a tanker and its reserve.
// Swap only the burning instance. Borrow its textures and keep the soot
// pattern fixed to the sheet metal as the suspension settles.
export function scorchedBody(root:T.Group) {
  const panels:{mesh:T.Mesh, finish:T.MeshStandardMaterial}[]=[];
  root.traverse(mesh=>{
    if (mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)
      panels.push({mesh,finish:mesh.material});
  });
  const burnt=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  const progress={value:0};
  function stain(finish:T.MeshStandardMaterial) {
    const m=finish.clone();
    m.name='Revolucion · scorched metal';
    m.onBeforeCompile=shader=>{
      shader.uniforms.burn=progress;
      shader.vertexShader='varying vec3 panelPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\npanelPoint=position;');
      shader.fragmentShader='varying vec3 panelPoint;\nuniform float burn;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
          vec3 p=panelPoint;
          float grain=fract(sin(dot(floor(p*123.),vec3(41.1,93.2,43.7)))*9479.);
          float soot=.5+.19*sin(5.6*p.y+cos(p.x*4.2))+.14*sin(p.z*8.+p.x*3.)+.15*grain;
          float charDepth=smoothstep(.12,.91,burn+.47*(soot-.55));
          vec3 ash=mix(vec3(.009,.008,.008),vec3(.064,.052,.042),soot*grain);
          diffuseColor.rgb=mix(diffuseColor.rgb,ash+.035*diffuseColor.rgb,charDepth);`);
    };
    burnt.set(finish,m);
    return m;
  }
  function update(value:number) {
    if (progress.value===value) return;
    const swap=!!progress.value!==!!value;
    progress.value=value;
    if (swap) for (const {mesh,finish} of panels) {
      mesh.material=value ? burnt.get(finish) ?? stain(finish) : finish;
    }
    for (const [finish,m] of burnt) {
      m.roughness=T.MathUtils.lerp(finish.roughness,1,value);
      m.metalness=finish.metalness*(1-value);
      m.emissiveIntensity=finish.emissiveIntensity*(1-value);
    }
  }
  return {update,dispose() {
    update(0);
    for (const m of burnt.values()) m.dispose();
    burnt.clear();
  }};
}
