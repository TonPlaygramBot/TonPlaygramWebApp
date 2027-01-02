// The foreground cell of dining() in shopDisplayArt.mjs, in its original
// top-left 240px coordinates. All details travel with the same parallax ray.
export const shopDiningFinish = /* glsl */ `
#if defined(TIRANA_ROOM_DEPTH) && defined(TIRANA_PANE_RAIN)
  #define TIRANA_DINING_FINISH
  vec3 diningTable(vec3 room,vec2 uv,float detail,float aa,float viewX) {
    vec2 p=vec2(uv.x,1.-uv.y)*240.;
    if(p.y<122. || p.y>240. || p.x<20. || p.x>220.)return room;
    vec3 surface=room;
    // Plates centred at 58 and 182, with the stemware 22 units to the left.
    float plate=p.x-58.-124.*step(120.,p.x);
    vec2 glass=vec2(plate+22.,p.y-135.66);
    if(abs(glass.x)<7.4 && glass.y>0. && glass.y<18.){
      float bowl=length(vec2(glass.x,glass.y*.46));
      float water=smoothstep(4.8,5.6,glass.y)*(1.-smoothstep(6.5,8.,bowl));
      float rim=1.-smoothstep(.18,.62+aa,abs(glass.y-5.1));
      float glint=1.-smoothstep(.12,.59+aa,abs(glass.x-3.7+viewX*2.));
      surface+=vec3(.49,.64,.68)*(water*.17+rim*.34+glint*.58*(1.-smoothstep(5.,8.,bowl)));
    }
    // Bridge the gap below the bottle and planter with a narrow wood lip.
    float ledge=smoothstep(164.,166.,p.y)*(1.-smoothstep(170.,171.,p.y));
    ledge*=smoothstep(87.,91.,p.x)*(1.-smoothstep(149.,152.,p.x));
    float pot=smoothstep(8.,10.,abs(p.x-120.))+smoothstep(167.,169.,p.y);
    vec3 oak=vec3(.34,.14,.057)*(.54+.46*smoothstep(166.,171.,p.y));
    surface=mix(surface,oak,ledge*min(1.,pot));
    if(p.y>170.){
      // A woven linen runner over the table edge. Keep its shadow and
      // folds when the individual threads are too fine to resolve.
      float edge=59.-abs(p.x-120.);
      float cloth=smoothstep(.0,2.,edge)*smoothstep(171.,176.,p.y);
      if(cloth>0.){
        float weave=1.-smoothstep(.33,.76,aa);
        vec2 fibre=abs(fract(p*.42)-.5);
        float threads=(min(fibre.x,fibre.y)-.16)*weave;
        float band=1.-smoothstep(1.,1.65+aa,abs(edge-6.));
        float hem=1.-smoothstep(.15,.58+aa,abs(edge-10.));
        vec3 linen=surface*(.88+.09*sin(.21*p.x)+.054*sin(.58*p.x)+threads*.23);
        linen*=mix(vec3(1.),vec3(.62,.24,.15),.86*band+.52*hem);
        surface=mix(surface,linen,cloth);
      }
      float base=length(vec2(plate*.25,p.y-174.));
      float shadow=(1.-smoothstep(5.,10.,base))*smoothstep(174.,176.,p.y);
      surface*=1.-.42*shadow;
    }
    // Small votive between the existing planter and the right-hand glass.
    vec2 q=p-vec2(141.,171.);
    float night=smoothstep(.2,.86,shopWeather.y);
    if(abs(q.x)<18. && q.y> -38. && q.y<22.){
      float roll=1.-smoothstep(0.,5.,abs(q.x));
      float top=length(vec2(q.x,3.6*(q.y+11.)));
      float rim=max(abs(q.x)-4.9-.07*q.y,abs(q.y+6.)-5.-roll);
      float cup=1.-smoothstep(-aa,aa,min(rim,top-5.6));
      float brass=1.-smoothstep(.08,.72+aa,min(abs(rim),abs(top-5.)));
      float shine=1.-smoothstep(.2,1.+aa,abs(q.x+2.8+viewX));
      vec3 holder=mix(vec3(.075,.03,.01),vec3(.44,.2,.065),roll);
      holder=mix(holder,vec3(.64,.38,.15),brass)+.24*shine;
      holder=mix(holder,vec3(.91,.77,.52),1.-smoothstep(3.,4.6,top));
      surface=mix(surface,holder,cup);
      if(night>0.){
        float flame=sin(paneTime*5.+vRoom.z)*.45+sin(paneTime*8.3)*.23;
        float wick=length(vec2(q.x+.21*(q.y+13.)*flame,(q.y+15.)*.43));
        float halo=1.-smoothstep(1.,17.,length(vec2(q.x,(q.y+15.)*.77)));
        vec3 amber=vec3(1.,.51,.135)*night*(1.+.1*flame);
        surface+=amber*(.28*halo*halo+.36*cup*(1.-brass)+1.6*(1.-smoothstep(.38,1.6+aa,wick)));
      }
    }
    return mix(room,surface,detail*smoothstep(0.,1.,240.-p.y));
  }
#endif
`;
