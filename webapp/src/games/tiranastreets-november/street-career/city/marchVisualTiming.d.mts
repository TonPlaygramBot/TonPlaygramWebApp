import type {CityAssetByteSource} from '../../../tiranastreets/cityAssetBytes.mjs';
export type MarchVisualPhase='importsReady'|'requiredBytesReady'|'requiredBytesFailed'|'optionalBytesReady'|'optionalBytesFailed'|'requiredParsed'|'optionalParsed'|'optionalParseFailed'|'modelsReady'|'actorsReady'|'sceneReady'|'firstVisualUpdate';
export type MarchVisualTiming = {
 record:{state:'loading'|'ready'|'failed'|'cancelled',marks:Partial<Record<MarchVisualPhase,number>>,cache:Partial<Record<'required'|'optional',CityAssetByteSource>>};
 mark(phase:MarchVisualPhase):void;
 source(asset:'required'|'optional',source:CityAssetByteSource):void;
 finish(state:'ready'|'failed'|'cancelled'):void;
};
export function createMarchVisualTiming(now?:()=>number):MarchVisualTiming;
