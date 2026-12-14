import { CENTRAL_STOREYS } from './centralStoreyData.mjs';

/** The legacy centre export stripped storey tags. A way id alone is unsafe:
 * the same id can now describe a revised footprint or a replacement model. */
export function centralStoreys(b) {
  const row = CENTRAL_STOREYS[b.id];
  if (!row || b.neighbourhood || b.name || b.special || b.part || b.minHeight || b.roofHeight ||
      b.holes?.length || b.originalHeight || b.visualLevels || b.h !== row[3] || !b.p ||
      b.p.length * 2 !== row.length - 4) return null;
  const tags = b.tags;
  if (tags && (tags.name || tags['building:part'] || tags['building:min_level'] ||
      tags.building && tags.building !== row[1] ||
      tags.height && Number(tags.height) !== b.h ||
      tags['building:levels'] && Number(tags['building:levels']) !== row[2])) return null;
  for (let i = 0; i < b.p.length; i++) {
    if (Math.round(b.p[i][0] * 100) !== row[4 + i * 2] ||
        Math.round(b.p[i][1] * 100) !== row[5 + i * 2]) return null;
  }
  return row[2];
}

/** Ground level belongs to the shop / entrance layer. The .52 centre matches
 * mappedApartmentWindowRows. Only the count and outline are from OSM. */
export function upperWindowCentres(b, start, end, step) {
  const levels = centralStoreys(b);
  if (levels !== null) return Array.from({length: levels - 1}, (_, i) => (i + 1.52) * b.h / levels);
  const centres = [];
  for (let y = start; y < end; y += step) centres.push(y);
  return centres;
}
