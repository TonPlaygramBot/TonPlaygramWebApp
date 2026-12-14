type Shop={id:string;x:number;z:number;yaw:number;buildingId:string;width:number;kind:string};
export function curbConflict(x:number,z:number,radius:number):boolean;
export function terraceClearance(stores:readonly Shop[],arterial:readonly Shop[],regional:readonly Shop[]):{
 blocked:(x:number,z:number,radius:number)=>boolean;
 underAwning:(table:{id:string;x:number;z:number})=>boolean;
 matches:(id:string,host:string,x:number,z:number,yaw:number)=>boolean;
};
