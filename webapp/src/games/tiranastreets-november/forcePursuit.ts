import { MathUtils } from 'three';

// The original MakeHuman uniforms have Walk and Idle clips only. Keep their
// authored walk, blending in a running cycle from the distance actually covered.
export class PursuitStride {
  phase=0;
  amount=0;
  bank=0;
  drop=0;
  contact=0;
  range=0;

  update(speed:number,dt:number,yawRate:number) {
    if (!(dt>0)) return;
    const v=MathUtils.clamp(speed,0,7);
    const blend=1-Math.exp(-dt*12);
    this.amount+=(MathUtils.smoothstep(v,1.9,3.55)-this.amount)*blend;
    if (this.amount<.001) {
      this.amount=this.bank=this.drop=0;
      return;
    }
    this.bank+=(MathUtils.clamp(-yawRate*.052,-.18,.18)-this.bank)*blend;
    const cadence=1.16+v*.13; // full strides per second
    this.phase=(this.phase+dt*cadence)%1;
    // During support the ankle moves backwards as fast as the mesh advances.
    // Faster travel shortens support time instead of stretching the shin.
    this.contact=Math.min(.41,.64*cadence/Math.max(.1,v));
    this.range=v*this.contact/cadence;
    this.drop=this.amount*(.126+.042*Math.cos(4*Math.PI*this.phase));
  }
}

// Scratch objects are owned by each rig. Phase zero is the middle of support.
export class BootStep {
  lift=0;
  forward=0;
  pitch=0;

  sample(stride:PursuitStride,offset:number) {
    const t=(stride.phase+offset+stride.contact*.5)%1;
    if (t<=stride.contact) {
      this.forward=stride.range*(.5-t/stride.contact);
      this.lift=this.pitch=0;
      return;
    }
    const u=(t-stride.contact)/(1-stride.contact);
    // Ease out of toe-off, fold the leg behind the hip, then extend it for
    // the next landing. An early heel rise leaves room for knee flexion.
    const arc=Math.sin(Math.PI*u);
    this.lift=.405*arc*arc*(1.32-.83*u);
    this.forward=stride.range*(MathUtils.smootherstep(u,.20,.90)-.5)-.18*Math.sin(Math.PI*2*u);
    this.pitch=arc*arc*(1.72-2.04*u);
  }
}
