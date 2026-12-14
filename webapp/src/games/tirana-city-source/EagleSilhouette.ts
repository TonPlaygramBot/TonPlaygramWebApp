import * as T from 'three';

// An original two-headed eagle for the Rogner roof and Assembly shield.
// Mirror the feathers and heads around a single centre line.
export function eagleSilhouette(width:number,height:number,depth:number){
  const half=[[0,.32],[.04,.44],[.15,.48],[.21,.42],[.12,.425],[.065,.36],[.1,.255],[.22,.34]];
  for(let j=0;j<6;j++){
    const y=.43-j*.105;
    half.push([.5-j*.007,y],[.478-j*.007,y-.05],[.22,y-.128]);
  }
  half.push([.36,-.211],[.265,-.23],[.11,-.15],[.16,-.31],[.308,-.282],[.333,-.335],[.148,-.358],[.07,-.276],[.139,-.467],[.059,-.408],[0,-.52]);
  const outline=[...half,...half.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  return new T.ExtrudeGeometry(new T.Shape(outline.map(([x,y])=>new T.Vector2(width*x,height*y))),
    {depth,steps:1,bevelEnabled:false});
}
