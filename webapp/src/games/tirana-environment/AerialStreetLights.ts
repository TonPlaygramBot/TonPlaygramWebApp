import * as T from 'three';
import {AerialRoadLightmap} from './AerialRoadLightmap';

type Lamp = {x:number;z:number;yaw:number;height:number;style:string};
type Nearby = (viewer:{x:number;z:number}, radius:number, limit:number)=>Lamp[];
const MAX_POINTS=1100;
const AERIAL_ENTRY=34;
const AERIAL_FULL=76;

/**
 * One altitude-only emissive layer over the original lamp heads. Their lamps
 * face down at pavement level, so the underside emissive meshes and the small
 * surface-light pool are not sufficient when the camera looks down on the city.
 * This render LOD uses the same surveyed/filtered registry as the street view.
 */
export class AerialStreetLights {
  readonly geometry=new T.BufferGeometry();
  readonly positions=new T.BufferAttribute(new Float32Array(MAX_POINTS*3),3).setUsage(T.DynamicDrawUsage);
  readonly material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{strength:{value:0},pixelScale:{value:1},reach:{value:1200}},
    vertexShader:`
      uniform float pixelScale;
      uniform float reach;
      varying float falloff;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        float d=max(1.,-mv.z);
        falloff=1.-smoothstep(reach*.55,reach,d);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(1880./d,5.0,10.0)*pixelScale;
      }`,
    fragmentShader:`
      uniform float strength;
      varying float falloff;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float core=1.-smoothstep(.08,.43,r);
        float halo=(1.-smoothstep(.15,1.,r))*.47;
        gl_FragColor=vec4(1.,.73,.39,(core*.90+halo)*strength*falloff);
        #include <colorspace_fragment>
      }`
  });
  readonly points=new T.Points(this.geometry,this.material);
  private forward=new T.Vector3();
  private center={x:0,z:0};
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastTime=-Infinity;
  private lastBattery?:boolean;
  private ground=new Map<Lamp,number>();
  private readonly roadLightmap?: AerialRoadLightmap;
  constructor(private nearby:Nearby, private heightAt:(x:number,z:number)=>number, asphalt?:T.MeshStandardMaterial){
    if(asphalt)this.roadLightmap=new AerialRoadLightmap(asphalt);
    this.geometry.setAttribute('position',this.positions);
    this.geometry.setDrawRange(0,0);
    this.points.name='Tirana: aerial street-lamp visibility';
    this.points.frustumCulled=false; // bounded local selection below; terrain/roofs still depth test
    this.points.visible=false;
  }
  update(camera:T.PerspectiveCamera,seconds:number,battery:boolean,street:number,pixelRatio:number,fixtures?:readonly Lamp[]){
    const {x,y,z}=camera.position;
    const above=y-this.heightAt(x,z);
    const flight=T.MathUtils.smoothstep(above,AERIAL_ENTRY,AERIAL_FULL);
    const strength=street*flight*.88;
    if(fixtures)this.roadLightmap?.setStreet(camera.position,fixtures,street*(1-flight),battery);
    this.roadLightmap?.setStrength(strength);
    if(!(strength>.002)){
      this.points.visible=false;
      return;
    }
    this.material.uniforms.strength.value=strength;
    this.material.uniforms.pixelScale.value=T.MathUtils.clamp(pixelRatio,.6,1.65);
    // At the top of the civilian flight envelope the boresight-to-ground
    // distance can exceed the low-aircraft fade range on the battery profile.
    const highFlight=T.MathUtils.smoothstep(above,220,620);
    this.material.uniforms.reach.value=(battery?1050:1480)+highFlight*(battery?340:260);
    // Choose the visible footprint, not the avatar's position. A shallow
    // downward look shifts the selection forward without chasing the horizon.
    camera.getWorldDirection(this.forward);
    const lowLookAhead=this.forward.y<-.08?Math.min(320,above/-this.forward.y*.45):230;
    // Keep the same search radius and point cap: move the sampling footprint
    // toward the actual view at high altitude, rather than growing the query.
    const highLookAhead=this.forward.y<-.08?Math.min(1150,above/-this.forward.y):lowLookAhead;
    const lookAhead=T.MathUtils.lerp(lowLookAhead,highLookAhead,highFlight);
    this.center.x=x+this.forward.x*lookAhead;
    this.center.z=z+this.forward.z*lookAhead;
    const moved=(this.center.x-this.lastX)**2+(this.center.z-this.lastZ)**2;
    if(battery!==this.lastBattery||seconds<this.lastTime||moved>=65*65||(moved>=24*24&&seconds-this.lastTime>=.24)){
      this.lastTime=seconds;this.lastX=this.center.x;this.lastZ=this.center.z;this.lastBattery=battery;
      const selected=this.nearby(this.center,battery?750:1100,battery?540:MAX_POINTS);
      const count=Math.min(selected.length,battery?540:MAX_POINTS);
      if(this.ground.size>MAX_POINTS*3)this.ground.clear();
      for(let i=0;i<count;i++){
        const lamp=selected[i];
        let y0=this.ground.get(lamp);
        if(y0===undefined){y0=this.heightAt(lamp.x,lamp.z);this.ground.set(lamp,y0);}
        const crown=lamp.style==='lana-boulevard-crown';
        const reach=crown?0:1.35;
        this.positions.setXYZ(i,lamp.x+Math.cos(lamp.yaw)*reach,y0+(lamp.height||6.4)+(crown?.42:.055),lamp.z-Math.sin(lamp.yaw)*reach);
      }
      this.roadLightmap?.rebuild(this.center,selected,count);
      this.geometry.setDrawRange(0,count);
      if(count){
        this.positions.clearUpdateRanges();
        this.positions.addUpdateRange(0,count*3);
        this.positions.needsUpdate=true;
      }
    }
    this.points.visible=this.geometry.drawRange.count>0;
  }
  dispose(){
    this.points.removeFromParent();
    this.roadLightmap?.dispose();
    this.geometry.dispose();this.material.dispose();this.ground.clear();
  }
}
