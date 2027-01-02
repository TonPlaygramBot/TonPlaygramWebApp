export const HARD_PITCH_MATERIALS:Readonly<Record<'asphalt'|'concrete',Readonly<{asset:string;tint:number}>>>;
export function reviewedHardPitch(f:{id:string;tags:Record<string,string>;p:number[][];holes?:number[][][]}):'asphalt'|'concrete'|null;
