export const PETRO_GAP_UPPER_ID:string;
export const GORENJE_UPPER_ID:string;
type Host={id:string|number;p:ReadonlyArray<ReadonlyArray<number>>;h:number;tags?:Record<string,string>;source?:string};
type RaisedPart={
 id:string;p:ReadonlyArray<ReadonlyArray<number>>;h:number;minHeight:number;minY:number;
 visualLevels:number;visualMinLevel:number;neighbourhood:true;part:true;name:string;
 special:string;tags:Record<string,string>;sourceBuildingId:string;source?:string;
 visualHeightSource:string;heightBasis:string;
};
export function petroGorenjeUpperParts(buildings:ReadonlyArray<Host>):RaisedPart[];
