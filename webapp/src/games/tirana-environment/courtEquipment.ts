import {Parts} from './parkEquipment';

export type Fitting='goal'|'basket'|'tennis'|'volley';
const white=0xeae9df,steel=0x3d515c, pad=0x1a697e,red=0xe25026;

// One fitting at the local origin. The long axis of the court is Z.
// Both end kits face the centre. Their dimensions stay independent of
// the length of a school yard or a full-size sports ground.
export function courtKit(kind:Fitting){
  const p=new Parts();
  if(kind==='basket'){
    p.box([0,.09,.85],[.86,.17,.56],steel);
    p.rod([0,.14,.85],[0,3.21,.85],.083,steel);
    p.box([0,1.05,.85],[.3,1.88,.32],pad);
    p.rod([0,2.45,.85],[0,3.29,0],.055,steel);
    p.rod([0,3.2,.85],[0,3.2,0],.065,steel);
    p.box([0,3.47,0],[1.81,1.06,.084],white);
    for(const x of [-.3,.3])p.box([x,3.28,-.05],[.045,.45,.014],steel);
    for(const h of [3.06,3.5])p.box([0,h,-.05],[.63,.045,.014],steel);
    p.box([0,3.04,-.14],[.18,.07,.21],red);
    const ring=(a:number,r:number,h:number):[number,number,number]=>[Math.cos(a)*r,h,Math.sin(a)*r-.43];
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      p.rod(ring(a,.234,3.05),ring(b,.234,3.05),.021,red,5);
      if(i%2===0){
        p.rod(ring(a,.234,3.05),ring(b,.135,2.68),.01,white,3);
        p.rod(ring(a,.234,3.05),ring(b-Math.PI/4,.135,2.68),.01,white,3);
      }
    }
  }else if(kind==='goal'){
    for(const x of [-1.62,1.62]){
      p.rod([x,0,0],[x,2.04,0],.052,white);
      p.rod([x,.04,0],[x,.04,.65],.032,steel);
      p.rod([x,2,0],[x,1.98,.33],.035,steel);
      p.rod([x,.04,.65],[x,1.98,.33],.032,steel);
    }
    p.rod([-1.65,2.02,0],[1.65,2.02,0],.053,white);
    p.rod([-1.62,.05,.65],[1.62,.05,.65],.035,steel);
    for(let i=-8;i<=8;i++){
      const x=i*.18;
      p.rod([x,.07,.65],[x,2,.33],.01,white,3);
      p.rod([x,2,.33],[x,2,0],.01,white,3);
    }
    for(let i=1;i<=11;i++){
      const h=i*.18,z=.66-h*.165;
      p.rod([-1.62,h,z],[1.62,h,z],.01,white,3);
      for(const x of [-1.62,1.62])p.rod([x,h,z],[x,h,0],.01,white,3);
    }
  }else{
    const tennis=kind==='tennis',top=tennis?1.07:2.43,drop=tennis?.16:.045;
    const net=0x2a3636;
    for(const x of [-5,5]){
      p.rod([x,0,0],[x,top+.08,0],.055,steel);
      p.rod([x,top,0],[x,top+.1,0],.062,white);
      if(!tennis)p.rod([x,0,0],[x,1.75,0],.105,pad);
    }
    const height=(x:number)=>top-drop*(1-x*x/25);
    const foot=(x:number)=>tennis?.06:height(x)-1;
    for(let i=-36;i<=36;i++){
      const x=i*5/36;
      p.rod([x,foot(x),0],[x,height(x),0],.011,net,3);
    }
    for(let i=-3;i<3;i++){
      const x=i*5/3,b=(i+1)*5/3;
      for(let row=0;row<=8;row++){
        const h=(t:number)=>foot(t)+(height(t)-foot(t))*row/8;
        p.rod([x,h(x),0],[b,h(b),0],row===8?.033:.011,row===8?white:net,4);
      }
    }
  }
  const kit=p.finish();
  kit.computeBoundingBox();
  return kit;
}
