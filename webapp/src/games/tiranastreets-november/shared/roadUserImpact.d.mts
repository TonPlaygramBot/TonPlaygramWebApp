export type RoadImpact={kind:'pedestrian'|'cycle'|'motorcycle';strong:boolean;side:number;at:number;duration:number};
export function roadUserImpactPose(impact:RoadImpact|undefined,now:number):{fall:number;roll:number;lower:number;strong:boolean}|null;
