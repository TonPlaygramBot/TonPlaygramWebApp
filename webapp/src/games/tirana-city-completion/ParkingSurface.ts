import * as T from 'three';
import {URBAN_ASPHALT} from '../tirana-environment/urbanDaylight.mjs';
import {parkingCuts} from './parkingCuts.mjs';
import {parkingRow, insetBay, type Bay} from './parkingRows.mjs';

export type ParkingOptions = {
  parkingAsphalt?: () => T.MeshStandardMaterial;
};

export function parkingSurfaces(lots: {id:string; bays:Bay[]}[], exclude:(x:number,z:number,radius:number)=>boolean) {
  const result:Bay[] = [];
  for (const lot of lots) {
    const cuts = parkingCuts[lot.id];
    parkingRow(lot.bays).forEach((source, i) => {
      const bay = insetBay(source, cuts?.[i]);
      if (bay && !exclude(bay.x, bay.z, Math.hypot(bay.w,bay.d)/2)) result.push(bay);
    });
  }
  return result;
}

// Road textures are async and owned exclusively by UrbanRoadCells. Poll on
// the existing street refresh tick, including after a late texture load.
export function syncParkingScan(material:T.MeshStandardMaterial, road?:T.MeshStandardMaterial) {
  if (!road) return;
  for (const key of ['map','roughnessMap','normalMap'] as const) {
    if (material[key] === road[key]) continue;
    material[key] = road[key];
    material.needsUpdate = true;
  }
  material.color.copy(road.color);
}

// One opaque patch per bay, including paint. Across a run, each adjoining
// stall owns half the divider. No duplicate decals or per-lot textures.
export function parkingSurface() {
  const material = new T.MeshStandardMaterial({color:0x777b78, roughness:URBAN_ASPHALT.roughness});
  material.normalScale.setScalar(URBAN_ASPHALT.normalStrength);
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec4 bayFrame;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec2 sizeMetres = vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
      bayFrame = vec4(uv*sizeMetres, (1.0-uv)*sizeMetres);
      vec2 surfaceUv = (instanceMatrix * vec4(position,1.0)).xz / ${URBAN_ASPHALT.repeatMetres.toFixed(1)};
      #ifdef USE_MAP
        vMapUv = surfaceUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = surfaceUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = surfaceUv;
      #endif
    `);
    shader.fragmentShader = 'varying vec4 bayFrame;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 bayEdge = min(bayFrame.xy,bayFrame.zw);
      vec2 widthM = vec2(0.095,0.05);
      vec2 pixelM = max(fwidth(bayEdge),vec2(0.001));
      vec2 line = clamp((widthM - bayEdge)/pixelM + 0.5,0.0,1.0) * min(vec2(1.0),widthM/pixelM);
      // Use the scan itself for fine wear. Mips naturally soften the flecks
      // at distance. The two wheel paths follow the long side of the bay.
      float aggregate = smoothstep(0.001,0.048,diffuseColor.g);
      vec2 extent = bayFrame.xy + bayFrame.zw;
      float axle = extent.x > extent.y ? bayEdge.y : bayEdge.x;
      float wear = 1.0 - smoothstep(0.02,0.23,abs(axle-0.52));
      diffuseColor.rgb *= 1.0 - wear * 0.12;
      float pigment = max(line.x,line.y) * (0.58 + 0.42 * aggregate);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.55,0.54,0.49),pigment);
    `);
  };
  material.customProgramCacheKey = () => 'tirana-parking-surface-v1';
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(1,1,2,1).rotateX(-Math.PI/2),material,240);
  mesh.name = 'Tirana:parking-bays';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}
