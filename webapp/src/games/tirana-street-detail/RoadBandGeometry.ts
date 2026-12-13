import * as T from 'three';

type Point=[number,number,number];
type Section=[number,number];

// One repeated mesh per style. The instance supplies road width and depth
// while the vertical profile stays in metres. Black end faces go below the
// surface so the short shoulders sit flush even on a draped street.
export function roadBandGeometry(bump:boolean){
  const position:number[]=[],tint:number[]=[];
  const color=new T.Color();
  function face(a:Point,b:Point,c:Point,d:Point,hex:number){
    color.setHex(hex);
    for(const p of [a,b,c,a,c,d]){
      position.push(...p);tint.push(color.r,color.g,color.b);
    }
  }
  function profile(left:number,right:number,sections:Section[],hex:number){
    const [a,h]=sections[0],[b,k]=sections[sections.length-1];
    face([left,-.035,a],[left,h,a],[right,h,a],[right,-.035,a],0x292a2c);
    face([right,-.035,b],[right,k,b],[left,k,b],[left,-.035,b],0x292a2c);
    for(let j=1;j<sections.length;j++){
      const [z0,y0]=sections[j-1],[z1,y1]=sections[j];
      face([left,y0,z0],[left,y1,z1],[right,y1,z1],[right,y0,z0],hex);
      for(const x of [left,right]){
        const a=x===left?z1:z0,b=x===left?z0:z1;
        face([x,-.035,a],[x,x===left?y1:y0,a],[x,x===left?y0:y1,b],[x,-.035,b],0x353536);
      }
    }
  }
  if(bump){
    const arc:Section[]=[[-.5,-.006],[-.43,.009],[-.2,.043],[-.08,.052],
      [.08,.052],[.2,.043],[.43,.009],[.5,-.006]];
    for(let i=0;i<12;i++){
      const left=i/12-.4995,right=(i+1)/12-.5005,mid=(left+right)/2;
      // Alternating rubber segments with a pair of reflective insets and
      // two recessed fastening heads. The insets follow the outer facets.
      profile(left,right,arc,i%2?0xdca626:0x36383b);
      for(const side of [-1,1]){
        const a=side>0?.27:-.38,b=side>0?.38:-.27;
        const y=(z:number)=>.044-(Math.abs(z)-.2)*.034/.23;
        face([mid-.017,y(a),a],[mid-.017,y(b),b],[mid+.017,y(b),b],[mid+.017,y(a),a],i%2?0xffdc68:0xe8e4c6);
        const x=mid+.022*side;
        face([x-.0027,.0528,-.028],[x-.0027,.0528,.028],[x+.0027,.0528,.028],[x+.0027,.0528,-.028],0x181b1f);
      }
    }
  }else{
    for(let i=-2;i<=2;i++){
      const z=i*.22;
      profile(-.5,.5,[[z-.06,-.006],[z-.041,.009],[z+.041,.009],[z+.06,-.006]],0xe7e3cd);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geometry.computeVertexNormals();
  return geometry;
}
