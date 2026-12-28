import {MathUtils, Vector3, type WebGLProgramParametersWithUniforms} from 'three';

/** xy = direction of travel in world XZ, z = full exposure width in buffer
 * pixels. Project the current travel vector, never a previous colour buffer.
 * A camera cut, a relief datum change or a rejoin cannot smear the old view. */
export class RoadExposure {
  readonly flow = {value: new Vector3()};

  reset() { this.flow.value.set(0, 0, 0); }

  sample(speed:number, yaw:number, pixelRatio:number, enabled:boolean) {
    if (!enabled || !Number.isFinite(speed) || !Number.isFinite(yaw) ||
        !Number.isFinite(pixelRatio) || pixelRatio <= 0 || Math.abs(speed) <= 8) {
      this.reset();
      return;
    }
    const width = 6 * MathUtils.smoothstep(Math.abs(speed), 8, 36);
    this.flow.value.set(Math.sin(yaw), Math.cos(yaw), width * pixelRatio);
  }

  // Inject after the world-anchored scan warp, before wear, paint and rain.
  // The kernel is symmetric. Reversing the travel vector gives the same footprint.
  bind(shader:Pick<WebGLProgramParametersWithUniforms,'uniforms'|'fragmentShader'>) {
    shader.uniforms.tiranaRoadFlow = this.flow;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 tiranaRoadFlow;')
      .replace('diffuseColor *= sampledDiffuseColor;', `
        vec4 roadExposureColor = sampledDiffuseColor;
        #ifdef HIGH_PRECISION
        if (tiranaRoadFlow.z > 0.) {
          vec2 scanUV = vMapUv + asphaltOffset;
          vec2 dxScan = dFdx(scanUV), dyScan = dFdy(scanUV);
          vec3 travel = mat3(viewMatrix) * vec3(tiranaRoadFlow.x, 0., tiranaRoadFlow.y);
          // vViewPosition is the negated view-space position after CityRelief.
          vec2 ray = vViewPosition.xy / max(.1, vViewPosition.z);
          vec2 optical = travel.xy - ray * travel.z;
          float exposure = tiranaRoadFlow.z * smoothstep(.08,.40,ray.y) *
            (1.-smoothstep(7.,23.,vViewPosition.z)) * smoothstep(.045,.34,length(optical));
          if (exposure > .65) {
            vec2 stepPx = normalize(optical) * (.5 * exposure);
            vec2 offsetUV = dxScan * stepPx.x + dyScan * stepPx.y;
            vec3 streak = textureGrad(map,scanUV-offsetUV,dxScan,dyScan).rgb
                        + textureGrad(map,scanUV+offsetUV,dxScan,dyScan).rgb;
            roadExposureColor.rgb = mix(sampledDiffuseColor.rgb, .5 * streak, .60 * smoothstep(.65,1.8,exposure));
          }
        }
        #endif
        diffuseColor *= roadExposureColor;`);
  }
}
