import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Charm = 'Violet comet'|'Ruby lantern'|'Flip lighter'|'Lighter lid';

// Fictional enamel festival souvenirs. All colours are packed by the
// existing ornament builder and all variants share one collision shape.
export function festivalCharm(kind:Charm,add:(g:T.BufferGeometry,hue:number,x:number,y:number,z:number)=>void) {
  const gold=0xffc45d,ink=0x182138,cream=0xffe4a2;
  if (kind==='Flip lighter') {
    add(new RoundedBoxGeometry(.054,.066,.027,2,.006),gold,0,.018,0);
    add(new RoundedBoxGeometry(.046,.056,.029,2,.004),ink,0,.018,0);
    add(new T.OctahedronGeometry(.011),gold,0,.019,.014);
    add(new T.CylinderGeometry(.008,.008,.027,10).rotateX(Math.PI/2),gold,-.025,.051,0);
  } else if (kind==='Lighter lid') {
    // Pivot is the hinge. Rotating this mesh leaves the palm fixed.
    add(new RoundedBoxGeometry(.054,.026,.027,2,.006),gold,.025,.013,0);
    add(new RoundedBoxGeometry(.046,.018,.029,1,.004),ink,.025,.013,0);
  } else if (kind==='Violet comet') {
    const profile=[[0,-.122],[.05,-.122],[.07,-.08],[.057,.045],[.035,.082],[.025,.16],[.031,.185],[0,.185]];
    add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),16),0x5336a8,0,0,0);
    for (const [y,r] of [[-.12,.051],[-.08,.07],[.045,.058],[.17,.032]]) {
      add(new T.TorusGeometry(r,.004,5,16).rotateX(Math.PI/2),gold,0,y,0);
    }
    for (let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      add(new T.OctahedronGeometry(.018).scale(.7,1.8,.7),i%2?cream:0x57dfef,.064*Math.cos(angle),-.012,.064*Math.sin(angle));
    }
    add(new T.OctahedronGeometry(.029),cream,0,.192,0);
  } else {
    add(new T.CylinderGeometry(.061,.061,.21,18),0xb72442,0,.002,0);
    for (const y of [-.1,-.082,.086,.104]) {
      add(new T.CylinderGeometry(.065,.065,.011,18),gold,0,y,0);
    }
    // A luminous star on both sides is part of the cosmetic silhouette.
    for (const side of [-1,1]) {
      add(new T.OctahedronGeometry(.036).scale(.57,1.5,.85),cream,.062*side,.025,0);
      add(new T.OctahedronGeometry(.032).scale(.8,.8,1.5),0xff983b,.063*side,.025,0);
    }
    add(new T.OctahedronGeometry(.035),gold,0,.114,0);
  }
  if (kind==='Violet comet' || kind==='Ruby lantern') {
    // A raised firework pictogram, baked into the enamel draw. It travels
    // with the skin, never as an extra simulation or projectile.
    const outline=new T.Shape();
    outline.moveTo(0,.083);
    for(const [x,y] of [[.027,.045],[.015,.045],[.015,-.025],[.027,-.052],
      [0,-.04],[-.027,-.052],[-.015,-.025],[-.015,.045],[-.027,.045]]) outline.lineTo(x,y);
    outline.closePath();
    const badge=new T.ExtrudeGeometry(outline,{depth:.012,bevelSize:.002,bevelThickness:.002,bevelSegments:1});
    add(badge.rotateY(Math.PI*.32),gold,.056,.007,.031);
    add(new T.OctahedronGeometry(.014).scale(1,2,1),kind==='Violet comet'?0x39e6ff:cream,.071,.019,.04);
  }
}
