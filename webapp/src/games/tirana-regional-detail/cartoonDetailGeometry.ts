import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Part=[color:number,w:number,h:number,d:number,x:number,y:number,z:number];
const cream=0xffdaa0, ink=0x435277, glass=0x80bedc, red=0xe28f84;

function batch(parts:readonly Part[],extras:readonly {color:number;g:T.BufferGeometry}[]=[]){
  const inputs=[...parts.map(([color,w,h,d,x,y,z])=>({color,g:new T.BoxGeometry(w,h,d).translate(x,y,z)})),...extras];
  const geometries=inputs.map(({color,g})=>{
    const geometry=g.index?g.toNonIndexed():g;
    if(geometry!==g)g.dispose();
    const tint=new T.Color(color),n=geometry.getAttribute('position').count,colors=new Float32Array(n*3);
    for(let i=0;i<colors.length;i+=3){colors[i]=tint.r;colors[i+1]=tint.g;colors[i+2]=tint.b;}
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    return geometry;
  });
  const result=mergeGeometries(geometries);
  geometries.forEach(g=>g.dispose());
  if(!result)throw Error('Tirana cartoon detail merge failed');
  result.computeBoundingSphere();
  return result;
}

/** Original phone-sized silhouettes aligned with existing facade anchors. */
export function proceduralRegionalKit(){
  const kit:Record<string,Part[]>={
    window:[[cream,1.61,1.64,.20,0,0,.095],[glass,1.36,1.38,.018,0,0,.204],
      [cream,.05,1.38,.025,0,0,.218],[cream,1.8,.12,.38,0,-.81,.218]],
    balcony:[[cream,2.10,.13,.98,0,0,.44],[ink,1.98,.10,.09,0,.88,.905],
      [glass,1.98,.58,.075,0,.49,.895],[ink,.09,.82,.09,-.96,.44,.90],[ink,.09,.82,.09,.96,.44,.90]],
    ac:[[cream,.7,.48,.39,0,-.025,.20],[ink,.36,.29,.025,0,-.025,.401],[red,.20,.09,.025,0,-.025,.426]],
    plinth:[[ink,1,.38,.20,0,.19,.098],[cream,1,.105,.25,0,.435,.11]],
    gutter:[[ink,1,.13,.17,0,.058,.013],[cream,1,.045,.13,0,.126,.027]],
    downpipe:[[ink,.075,1,.08,0,.50,.072],[cream,.11,.04,.12,0,.74,.073]],
    porch:[[cream,.11,2.5,.13,-1.20,1.25,1.17],[cream,.11,2.5,.13,1.20,1.25,1.17],
      [red,2.78,.16,1.57,0,2.58,.665],[cream,2.65,.08,.10,0,2.49,1.41]],
    coping:[[ink,1,.44,.32,0,.22,0],[cream,1,.115,.35,0,.497,0]],
  };
  const entries=Object.fromEntries(Object.entries(kit).map(([k,v])=>[k,batch(v)]));
  entries.tank=batch([],[
    {color:ink,g:new T.CylinderGeometry(.62,.65,1.20,10).translate(0,.60,0)},
    {color:cream,g:new T.CylinderGeometry(.28,.28,.10,10).translate(0,1.25,0)},
  ]);
  return entries;
}

/** Retain the 4.8 m market envelope without a baked model or external art. */
export function proceduralMarket(produce:boolean) {
  const parts:Part[]=[
    [cream,4.8,2.46,.16,0,1.23,-.12],[glass,4.34,1.86,.04,0,1.30,-.022],
    [ink,4.8,.72,.20,0,2.97,-.07],[cream,.08,2.00,.075,0,1.30,.02],
  ];
  const accent=produce?0x79b471:red;
  parts.push([accent,4.8,.13,.75,0,2.57,.425]);
  const extras:{color:number;g:T.BufferGeometry}[]=[];
  for(let i=0;i<8;i++)extras.push({color:i%2===0?accent:cream,
    g:new T.PlaneGeometry(.60,.75).rotateX(-Math.PI/2).translate(-2.1+i*.60,2.637,.425)});
  if(produce)for(const x of [-1.65,.86]){
    parts.push([ink,1.23,.81,.57,x,.405,.69],[cream,1.31,.10,.62,x,.84,.69]);
    for(let i=0;i<5;i++)extras.push({color:i%2===0?0xffb14f:0x94c962,
      g:new T.IcosahedronGeometry(.095,0).translate(x-.46+i*.22,.97,.73)});
  }
  return batch(parts,extras);
}
