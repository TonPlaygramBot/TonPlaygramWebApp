import * as T from 'three';
import type {Track} from './simulation.mjs';
import {circuitSides} from './trackEdges.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {NIGHT_BOULEVARD_LIGHT as palette} from './nightBoulevard.mjs';

/** Renderer-only cues. Batched reflective edge studs and small warm pools,
 * attached to the same authored lane. No shadow lights, physics or downloads. */
export function createNightBoulevardLayer(track:Track) {
  const group=new T.Group();group.name='Lana night visibility cues';
  const points=track.points,sides=circuitSides(points,track.width/2);
  const total=Math.ceil(points.length/4),m=new T.Object3D();
  const studs=new T.InstancedMesh(new T.BoxGeometry(.13,.026,.26),
    new T.MeshBasicMaterial({color:palette.edge}),total*2);
  for(let j=0;j<total;j++){
    const i=j*4,p=points[i];
    for(const [slot,side] of (['left','right'] as const).entries()){
      const edge=sides[side][i],x=edge.x+(p.x-edge.x)*.12,z=edge.z+(p.z-edge.z)*.12;
      m.position.set(x,ROAD_SURFACE_Y+surfaceHeight(track,x,z)+.026,z);
      m.rotation.set(0,p.yaw,0);m.updateMatrix();studs.setMatrixAt(j*2+slot,m.matrix);
    }
  }
  group.add(studs);
  // Localized lamps are projected halos on the roadway, not real point lights.
  // A soft edge avoids flat discs and a depth test avoids illuminating barriers.
  const geometry=new T.PlaneGeometry(7.4,8.4).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    uniforms:{glow:{value:new T.Color(palette.fixture)}},
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform vec3 glow;varying vec2 vUv;
      void main(){float r=length(vUv*2.0-1.0);gl_FragColor=vec4(glow,.19*pow(1.0-smoothstep(.05,1.0,r),2.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    blending:T.AdditiveBlending
  });
  const pools=new T.InstancedMesh(geometry,material,24);
  for(let i=0;i<24;i++){
    const at=Math.floor(i*points.length/24),p=points[at],side=sides.left[at];
    const x=p.x+(side.x-p.x)*.28,z=p.z+(side.z-p.z)*.28;
    const width=p.width??track.width;
    m.scale.set(Math.max(.10,Math.min(1,width*.60/7.4)),1,1);
    m.position.set(x,ROAD_SURFACE_Y+surfaceHeight(track,x,z)+.015,z);
    m.rotation.set(0,p.yaw,0);m.updateMatrix();pools.setMatrixAt(i,m.matrix);
  }
  group.add(pools);
  return group;
}

/** Ground-level cues only: taper toward the boost gate on the final lap. */
export function createNightShowdownCues(track:Track,p:import('./nightShowdown.mjs').NightShowdownPlan) {
  const lane=new T.InstancedMesh(new T.BoxGeometry(1.7,.016,.25),
    new T.MeshBasicMaterial({color:'#fdc667',toneMapped:false}),5);
  lane.name='Night Showdown boost lane';lane.visible=false;
  const marker=new T.Object3D();
  for(let i=0;i<5;i++){
    const along=i-4,x=p.x+p.fx*along,z=p.z+p.fz*along;
    marker.position.set(x,ROAD_SURFACE_Y+surfaceHeight(track,x,z)+.026,z);
    marker.rotation.y=p.yaw;marker.scale.x=.45+i*.1375;marker.updateMatrix();lane.setMatrixAt(i,marker.matrix);
  }
  return lane;
}
