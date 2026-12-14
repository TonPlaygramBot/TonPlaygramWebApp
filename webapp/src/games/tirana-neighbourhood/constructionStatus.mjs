import {SITE_STATUS} from './constructionStatusData.mjs';

// Only the render copy gets a refreshed classification. Never rewrite the
// gameplay snapshot, infer occupancy, or change surveyed dimensions.
export function resolveConstruction(b) {
  if (b.tags?.building !== 'construction' && !b.tags?.construction) return b;
  const kind = SITE_STATUS[b.id];
  if (kind === 'construction') return {...b, siteUnderConstruction:true};
  if (kind !== 'apartments' && kind !== 'yes') return b;
  const tags = {...b.tags, building:kind};
  delete tags.construction;
  return {...b, tags};
}
