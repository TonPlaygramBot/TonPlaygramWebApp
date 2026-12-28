import type {MeshStandardMaterial} from 'three';
import {followVehicleSky} from '../../tirana-environment/vehicleSky';

/**
 * Near LOD only. The six doors and transom are one opaque GLB mesh with no UVs.
 * Work in the south frontage basis from square-review.json and dimensions in
 * export_career_square.py. A single recessed, softly lit plane spans the doors.
 * The recess is an optical detail, not an imported or traversable interior.
 */
export function finishLobbyGlass(glass:MeshStandardMaterial) {
  glass.customProgramCacheKey=()=> 'career-lobby-glass-v1';
  glass.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        varying vec2 vLobby;
      `)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 lobbyXZ=(modelMatrix*vec4(position,1.)).xz-vec2(-18.285,-236.75);
        vLobby=vec2(dot(lobbyXZ,vec2(.98025947,-.19771537)),position.y);
      `);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 vLobby;
      `)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
        vec2 sight=vec2(dot(eye.xz,vec2(.98025947,-.19771537)),eye.y);
        float facing=clamp(dot(eye.xz,vec2(.19771537,.98025947)),.0,1.);
        vec2 inner=vLobby-sight*(2.75/max(.28,facing));
        // Contact at the rails, stone returns and the top of each reveal.
        float jamb=abs(fract(vLobby.x/1.33+.5)-.5)*1.33;
        float rail=min(min(vLobby.y-.20,3.84-vLobby.y),abs(vLobby.y-2.93));
        float reveal=.42+.58*smoothstep(.02,.155,min(jamb,rail));
        float soffit=1.-.52*smoothstep(2.52,3.82,vLobby.y);
        // Keep the evening light behind the frames. Fade the parallax at a
        // grazing angle or when its individual features become subpixel.
        float detail=smoothstep(.25,.72,facing)*(1.-smoothstep(.14,.52,length(fwidth(inner))));
        float inset=smoothstep(-.04,.16,inner.y)*(1.-smoothstep(3.15,3.85,inner.y));
        float lampX=abs(fract(inner.x/2.45+.5)-.5)*2.45;
        float wash=1.-smoothstep(.0,1.32,length(vec2(lampX,(inner.y-2.53)*.7)));
        float base=mix(.58,.19+.37*inset+.50*wash,detail);
        diffuseColor.rgb*=reveal*soffit*base;
        totalEmissiveRadiance*=reveal*soffit*mix(.23,.055+inset*(.115+.83*wash),detail);
      `);
  };
  // Share the vehicle's existing PMREM sample and live weather uniforms.
  followVehicleSky(glass);
}
