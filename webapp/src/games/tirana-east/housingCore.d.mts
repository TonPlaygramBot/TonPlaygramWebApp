export const CAMPUS_IDS:Set<string>;
export function housingProfile(b:any):null|{kind:string;modern:boolean;colourful:boolean;colour:number;bay:string;spacing:number;windowHeight:number};
type HouseGrid={levels:number;floor:number;front:number;scaleY:number;centre:number;
 glassHeight:number;glassWidth:number;halfFrame:number;spacing:number;doorScale:number};
export function houseGrid(b:any,profile:ReturnType<typeof housingProfile>):HouseGrid|null;
export function houseFace(grid:HouseGrid,length:number,front:boolean):null|{
 columns:number;entry:number;scaleX:number;first:number;spacing:number;max:number;size:number};
export function mappedHouseRoof(b:any):null|{
 anchor:{x:number;z:number;height:number};
 mesh:{p:number[];n:number[];c:number[]};
};
