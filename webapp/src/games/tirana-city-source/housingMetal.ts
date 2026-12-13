import * as T from 'three';
import type {FacadeEdge} from './sourceCore.mjs';
import {drawTextile,textilePlan} from './housingTextiles';
import {dressWestWindow,dressPlanter,westBayPlan,type BayPanels} from './housingWestBays';
import type {WestStyle} from './housingWestSites';

// Paint, frame and porcelain trim. Vary the finish by stack, then let flats
// differ in how much of the opening has been glazed or screened.
const enamel=[0x43857e,0xb96c52,0x7691a3,0xceae6d,0x598880,0xc1b09f];
const frame=0x364348, trim=0xe6ded0;
type Point=[number,number,number];

/** One stream per building. Each railing replaces six old boxes and shares
 * the steel batch, including the short returns beside the existing AC. */
export class HousingMetal {
  private positions:number[]=[];
  private colours:number[]=[];
  private colour=new T.Color();
  private clothFaces:number[]=[];
  private shutterFaces:number[]=[];
  readonly west={open:0,half:0,closed:0,roller:0,shade:0,bare:0,planters:0,triangles:0};
  readonly textiles={line:0,rug:0,awning:0};
  balconies=0;
  private panels(e:FacadeEdge,u:number,floor:number){
    const x=e.a[0]+e.ux*u,z=e.a[1]+e.uz*u;
    // Use the outward normal to construct a right-handed frame regardless
    // of source ring winding. Positive depth points towards the street.
    const vertex=([a,b,c]:Point)=>{
      this.positions.push(x+a*e.nz+c*e.nx,floor+b,z-a*e.nx+c*e.nz);
    };
    const quad=(a:Point,b:Point,c:Point,d:Point,tint:number)=>{
      vertex(a);vertex(b);vertex(c);vertex(a);vertex(c);vertex(d);
      const rgb=this.colour.setHex(tint);
      const r=Math.round(rgb.r*255),g=Math.round(rgb.g*255),blue=Math.round(rgb.b*255);
      for(let i=0;i<6;i++)this.colours.push(r,g,blue);
    };
    const face=(left:number,right:number,bottom:number,top:number,depth:number,tint:number)=>
      quad([left,bottom,depth],[right,bottom,depth],[right,top,depth],[left,top,depth],tint);
    return {quad,face};
  }

  // A stamped grille follows the existing fan disc. Its seam and vents sit
  // on the service panel to the right, inside the original .72 m casing.
  grille(e:FacadeEdge,u:number,y:number,seed:number){
    const {face}=this.panels(e,u,y);
    const steel=seed%2 ? 0xc9c6bb : 0x9fa8a4;
    for(let i=-4;i<=4;i++){
      const v=i*.038,half=Math.sqrt(.178**2-v*v);
      face(-.094-half,-.094+half,v-.006,v+.006,.5,steel);
    }
    for(const v of [-.19,-.094,.002])face(v-.005,v+.005,-.154,.154,.504,steel);
    face(-.12,-.068,-.026,.026,.509,steel);
    face(.136,.146,-.23,.23,.487,0x807e74);
    face(.18,.317,.113,.161,.489,seed%3 ? 0x38698b : 0xa45438);
    for(const v of [-.164,-.13])face(.185,.31,v,v+.018,.489,0x616765);
  }

  balcony(e:FacadeEdge,u:number,floor:number,width:number,stack:number,enclosed:boolean){
    this.balconies++;
    const {face,quad}=this.panels(e,u,floor);
    const edge=width*.5-.025, front=1.04;
    const paint=enamel[stack%enamel.length];
    // A folded upper rail catches the sky and shades the panel below.
    face(-edge,edge,.85,.91,front+.022,frame);
    face(-edge,edge,.875,.9,front+.026,trim);
    face(-edge,edge,.025,.083,front+.018,frame);
    for(const h of [.85,.91]){
      const a=h===.85?edge:-edge;
      quad([a,h,front+.022],[-a,h,front+.022],[-a,h,.976],[a,h,.976],frame);
    }
    for(const sign of [-1,1]){
      const side=sign*edge;
      // Outside and inside of the panel are visible when passing a corner.
      const returnSheet=(at:number,from:number,to:number,height:number,tint:number)=>
        quad([at,0,from],[at,0,to],[at,height,to],[at,height,from],tint);
      const near=sign===1 ? front : .53,far=sign===1 ? .53 : front;
      returnSheet(side,near,far,enclosed?1.73:.91,paint);
      returnSheet(side-sign*.018,far,near,enclosed?1.73:.91,frame);
      face(side-.025,side+.025,0,enclosed?1.73:.92,front+.02,frame);
      quad([side,.91,near],[side,.91,far],[side-sign*.018,.91,far],[side-sign*.018,.91,near],trim);
    }
    if(!enclosed&&stack%3===0){
      for(let j=-5;j<=5;j++){
        const a=edge*j/6;
        face(a-.017,a+.017,.08,.86,front,frame);
      }
      face(-edge,edge,.61,.67,front+.01,paint);
      return;
    }
    // Two recessed leaves with a chamfered lozenge or fluted enamel. On
    // enclosed bays the mullions continue uninterrupted above the handrail.
    const top=enclosed ? .85 : .716;
    face(-.027,.027,.055,.86,front+.02,frame);
    for(const sign of [-1,1]){
      const mid=edge*sign/2,w=edge/2-.027;
      face(mid-w,mid+w,.078,top,front,paint);
      face(mid-w,mid+w,top-.039,top,front+.006,trim);
      if(stack%3===1){
        const d=top*.42,h=top*.5;
        quad([mid-w*.89,h,front+.009],[mid,h-d,front+.009],
          [mid+w*.89,h,front+.009],[mid,h+d,front+.009],trim);
        quad([mid-w*.70,h,front+.016],[mid,h-d*.77,front+.016],
          [mid+w*.70,h,front+.016],[mid,h+d*.77,front+.016],paint);
      }else{
        for(const i of [-2,-1,0,1,2]){
          const at=mid+w*i/3;
          face(at-.012,at+.012,.086,top-.049,front+.009,trim);
        }
      }
    }
  }

  westBay(e:FacadeEdge,u:number,y:number,style:WestStyle,seed:number,edge:number,bay:number,row:number,balcony:boolean){
    // Reserve the largest possible window (58 blind and 42 planter
    // triangles) before emitting anything. No half cases on long walls.
    if(this.west.triangles+100>2304)return;
    const plan=westBayPlan(seed,edge,bay,row);
    if(balcony&&!plan.flowers)return;
    const start=this.positions.length;
    const {face,quad}=this.panels(e,u,y);
    const slats:BayPanels['slats']=(l,r,b,t,d,colour,pitch)=>{
      this.shutterFaces.push(this.positions.length/3,Math.round((t-b)/pitch));
      face(l,r,b,t,d,colour);
    };
    const panels={face,quad,slats};
    if(!balcony){
      this.west[plan.kind]++;
      const side=e.ux*e.nz-e.uz*e.nx>0?-1:1;
      dressWestWindow(panels,style,plan,side);
    }
    if(plan.flowers){
      this.west.planters++;
      dressPlanter(panels,plan.variant,balcony);
    }
    this.west.triangles+=(this.positions.length-start)/9;
  }

  openBalcony(e:FacadeEdge,u:number,floor:number,seed:number,edge:number,bay:number,row:number){
    const plan=textilePlan(seed,edge,bay,row,e.nz);
    if(!plan)return false;
    this.textiles[plan.kind]++;
    const {quad}=this.panels(e,u,floor);
    drawTextile(plan,(a,b,c,d,tint,hem=0,top=0)=>{
      this.clothFaces.push(this.positions.length/3,hem,top);
      quad(a,b,c,d,tint);
    },quad);
    return true;
  }

  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    const uv=new T.BufferAttribute(new Float32Array(this.positions.length/3*2),2);
    for(let i=0;i<this.clothFaces.length;i+=3){
      const start=this.clothFaces[i],hem=this.clothFaces[i+1],top=this.clothFaces[i+2];
      // Each panel writes two triangles in the order ABC, ACD.
      for(let j=0;j<6;j++)uv.setXY(start+j,-1,j<2||j===3?hem:top);
    }
    for(let i=0;i<this.shutterFaces.length;i+=2){
      const start=this.shutterFaces[i],rows=this.shutterFaces[i+1];
      // U > 1 is reserved for slatted enamel. Ordinary box UVs and
      // animated textiles (U = -1) keep their existing interpretation.
      for(let j=0;j<6;j++)uv.setXY(start+j,2,j<2||j===3?0:rows);
    }
    g.setAttribute('uv',uv);
    g.setAttribute('color',new T.Uint8BufferAttribute(this.colours,3,true));
    g.computeVertexNormals();
    return g;
  }
}
