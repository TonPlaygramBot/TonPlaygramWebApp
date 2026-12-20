// Like the Reportazh album, these souvenirs belong to this browser. Only
// the fixed catalog supplies names and art. They are never wallet receipts.
const art='/assets/tirana-streets/revolucion/';
export const fnshGifts=Object.freeze(/** @type {const} */ ([
  Object.freeze({id:'shield', name:'FNSH shield', label:'Mburoja FNSH', thumbnail:art+'fnsh-shield.svg'}),
  Object.freeze({id:'baton', name:'FNSH baton', label:'Shkopi FNSH', thumbnail:art+'fnsh-baton.svg'}),
  Object.freeze({id:'spray', name:'FNSH pepper spray', label:'Spërkatësi me piper', thumbnail:art+'fnsh-spray.svg'})
]));

/** @typedef {typeof fnshGifts[number]['id']} FnshGiftId */
/** @typedef {{owned:FnshGiftId[], storeFailed:boolean}} FnshGiftBook */
const prefix='tirana27.revolucion.fnsh.v1.';
const changed='tirana27:fnsh-gifts';

// Independent flags prevent a stale tab from overwriting another pickup.
// An exact marker keeps corrupt records and arbitrary metadata out of the UI.
/** @param {Pick<Storage,'getItem'>} [storage] @returns {FnshGiftBook} */
export function readFnshGifts(storage) {
  /** @type {FnshGiftId[]} */
  const owned=[];
  try {
    const target=storage??globalThis.localStorage;
    for (const {id} of fnshGifts) if (target.getItem(prefix+id)==='1') owned.push(id);
    return {owned,storeFailed:false};
  } catch {
    return {owned,storeFailed:true};
  }
}

// Call only after the simulation accepts a pickup. Retrying a failed save
// does not award the item or replay the first-collection notice a second time.
/** @param {FnshGiftBook} book @param {string} id @param {Pick<Storage,'getItem'|'setItem'>} [storage] */
export function collectFnshGift(book,id,storage) {
  const gift=fnshGifts.find(g=>g.id===id);
  if (!gift) return false;
  const saved=readFnshGifts(storage);
  const known=new Set([...book.owned,...saved.owned]);
  const fresh=!known.has(gift.id);
  book.owned=fnshGifts.filter(g=>g.id===id || known.has(g.id)).map(g=>g.id);
  book.storeFailed=saved.storeFailed;
  if (saved.storeFailed) return fresh;
  let wrote=false;
  try {
    const target=storage??globalThis.localStorage;
    for (const key of book.owned) {
      if (saved.owned.includes(key)) continue;
      target.setItem(prefix+key,'1');
      if (target.getItem(prefix+key)==='1') wrote=true;
      else book.storeFailed=true;
    }
  } catch {
    book.storeFailed=true;
  }
  if (wrote && !storage && typeof window!=='undefined') window.dispatchEvent(new Event(changed));
  return fresh;
}

// Re-read on same-document pickups, other tabs and history restoration.
// Event data is never an inventory source and cannot trigger account calls.
/** @param {(book:FnshGiftBook)=>void} update */
export function watchFnshGifts(update) {
  const refresh=()=>update(readFnshGifts());
  const sync=e=>{if (e.key===null || e.key?.startsWith(prefix)) refresh();};
  window.addEventListener('storage',sync);
  window.addEventListener('pageshow',refresh);
  window.addEventListener(changed,refresh);
  refresh();
  return ()=>{
    window.removeEventListener('storage',sync);
    window.removeEventListener('pageshow',refresh);
    window.removeEventListener(changed,refresh);
  };
}
