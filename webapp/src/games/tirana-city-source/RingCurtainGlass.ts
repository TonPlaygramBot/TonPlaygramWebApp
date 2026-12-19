export const RING_WAY='449527787';
export const RING_CURTAIN_CLASS=15;
const ring=[[-1255679,-571105],[-1272883,-578886],[-1330656,-604456],[-1337761,-588248],[-1346305,-568756],[-1237087,-522280],[-1249602,-555142]];
const mergedRing=[[-125568,-57110],[-127288,-57889],[-133066,-60446],[-133776,-58825],[-134630,-56876],[-123709,-52228],[-124960,-55514]];
type Host={id:string|number;p:number[][];h:number};
export const reviewedRingCurtain=(b:Host,height:number)=>String(b.id)===RING_WAY&&
 height===35.2&&b.h===35.2&&b.p.length===ring.length&&(b.p.every(([x,z],i)=>Math.round(x*1000)===ring[i][0]&&Math.round(z*1000)===ring[i][1])||
 b.p.every(([x,z],i)=>Math.round(x*100)===mergedRing[i][0]&&Math.round(z*100)===mergedRing[i][1]));


// Evaluated only for the marked existing shell faces, above its shop layer.
export const ringCurtainGLSL=`
        if (abs(sourceFinish-15.)<.5 && vCityFacade.y>1.03) {
          vec2 local=vCityFacade.xy*4.;
          vec2 uv=local/vec2(2.15,3.2);
          vec2 split=min(fract(uv),1.-fract(uv));
          vec2 aa=clamp(fwidth(uv),vec2(.004),vec2(.11));
          float seal=1.-min(smoothstep(.018-aa.x,.026+aa.x,split.x),smoothstep(.015-aa.y,.026+aa.y,split.y));
          float seed=fract(sin(dot(floor(uv),vec2(21.3,7.6)))*21731.47);
          vec3 eye=normalize(vViewPosition);
          vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          float skyHeight=smoothstep(-.12,.57,ray.y);
          float skyMask=smoothstep(-.23,-.02,ray.y);
          float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
          vec3 dayTint=mix(vec3(.055,.10,.145),mix(vec3(.32,.44,.56),vec3(.115,.285,.51),skyHeight),skyMask);
          vec3 nightTint=mix(vec3(.012,.026,.048),vec3(.05,.089,.133),skyHeight);
          vec3 refl=mix(dayTint,nightTint,clamp(tiranaGlassWeather.y,0.,1.));
          vec3 blue=vec3(.045,.138,.22)*(.88+.17*seed);
          diffuseColor.rgb=mix(blue,vec3(.065,.077,.087),seal);
          totalEmissiveRadiance+=refl*(.53+.34*grazing)*(.83+.16*seed)*(1.-seal);
        }
`;
