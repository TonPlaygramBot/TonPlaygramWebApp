// The coffee() artwork in shopDisplayArt.mjs uses two 240px cells with a
// top-left origin. Keep details on their own depth planes, including on
// mirrored counters. The existing Career sky clock runs through dry weather.
export const shopCafeActivity = /* glsl */ `
#if defined(TIRANA_ROOM_DEPTH) && defined(TIRANA_PANE_RAIN)
  #define TIRANA_CAFE_ACTIVITY
  vec3 espressoMachine(vec3 room,vec2 uv,float detail,float aa) {
    vec2 p=vec2(uv.x,1.-uv.y)*240.;
    if(p.x<20. || p.x>143. || p.y<101. || p.y>172.)return room;
    vec3 paint=room;
    float rightGroup=step(76.,p.x);
    float x=p.x-45.-62.*rightGroup;
    // Vary the phase by fixed room dimensions, not camera distance.
    float phase=1.679*vRoom.z+.29*vRoom.x+.5*step(0.,vDisplay.w);
    float cycle=fract(paneTime*.07+.5*rightGroup+phase);
    float pressure=smoothstep(.015,.09,cycle)*(1.-smoothstep(.34,.44,cycle));
    if(p.y<122.){
      // Brushed bezels, an ivory pressure gauge and a lit brew switch.
      vec2 dial=vec2(x,p.y-111.);
      float r=length(dial);
      if(r<10.) {
        vec2 needle=normalize(vec2(mix(-1.,1.,pressure),-.72));
        float d=length(dial-needle*clamp(dot(dial,needle),0.,4.8));
        vec2 edge=abs(dial);
        float ticks=min(min(edge.x,edge.y),abs(edge.x-edge.y)*.71);
        float mark=smoothstep(4.4,5.,r)*(1.-smoothstep(.18,.34+aa,ticks));
        vec3 face=vec3(.88,.8,.59)*(1.-.88*mark);
        face=mix(vec3(.035,.017,.012),face,smoothstep(.24,.42+aa,min(d,r*.55)));
        float bevel=.24+.26*abs(dial.x)*.1+.34*smoothstep(-2.,5.,-dial.y);
        vec3 metal=vec3(.93,.96,1.)*bevel*(.48+.52*smoothstep(6.,7.,r));
        paint=mix(paint,mix(face,metal,smoothstep(5.6-aa,5.8+aa,r)),1.-smoothstep(8.,9.5,r));
      }else{
        vec2 key=vec2(abs(x)-17.,p.y-111.);
        float rim=length(key);
        vec3 led=mix(vec3(.35,.13,.04),vec3(.36,1.,.63),pressure);
        paint=mix(paint,vec3(.032,.026,.022),1.-smoothstep(3.,4.+aa,rim));
        paint+=led*(1.-smoothstep(1.,2.+aa,rim));
        paint+=.38*(1.-smoothstep(.35,.7+aa,length(key+vec2(.5,.8))));
      }
    }else if(p.y>135. && p.y<148.){
      // The stream reaches the liquid only after the gauge has risen.
      float y=p.y-135.;
      float arrival=cycle-.0012*y;
      float pour=smoothstep(.07,.091,arrival)*(1.-smoothstep(.32,.336,arrival));
      float thread=1.-smoothstep(.38-.016*y,.82+aa,abs(x));
      float crest=1.-smoothstep(.16,.42+aa,abs(x+.25));
      vec3 caramel=vec3(.28,.073,.011)+vec3(.47,.22,.055)*crest;
      paint=mix(paint,caramel,thread*pour);
      float crema=1.-smoothstep(.75,1.7+aa,length(vec2(x*.24,(y-12.)*1.6)));
      paint+=pour*crema*vec3(.31,.134,.03);
    }else if(p.y>165.){
      float slots=abs(fract(x/4.)-.5);
      float grate=(1.-smoothstep(.07,.18+.16*aa,slots))*smoothstep(165.,168.,p.y)
        *(1.-smoothstep(.43,.93,aa))*(1.-smoothstep(170.,172.,p.y));
      paint*=1.-.78*grate;
    }
    return mix(room,paint,detail);
  }

  vec3 coffeeSteam(vec3 room,vec2 uv,float detail) {
    vec2 p=vec2(uv.x,1.-uv.y)*240.;
    float second=step(78.,p.x);
    // Cup origins (51,199), (105,199), rim at -20, scales 1 and .87.
    float x=p.x-51.-54.*second;
    float h=179.+2.6*second-p.y;
    if(abs(x)>22. || h<0. || h>42.)return room;
    float phase=h*.19-paneTime*2.2+second*3.+vRoom.x+vRoom.z;
    float curl=x-(1.1+.11*h)*sin(phase*.65)-1.5*sin(phase*1.34);
    float wisp=1.-smoothstep(.3,2.8+.24*h,abs(curl));
    float vapor=wisp*smoothstep(0.,4.,h)*(1.-smoothstep(8.,42.,h));
    return mix(room,vec3(.93,.89,.81),detail*vapor*(.17+.055*sin(phase)));
  }
#endif
`;
