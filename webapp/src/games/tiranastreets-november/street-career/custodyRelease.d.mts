export const CUSTODY_NIGHT_CLIP:string;
export const CUSTODY_DAY_CLIP:string;
export function custodyClipAt(night:number):string;
export const CUSTODY_LIMIT:number;
export function createCustodyRelease(setTimer:(callback:()=>void,ms:number)=>number,clearTimer:(timer:number)=>void,after:(resume:boolean)=>void,now?:()=>number):{
  readonly id:number|null;
  begin:(release:()=>void)=>boolean;
  checkDeadline:()=>void;
  finish:(id:number,resume?:boolean)=>boolean;
};
