import {Vector4} from 'three';
import type {MeshStandardMaterial} from 'three';

// Seven illuminated bars, clockwise from the top with the middle bar last.
// A single uniform is shared by every header. A minute change never redraws
// route diagrams, allocates another atlas or alters a boarding point.
const masks=[63,6,91,79,102,109,125,7,127,111];

export class ShelterClock {
  readonly digits=new Vector4(-1,-1,-1,-1);
  private minute=-1;

  setTime(hour:number) {
    if(!Number.isFinite(hour))return;
    const minute=((Math.floor(hour*60)%1440)+1440)%1440;
    if(this.minute===minute)return;
    this.minute=minute;
    const h=Math.floor(minute/60),m=minute%60;
    this.digits.set(masks[Math.floor(h/10)],masks[h%10],masks[Math.floor(m/10)],masks[m%10]);
  }

  bind(material:MeshStandardMaterial,headerUV:number) {
    material.onBeforeCompile=shader=>{
      shader.uniforms.cityDigits={value:this.digits};
      shader.uniforms.headerUV={value:headerUV};
      shader.vertexShader='attribute vec4 panelRect; varying vec2 vClock; uniform float headerUV;\n'+
        shader.vertexShader.replace('#include <uv_vertex>',`
          #include <uv_vertex>
          vClock=abs(panelRect.z-headerUV)<.0001 ? uv : vec2(-1.);
          #ifdef USE_MAP
            vMapUv = panelRect.xy + panelRect.zw * vMapUv;
          #endif
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv = panelRect.xy + panelRect.zw * vEmissiveMapUv;
          #endif
        `);
      shader.fragmentShader=`
        varying vec2 vClock;
        uniform vec4 cityDigits;
        float bar(vec2 p,vec2 halfSize,float mask,float bit,float aa){
          vec2 edge=abs(p)-halfSize;
          return mod(floor(mask/bit),2.)*(1.-smoothstep(-aa,aa,max(edge.x,edge.y)));
        }
        float segmentDigit(vec2 p,float mask,float aa){
          vec2 horizontal=vec2(.255,.063),vertical=horizontal.yx;
          float top=bar(p-vec2(0.,.595),horizontal,mask,1.,aa);
          float bottom=bar(p+vec2(0.,.595),horizontal,mask,8.,aa);
          float centre=bar(p,horizontal,mask,64.,aa);
          vec2 q=abs(p)-vec2(.303,.296);
          float side=p.x<0.?(p.y>0.?32.:16.):(p.y>0.?2.:4.);
          return max(max(top,bottom),max(centre,bar(q,vertical,mask,side,aa)));
        }
      `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
         #include <emissivemap_fragment>
         // Leave the header unlit until the host supplies the game time.
         vec2 atClock=(vClock-vec2(.88,.522))*vec2(21.,3.25);
         float aa=clamp(fwidth(atClock.x)*.6,.014,.17);
         if(cityDigits.x>=0. && abs(atClock.x)<2.34 && abs(atClock.y)<.95){
           float x=abs(atClock.x);
           float mask=atClock.x<0.?(x>1.2?cityDigits.x:cityDigits.y):(x>1.2?cityDigits.w:cityDigits.z);
           float lit=segmentDigit(vec2(sign(atClock.x)*(x-(x>1.2?1.7:.7)),atClock.y),mask,aa);
           float dotDistance=length(vec2(x,abs(atClock.y)-.255));
           lit=max(lit,1.-smoothstep(.085-aa,.085+aa,dotDistance));
           float rim=step(.9,abs(atClock.y))+step(2.29,x);
           diffuseColor.rgb=vec3(.012,.017,.021)+.102*rim;
           totalEmissiveRadiance=vec3(.011,.015,.021)+vec3(1.,.537,.102)*lit;
         }
      `);
    };
    material.customProgramCacheKey=()=> 'tirana-transit-panel-v4';
  }
}
