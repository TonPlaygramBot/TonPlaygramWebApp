import {MeshStandardMaterial, SkinnedMesh, Vector3, type Group} from 'three';
import type {LegHit} from './arcadePhysics.mjs';

// Read the same bind-space position as the clothing vertices, before
// skinning. This follows the folds on either side of the knee even when
// the lower leg turns sharply. There is no decal plane to detach or clip.
export function legScuff(group:Group, releases:(()=>void)[]) {
  const spot=new Vector3();
  const parts:{mesh:SkinnedMesh, clean:MeshStandardMaterial, stained:MeshStandardMaterial}[]=[];
  group.traverse(mesh=>{
    if (!(mesh instanceof SkinnedMesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
    const clean=mesh.material;
    if (clean.name!=='Woven navy uniform' && clean.name!=='Mindfront leather boots') return;
    const stained=clean.clone();
    stained.onBeforeCompile=shader=>{
      shader.uniforms.scuffCentre={value:spot};
      shader.vertexShader='varying vec3 clothPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nclothPoint = position;');
      shader.fragmentShader='varying vec3 clothPoint;\nuniform vec3 scuffCentre;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>', `
          #include <color_fragment>
          vec3 d = clothPoint - scuffCentre;
          d.y += .23 * d.x;
          float wear = length(d * vec3(12., 16., 12.));
          float grain = sin(395. * d.y + 2. * sin(d.z * 137.)) * cos(173. * (d.x + d.z));
          float edge = 1. - smoothstep(.24, 1., wear + .14 * grain);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .029, .017) * (1. + .27 * grain), .86 * edge);
        `);
    };
    releases.push(()=>stained.dispose());
    parts.push({mesh,clean,stained});
  });
  return (hit?:LegHit|null)=>{
    if (hit) {
      // The authored skin faces +Z, rotated by pi in the street frame.
      const {side,height,angle}=hit;
      spot.set(-side*(.205-.09*height)-.09*Math.sin(angle),height,.018+.09*Math.cos(angle));
    }
    for (const part of parts) part.mesh.material=hit ? part.stained : part.clean;
  };
}
