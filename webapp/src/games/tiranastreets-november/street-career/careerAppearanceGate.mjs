import { CAREER_TURI } from '../../../config/playerCharacter.js';
export { CAREER_TURI };

export function isStrictCareerEntry(search, storyPreview = false) {
  const q = new URLSearchParams(search);
  return !storyPreview && q.get('mode') === 'ai' && q.get('activity') === 'street-career';
}

export class CareerAppearanceError extends Error {
  constructor(code, cause) {
    super(code === 'cancelled' ? 'Career character loading was cancelled.' : 'Pamja e zgjedhur e Turit nuk u ngarkua. Provoje përsëri ose kthehu te lojërat.', {cause});
    this.name = 'CareerAppearanceError';
    this.code = code;
  }
}

/** Existing byte cache enforces size cap and GLB header. This wrapper never
 * accesses the legacy alias, and checks the selected expected bytes before parse. */
export async function loadExactCareerAppearance(asset, {read, parse, digest, signal}) {
  const check = () => { if (signal?.aborted) throw new CareerAppearanceError('cancelled'); };
  let bytes;
  check();
  try { bytes = await read(asset.url, signal); } catch (e) {
    check();
    throw new CareerAppearanceError('download-failed', e);
  }
  check();
  if (bytes.byteLength !== asset.size) throw new CareerAppearanceError('wrong-size');
  let sha256;
  try { sha256 = await digest(bytes); } catch (e) {
    check();
    throw new CareerAppearanceError('verification-unavailable', e);
  }
  check();
  if (sha256 !== asset.sha256) throw new CareerAppearanceError('wrong-identity');
  let model;
  try { model = await parse(bytes, asset.url); } catch (e) {
    check();
    throw new CareerAppearanceError('parse-failed', e);
  }
  // The owner of the parsed scene is responsible for promptly disposing it if
  // this result is stale. Do not mark the controller active before attachment.
  return {model, receipt:{id:asset.id, url:asset.url, size:bytes.byteLength, sha256}, cancelled:!!signal?.aborted};
}

export async function browserSha256(bytes) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle?.digest) throw Error('SHA-256 unavailable');
  const hash = new Uint8Array(await subtle.digest('SHA-256', bytes));
  return Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
}

/** A late parser can outlive AbortSignal; its attached scene belongs to this
 * wrapper until success, and is released here if no caller can receive it. */
export async function withinCareerAppearance(load, {disposeLate, signal, timeoutMs=45000}) {
  const controller = new AbortController();
  let stopped = null;
  let rejectStop;
  const stop = code => {
    if (stopped) return;
    stopped = new CareerAppearanceError(code);
    controller.abort();
    rejectStop(stopped);
  };
  const abort = () => stop('cancelled');
  if (signal?.aborted) throw new CareerAppearanceError('cancelled');
  const stopResult = new Promise((_,reject) => { rejectStop=reject; });
  const timer = setTimeout(()=>stop('appearance-timeout'), timeoutMs);
  signal?.addEventListener('abort', abort, {once:true});
  const work = Promise.resolve().then(()=>load(controller.signal)).then(result=>{
    if (stopped || result.cancelled) {
      disposeLate(result.model);
      throw stopped ?? new CareerAppearanceError('cancelled');
    }
    return result.model;
  });
  try {
    return await Promise.race([work,stopResult]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
  }
}

/**
 * @template T
 * @param {{read:(url:string, signal:AbortSignal)=>Promise<ArrayBuffer>, parse:(bytes:ArrayBuffer, url:string)=>Promise<T>, signal?:AbortSignal, disposeLate:(model:T)=>void, timeoutMs?:number}} options
 * @param {Readonly<{id:string,url:string,size:number,sha256:string}>} [asset]
 */
export function loadCareerAppearanceWithin(options, asset = CAREER_TURI) {
  const {read, parse, ...scope}=options;
  return withinCareerAppearance(signal=>loadExactCareerAppearance(asset,{read,parse,digest:browserSha256,signal}),scope);
}
