import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
export function createOrdinaryCitizenTextureSources(): {
 verify(id:string,url:string,bytes:ArrayBuffer):Promise<object|null>;
 share(g:GLTF,token:object|null):boolean;
 clear():void;
 readonly count:number;
};
