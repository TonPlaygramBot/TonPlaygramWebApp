import type {NeutralDetailProfile} from './neutralDetailRoster.mjs';
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
export function createNeutralPairTextureSources():{
 token(profile:NeutralDetailProfile,bytes:ArrayBuffer):Promise<object|null>;
 share(g:GLTF,token:object|null):boolean;
 clear():void;
 readonly matches:number;
 readonly count:number;
};
