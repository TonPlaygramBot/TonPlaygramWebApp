import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

// Exact legacy source shims used by the frozen lock. The upstream generated
// greeting changed; the reviewed module graph has not been upgraded.
const files=new Map([
 ['https://esm.sh/three@0.159.0/examples/jsm/loaders/GLTFLoader.js','three-0159-gltf-loader.js'],
 ['https://esm.sh/three@0.159.0/examples/jsm/controls/OrbitControls.js','three-0159-orbit-controls.js']
]);

export async function readPinnedModule(sourceUrl,expectedSha256,read=readFile) {
 const filename=files.get(sourceUrl);
 if(!filename||!expectedSha256)return undefined;
 const bytes=await read(new URL('./pinned-modules/'+filename,import.meta.url));
 if(createHash('sha256').update(bytes).digest('hex')!==expectedSha256) {
  throw new Error('Bundled module differs from frozen source pin: '+sourceUrl);
 }
 return {bytes,contentType:'application/javascript; charset=utf-8',resolvedUrl:sourceUrl,sourceSha256:expectedSha256};
}
