import * as T from 'three';
import {CircuitParcels} from './CircuitParcels';
import type {StreetSimulation} from './StreetSimulation.mjs';

function polygon(points:[number,number][]) {
  const path=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
  path.closePath();
  return path;
}

// A small package, tick or warning badge anchored to the actual handoff.
// No image request, canvas, timer or depth override is needed.
export class DispatchMarker {
  readonly group=new T.Group();
  private readonly badge=new T.Group();
  private parcels?:CircuitParcels;
  private readonly parcel=new T.ShapeGeometry([
    polygon([[-.145,.080],[-.008,.148],[.142,.077],[.008,.013]]),
    polygon([[-.151,.057],[-.012,-.008],[-.012,-.157],[-.151,-.086]]),
    polygon([[.012,-.008],[.151,.057],[.151,-.086],[.012,-.157]])
  ]);
  private readonly tick=new T.ShapeGeometry(polygon([
    [-.17,.002],[-.114,.055],[-.047,-.013],[.116,.145],[.17,.092],[-.047,-.123]
  ]));
  private readonly warning=new T.ShapeGeometry([
    polygon([[-.04,.15],[.04,.15],[.029,-.04],[-.029,-.04]]),
    polygon([[-.035,-.082],[.035,-.082],[.035,-.15],[-.035,-.15]])
  ]);
  private readonly accent=new T.MeshBasicMaterial({toneMapped:false});
  private readonly icon=new T.Mesh(this.parcel,this.accent);
  private readonly rim=new T.Mesh(new T.RingGeometry(.44,.5,32),this.accent);
  private readonly backing:T.Mesh<T.ShapeGeometry,T.MeshBasicMaterial>;

  constructor(){
    this.group.name='City courier · handoff';
    const pin=new T.Shape();
    pin.absarc(0,0,.24,-Math.PI/3,4*Math.PI/3,false);
    pin.lineTo(0,-.36);
    pin.closePath();
    this.backing=new T.Mesh(new T.ShapeGeometry(pin),new T.MeshBasicMaterial({color:0x102933,toneMapped:false}));
    this.icon.position.z=.007;
    this.rim.rotation.x=-Math.PI/2;
    this.rim.position.y=-1.16;
    this.badge.add(this.backing,this.icon);
    this.group.add(this.rim,this.badge);
    this.group.visible=false;
  }

  update(view:StreetSimulation['dispatchArrival'],camera:T.Camera){
    this.group.visible=!!view;
    if(!view)return;
    if(view.desk&&!this.parcels){
      this.parcels=new CircuitParcels();
      this.group.add(this.parcels.mesh);
    }
    this.parcels?.update(view);
    const {point,blocked,ready}=view;
    this.group.position.set(point.x,point.y,point.z);
    this.badge.quaternion.copy(camera.quaternion);
    // Keep the symbol legible down the street and small in first person.
    this.badge.scale.setScalar(T.MathUtils.clamp(this.group.position.distanceTo(camera.position)*.105,.38,2.65));
    this.icon.geometry=blocked?this.warning:ready?this.tick:this.parcel;
    this.accent.color.setHex(blocked?0xffb388:ready?0x7ff7b9:0xf6e789);
  }

  dispose(){
    this.group.removeFromParent();
    this.parcels?.dispose();
    this.parcel.dispose();
    this.tick.dispose();
    this.warning.dispose();
    this.accent.dispose();
    this.rim.geometry.dispose();
    this.backing.material.dispose();
    this.backing.geometry.dispose();
  }
}
