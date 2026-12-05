export type GameAudioLayer = {cue:string;level:number;cutoff?:number;duration?:number;offset?:number;rate?:number};
export function gameAudioLayers(kind:string,hitKind?:string,ownMetal?:boolean):readonly GameAudioLayer[];
