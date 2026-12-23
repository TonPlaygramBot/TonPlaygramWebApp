import { buildArenaChair } from './arenaFurniture.js';
import { TABLE_SHAPE_OPTIONS } from '../../utils/murlanTable.js';
import { swatchThumbnail } from '../../config/storeThumbnails.js';

// IDs are presentation contracts, not prices or proof of ownership.
const rows = [
  ['midnight','Midnight Club','Channel velvet · fluted octagon','club','channel','classicOctagon','fluted','#263e57','#202832','#bf9c5d','#294858','#13232e','#4d3427'],
  ['cognac','Cognac Atelier','Saddle leather · brass oval','classic','saddle','grandOval','twin','#8b5131','#443029','#c7a26d','#4d5947','#253231','#765138'],
  ['emerald','Emerald Lounge','Scalloped mohair · emerald oval','club','scallop','grandOval','fluted','#254f43','#23382e','#ba9b55','#30634c','#122c23','#533c2c'],
  ['ivory','Ivory Gallery','Bouclé arch · angled ash trestle','studio','arch','diamondEdge','trestle','#c5b79e','#635c52','#c5aa7f','#687d79','#334344','#9b8160'],
  ['bordeaux','Bordeaux House','Tufted velvet · oxblood hexagon','club','tuft','hexagonTable','spire','#733947','#3d232d','#cda569','#64444f','#30212b','#624052'],
  ['slate','Slate Studio','Linear wool · graphite octagon','studio','linear','classicOctagon','twin','#4d5a65','#2d3745','#a8b5bf','#496071','#233444','#424a55'],
  ['royal-blue','Royal Blue Suite','Upholstered wings · cobalt oval','studio','wing','grandOval','spire','#2c4d77','#172f50','#c4a163','#385b85','#1c3150','#425475'],
  ['obsidian','Obsidian Reserve','Quilted leather · black diamond','classic','quilt','diamondEdge','fluted','#282a33','#1d1c26','#a99f86','#444550','#22232b','#2d2c35'],
  ['champagne','Champagne Salon','Double-seam linen · champagne hexagon','studio','double','hexagonTable','twin','#ad8e68','#66513a','#d4b98b','#62706a','#2c3c35','#836a57'],
  ['walnut','Walnut Heritage','Hand-stitched hide · walnut trestle','classic','stitch','classicOctagon','trestle','#695047','#382920','#b78256','#405952','#263931','#664734']
];

export const ARENA_SIGNATURE_SETS = Object.freeze(rows.map(([
  slug,label,description,style,tailoring,shapeId,pedestalStyle,primary,legColor,accent,feltTop,feltBottom,wood
]) => {
  const id = 'arena-signature-' + slug;
  return Object.freeze({
    id,label,description,style,tailoring,shapeId,pedestalStyle,primary,legColor,accent,
    seatColor:primary,source:'arena-signature',
    thumbnail:swatchThumbnail([feltTop, primary, accent]),
    woodOption:Object.freeze({ id:id+'-veneer', source:'arena-signature', color:wood }),
    baseOption:Object.freeze({ id:id+'-base', baseColor:legColor, trimColor:accent, metalness:.68, roughness:.39 }),
    clothOption:Object.freeze({ id:id+'-cloth', feltTop, feltBottom, roughness:.8, metalness:.02 })
  });
}));

export const getArenaSignatureSet = id => ARENA_SIGNATURE_SETS.find(set => set.id === id) ?? null;
const resolve = value => typeof value === 'string' ? getArenaSignatureSet(value) : value;
export function buildArenaSignatureChair(value, dimensions = {}) {
  const set = resolve(value);
  if (!set) return null;
  const result = buildArenaChair({
    ...dimensions,
    style:set.style, tailoring:set.tailoring, seatColor:set.seatColor, legColor:set.legColor
  });
  result.chairTemplate.userData.arenaSignature = set.id;
  return result;
}
export function arenaSignatureTableOptions(value) {
  const set = resolve(value);
  if (!set) return {};
  return {
    shapeOption:TABLE_SHAPE_OPTIONS.find(shape => shape.id === set.shapeId),
    pedestalStyle:set.pedestalStyle,
    woodOption:set.woodOption, baseOption:set.baseOption, clothOption:set.clothOption,
    brandPlateStyle:'pool-royal', arenaSignatureId:set.id
  };
}
