// Presentation-only trail. These are distance-spaced estimates of shoe
// contacts from the resolved player centre, not skeletal foot IK or physics.
export const GRASS_CONTACTS=4;
export const GRASS_STRIDE=.52;
export const GRASS_TRACK_HALF_WIDTH=.095;
export const GRASS_RECOVERY=1.8;
const unit=t=>Math.max(0,Math.min(1,t));
const recover=t=>{const n=unit(t/GRASS_RECOVERY);return 1-n*n*(3-2*n);};
const contact=()=>({x:0,z:0,y:0,dx:0,dz:-1,at:-Infinity,lastSupport:-Infinity,weight:0});

export class GrassFootprints {
  constructor(){
    this.contacts=Array.from({length:GRASS_CONTACTS},contact);
    this.reset();
  }
  reset(){
    for(const c of this.contacts){c.at=-Infinity;c.lastSupport=-Infinity;c.weight=0;}
    this.lastX=NaN;
    this.lastZ=NaN;
    this.lastY=NaN;
    this.lastTime=-Infinity;
    this.tracking=false;
    this.carry=0;
    this.nextSide=-1;
  }
  plant(x,z,y,dx,dz,side,seconds){
    for(let i=GRASS_CONTACTS-1;i>0;i--)Object.assign(this.contacts[i],this.contacts[i-1]);
    const c=this.contacts[0];
    c.x=x+side*GRASS_TRACK_HALF_WIDTH*(-dz);
    c.z=z+side*GRASS_TRACK_HALF_WIDTH*dx;
    c.y=y;
    c.dx=dx;
    c.dz=dz;
    c.at=c.lastSupport=seconds;
    c.weight=1;
  }
  /** A finite, grounded center and its support height. No movement is
   * extrapolated beyond the last resolved position; gaps/warps never stamp. */
  update(seconds,feet,y){
    if(!Number.isFinite(seconds)){this.reset();return this.contacts;}
    if(seconds<this.lastTime)this.reset();
    const grounded=!!feet&&Number.isFinite(feet.x)&&Number.isFinite(feet.z)&&Number.isFinite(y);
    if(grounded){
      let dx=feet.x-this.lastX,dz=feet.z-this.lastZ;
      let distance=Math.hypot(dx,dz);
      // A frame can span several true steps, but never bridge a reset,
      // change of support level or a long gap in presentation.
      if(Number.isFinite(distance)&&(distance>3||Math.abs(y-this.lastY)>.35||
          seconds-this.lastTime>.45&&distance>.35)){
        this.reset();distance=NaN;
      }
      if(!this.tracking||!Number.isFinite(distance)){
        const heading=Number.isFinite(feet.heading)?feet.heading:0;
        dx=-Math.sin(heading);dz=-Math.cos(heading);
        this.plant(feet.x,feet.z,y,dx,dz,-1,seconds);
        this.plant(feet.x,feet.z,y,dx,dz,1,seconds);
        this.nextSide=-1;
        this.carry=0;
      }else if(distance>1e-6){
        const ux=dx/distance,uz=dz/distance;
        let along=GRASS_STRIDE-this.carry;
        // A short final epsilon avoids lost steps on exact stride boundaries.
        while(along<=distance+1e-7){
          const t=unit(along/distance);
          this.plant(this.lastX+dx*t,this.lastZ+dz*t,this.lastY+(y-this.lastY)*t,
            ux,uz,this.nextSide,this.lastTime+(seconds-this.lastTime)*t);
          this.nextSide=-this.nextSide;
          along+=GRASS_STRIDE;
        }
        this.carry=Math.max(0,distance+GRASS_STRIDE-along);
      }
      this.lastX=feet.x;this.lastZ=feet.z;this.lastY=y;
      this.tracking=true;
    }else{
      // Airborne/vehicle intervals release the current impression; a later
      // landing establishes a new support pair, never a line through the air.
      this.tracking=false;
      this.carry=0;
    }
    this.lastTime=seconds;
    for(let i=0;i<GRASS_CONTACTS;i++){
      const c=this.contacts[i];
      if(!Number.isFinite(c.at)){c.weight=0;continue;}
      const supported=grounded&&i<2&&Math.abs(c.y-y)<.13&&
        (c.x-feet.x)**2+(c.z-feet.z)**2<.36**2;
      if(supported)c.lastSupport=seconds;
      c.weight=supported?1:recover(seconds-c.lastSupport);
    }
    return this.contacts;
  }
}
