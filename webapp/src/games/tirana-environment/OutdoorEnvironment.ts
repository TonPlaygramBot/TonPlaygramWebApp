import * as T from 'three';
import {registerVehicleSky} from './vehicleSky';

// The skyline visible to the player stays under the city weather renderer.
// A small procedural sky and block silhouettes supply vehicle reflections.
export class OutdoorEnvironment {
  private target?: T.WebGLRenderTarget;
  private previous: T.Texture | null;
  private unlink?:()=>void;
  error = '';
  constructor(private scene: T.Scene, renderer: T.WebGLRenderer, skyUniforms?:Record<string,T.IUniform>) {
    this.previous = scene.environment;
    const sky = new T.Scene();
    const geometry = new T.SphereGeometry(40, 32, 18);
    const material = new T.ShaderMaterial({
      side:T.BackSide,
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        varying vec3 direction;
        void main() {
          vec3 d = normalize(direction);
          vec3 horizon = vec3(1.06,1.15,1.29);
          vec3 col = mix(horizon,vec3(.27,.55,.98),smoothstep(.0,.9,d.y));
          float sector = floor(atan(d.z,d.x)*6.);
          float block = fract(sin(51.71*sector)*137.63);
          if (d.y < block*.29) col = vec3(.19,.21,.24) * (.64 + block);
          if (d.y < 0.) col = vec3(.115,.126,.135);
          // The directional light and live sky own the moving solar highlight.
          gl_FragColor = vec4(col,1.);
        }`
    });
    sky.add(new T.Mesh(geometry,material));
    const pmrem = new T.PMREMGenerator(renderer);
    try {
      this.target = pmrem.fromScene(sky,.018);
      scene.environment = this.target.texture;
      if(skyUniforms)this.unlink=registerVehicleSky(renderer,skyUniforms);
    } catch (error) {
      this.error = String(error);
      console.warn('Tirana reflections unavailable',error);
    } finally {
      material.dispose();
      geometry.dispose();
      pmrem.dispose();
    }
  }
  dispose() {
    this.unlink?.();this.unlink=undefined;
    if(this.target && this.scene.environment===this.target.texture) this.scene.environment = this.previous;
    this.target?.dispose();
    this.target = undefined;
  }
}
