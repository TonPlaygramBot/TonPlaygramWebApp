import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Author one indexed bike in metre units. The vertex mask lets each instance
// recolour the enamel without tinting the tyres, spokes, lamps or saddle.
// The extra byte distinguishes the authored materials in the same draw;
// it does not affect geometry, placements, recoloring, or gameplay.
export function bicycleFinish() {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .54, metalness: .23 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float enamel;\nattribute float cycleFinish;\nvarying float vCycleFinish;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb, vColor.rgb, enamel);')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCycleFinish=cycleFinish;');
    shader.fragmentShader='varying float vCycleFinish;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(vCycleFinish>0.5&&vCycleFinish<1.5) roughnessFactor=.94;
        else if(vCycleFinish>1.5&&vCycleFinish<2.5) roughnessFactor=.31;
        else if(vCycleFinish>2.5&&vCycleFinish<3.5) roughnessFactor=.64;
        else if(vCycleFinish>3.5&&vCycleFinish<4.5) roughnessFactor=.81;
        else if(vCycleFinish>4.5&&vCycleFinish<5.5) roughnessFactor=.36;
        else if(vCycleFinish>5.5&&vCycleFinish<6.5) roughnessFactor=.44;
      `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        if(vCycleFinish>0.5)metalnessFactor=0.;
        if(vCycleFinish>1.5&&vCycleFinish<2.5)metalnessFactor=.82;
        else if(vCycleFinish>2.5&&vCycleFinish<3.5)metalnessFactor=.32;
        else if(vCycleFinish>4.5&&vCycleFinish<5.5)metalnessFactor=.09;
      `);
  };
  mat.customProgramCacheKey = () => 'tirana-city-cycle-finish-v2';
  return mat;
}

type XYZ = [number, number, number];
const rubber=0x21232a, chrome=0xc1c8c8, iron=0x48515a, leather=0x5b3324, paint=-1;
const up = new T.Vector3(0,1,0);
const both = [-1,1];

export function cityBicycleGeometry() {
  const parts: T.BufferGeometry[] = [];
  function add(g:T.BufferGeometry, tint:number, x:number,y:number,z:number) {
    const n = g.getAttribute('position').count;
    const color = new T.Color(tint===paint ? 0xffffff : tint);
    const rgb = new Float32Array(n*3);
    for(let i=0; i<n; i++) color.toArray(rgb,3*i);
    g.deleteAttribute('uv');
    g.setAttribute('enamel',new T.BufferAttribute(new Float32Array(n).fill(tint===paint ? 1 : 0),1));
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    const finish=tint===rubber?1:tint===chrome?2:tint===iron?3:tint===leather?4:tint===paint?5:6;
    g.setAttribute('cycleFinish',new T.Uint8BufferAttribute(new Uint8Array(n).fill(finish),1));
    parts.push(g.translate(x,y,z));
  }
  function tube(tint:number, r:number, a:XYZ, b:XYZ, sides=6) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const g = new T.CylinderGeometry(r,r,axis.length(),sides,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
    add(g,tint,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  }
  function block(tint:number, size:XYZ, center:XYZ) {
    add(new T.BoxGeometry(...size),tint,...center);
  }
  function hub(tint:number, r:number, length:number, x:number, y:number, z:number) {
    add(new T.CylinderGeometry(r,r,length,12).rotateX(Math.PI/2),tint,x,y,z);
  }
  for (const x of [-.53,.53]) {
    add(new T.TorusGeometry(.328,.025,6,32),rubber,x,.353,0);
    add(new T.TorusGeometry(.299,.012,5,32),chrome,x,.353,0);
    hub(iron,.026,.116,x,.353,0);
    for (let i=0;i<24;i++) {
      const a=i*Math.PI/12, b=a+(i%4<2 ? .86 : -.86);
      tube(chrome,.0025,[x+.023*Math.cos(b),.353+.023*Math.sin(b),i%2 ? .031 : -.031],
        [x+.297*Math.cos(a),.353+.297*Math.sin(a),0],3);
    }
    const start = x<0 ? .26 : .99;
    const hood = new T.TorusGeometry(.379,.014,5,16,1.98).rotateZ(start).scale(1,1,2.6);
    add(hood,iron,x,.353,0);
    for (const k of both) {
      tube(chrome,.004,[x,.353,.043*k],[x+Math.sign(x)*.24,.645,.026*k],4);
      tube(paint,.015,[x,.353,.046*k],x<0 ? [-.18,.795,.012*k] : [.384,.774,.024*k]);
    }
  }
  // Drivetrain and crank arms
  const crank:XYZ=[-.054,.326,0];
  hub(iron,.04,.131,...crank);
  hub(iron,.043,.013,-.53,.353,.052);
  hub(chrome,.086,.011,-.054,.326,.055);
  hub(iron,.068,.013,-.054,.326,.055);
  for (const k of both) {
    tube(paint,.013,[-.53,.353,.044*k],[-.054,.326,.033*k]);
    tube(iron,.006,[-.53,.353+.043*k,.055],[-.054,.326+.086*k,.055],4);
    const x=-.054+.119*k, y=.326-.081*k;
    tube(chrome,.013,[-.054,.326,.071*k],[x,y,.071*k]);
    block(rubber,[.07,.019,.104],[x,y,.111*k]);
    block(0xe69234,[.048,.009,.005],[x,y,.164*k]);
  }
  tube(paint,.024,crank,[.39,.76,0],8);
  tube(paint,.022,crank,[-.18,.8,0],8);
  tube(paint,.019,[-.17,.76,0],[.38,.814,0],8);
  tube(0xe8d8bf,.0196,[.18,.794,0],[.28,.804,0],8);
  tube(paint,.029,[.409,.704,0],[.36,.867,0],8);
  tube(chrome,.016,[-.18,.8,0],[-.218,.932,0]);
  const saddle = new T.SphereGeometry(1,10,6);
  const p=saddle.getAttribute('position');
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i);
    p.setXYZ(i,x*.134,p.getY(i)*.034+.009*x*x,p.getZ(i)*(.069-.042*x));
  }
  saddle.computeVertexNormals();
  add(saddle,leather,-.193,.925,0);
  // Rear carrier, reflector, swept bars and fork-mounted light
  for (const k of both) {
    tube(iron,.009,[-.53,.353,.058*k],[-.668,.777,.072*k]);
    tube(iron,.01,[-.195,.78,.021*k],[-.753,.78,.072*k]);
    tube(chrome,.014,[.313,1.017,0],[.302,1.048,k*.142]);
    tube(leather,.023,[.302,1.048,k*.142],[.21,1.04,k*.251],8);
    tube(chrome,.007,[.302,1.048,k*.142],[.28,.998,k*.228]);
  }
  for(const x of [-.74,-.65,-.56,-.47,-.38])tube(iron,.007,[x,.78,-.069],[x,.78,.069],4);
  block(0xcf3728,[.033,.049,.081],[-.751,.766,0]);
  tube(chrome,.019,[.36,.867,0],[.313,1.024,0]);
  block(iron,[.073,.063,.061],[.446,.806,0]);
  block(0xffedb8,[.012,.048,.046],[.486,.81,0]);
  // Tapered market basket with a rolled top rim
  block(iron,[.248,.014,.274],[.604,.84,0]);
  for (let i=0;i<=4;i++) {
    const u=i/4, x=.123+u*.036, z=.136+u*.041, y=.84+u*.219;
    for (const k of both) {
      tube(iron,i===4?.009:.004,[.604-x,y,k*z],[.604+x,y,k*z],4);
      tube(iron,i===4?.009:.004,[.604+k*x,y,-z],[.604+k*x,y,z],4);
      const t=i/2-1;
      tube(iron,.004,[.604+t*.123,.84,k*.136],[.604+t*.159,1.059,k*.177],4);
      if (i>0&&i<4) tube(iron,.004,[.604+k*.123,.84,t*.136],[.604+k*.159,1.059,t*.177],4);
    }
  }
  for (const k of both) tube(chrome,.008,[.53,.353,k*.056],[.672,.84,k*.095]);
  const geometry=mergeGeometries(parts);
  for(const part of parts) part.dispose();
  return geometry;
}
