import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

// Byte-identical Poly Haven CC0 previews recovered from successful production
// builds. The source lock, canonical URLs and manifest validation stay unchanged.
const NAMES=new Set(['abandoned_garage', 'blocky_photo_studio', 'church_meeting_room', 'cyclorama_hard_light', 'dancing_hall', 'mirrored_hall', 'neon_photostudio', 'newman_lobby', 'piazza_san_marco', 'rotes_rathaus', 'sepulchral_chapel_rotunda', 'squash_court', 'st_peters_square_night', 'vestibule', 'warm_bar', 'wooden_table_02', 'cinema_lobby', 'colorful_studio', 'country_club', 'countrytrax_midday', 'crossfit_gym', 'faux_fur_geometric', 'gingham_check', 'medieval_cafe', 'music_hall_02', 'old_hall', 'pine_attic', 'poly_haven_studio', 'rathaus', 'rostock_arches', 'side_table_01', 'venice_dawn_2', 'voortrekker_interior', 'winter_evening', 'zwinger_night', 'fabric_leather_01', 'wood_peeling_paint_weathered', 'dark_wood', 'gallinera_table', 'plastic_monobloc_chair_01', 'wood_table_001', 'rosewood_veneer1']);
const PREFIX='https://cdn.polyhaven.com/asset_img/thumbs/';
const QUERY='.png?width=256&height=256';
export async function readPinnedThumbnail(sourceUrl, expectedSha256, read=readFile){
 if(!expectedSha256||!sourceUrl.startsWith(PREFIX)||!sourceUrl.endsWith(QUERY))return undefined;
 const name=sourceUrl.slice(PREFIX.length,-QUERY.length);
 if(!NAMES.has(name))return undefined;
 const bytes=await read(new URL('./pinned-thumbnails/'+name+'.png',import.meta.url));
 if(createHash('sha256').update(bytes).digest('hex')!==expectedSha256)throw new Error('Bundled thumbnail differs from frozen source pin: '+name);
 return {bytes,contentType:'image/png',resolvedUrl:sourceUrl,sourceSha256:expectedSha256};
}
