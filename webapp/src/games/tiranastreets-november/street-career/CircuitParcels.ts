import * as T from 'three';
import type { StreetSimulation } from './StreetSimulation.mjs';

type Arrival = NonNullable<StreetSimulation['dispatchArrival']>;

// One lazily allocated batch for every piece of the courier display. Draw
// only the remaining orders. Empty the bag at the depot and show the receipts.
export class CircuitParcels {
  readonly mesh = new T.InstancedMesh(
    new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: .82 }), 68
  );
  private arrangement = '';
  private readonly transform = new T.Object3D();
  private readonly tint = new T.Color();

  constructor() {
    this.mesh.name = 'Courier · sealed orders and receipts';
    this.mesh.raycast = () => {};
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.mesh.position.y = -1.16;
  }

  private part(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,yaw=0) {
    const t = this.transform;
    t.position.set(x,y,z);
    t.scale.set(w,h,d);
    t.rotation.y = yaw;
    t.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count,t.matrix);
    this.mesh.setColorAt(this.mesh.count++,this.tint.setHex(colour));
  }

  update(view:Arrival) {
    this.mesh.visible = !!view.desk && !view.blocked;
    if (!this.mesh.visible) return;
    const count = Math.max(0,Math.min(5,view.packages ?? 0));
    const key = view.desk + '/' + count;
    if (key === this.arrangement) return;
    this.arrangement = key;
    this.mesh.count = 0;
    // Low slatted base and two metal runners.
    for (const x of [-.235,.235]) this.part(x,.033,0,.085,.066,.49,0x29444b);
    for (let i=-2;i<=2;i++) this.part(0,.084,i*.104,.68,.036,.098,0x927157);
    if (view.desk === 'return') {
      this.part(0,.315,0,.245,.421,.245,0x183c43);
      this.part(0,.55,0,.46,.05,.35,0x38757a);
      for (let i=0;i<4;i++) this.part(0,.58+i*.009,0,.19,.009,.255,0xe6e5ce,i*.045);
      this.part(0,.618,-.078,.126,.005,.026,0x20766d,.135);
      for (let i=0;i<4;i++) this.part(0,.618,-.023+i*.027,.119,.005,.007,0x758581,.135);
      for (const side of [-1,1]) {
        this.part(0,.35,side*.124,.162,.104,.006,0xc9ead9);
        this.part(0,.35,side*.13,.11,.016,.01,0x184441);
      }
    } else {
      for (let i=0;i<count;i++) {
        const x = i===count-1 && count%2 ? 0 : (i%2 ? .159 : -.159);
        const y = .211 + Math.floor(i/2)*.219;
        const box = [0xc6915f,0xdca978,0xba8356][i%3];
        const tape = i%2 ? 0xe7ce85 : 0x419a8b;
        this.part(x,y,0,.305,.215,.388,box);
        this.part(x,y,0,.043,.218,.391,tape);
        this.part(x,y+.108,0,.303,.003,.044,tape);
        for (const side of [-1,1]) {
          this.part(x-.082,y+.027,.195*side,.092,.063,.004,0xf7efd7);
          for (let k=0;k<2;k++) this.part(x-.082,y+.015+k*.019,.198*side,.064-k*.01,.006,.003,0x354651);
        }
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
