import {mountRoyaleSandbox} from './sandbox.mjs';

export function startRoyaleLab(doc, search, options={}) {
  const root=doc.getElementById('lab');
  if (!root) throw new Error('No debug lab entry root');
  if (new URLSearchParams(search).get('preview')!=='1') {
    root.textContent='Local debug preview is closed.';
    return null;
  }
  return mountRoyaleSandbox(root,{...options,preview:true});
}

if (typeof document!=='undefined') startRoyaleLab(document,location.search);
