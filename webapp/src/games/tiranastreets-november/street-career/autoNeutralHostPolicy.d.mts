export const VERIFIED_AUTO_IDENTITY:string;
export type AutoNeutralState='off'|'waiting'|'suspended'|'admitted'|'retired';
export class AutoNeutralHostPolicy {
 suspend():void;
 update(i:{setting:string;effective:string;targetFps:number;memory?:number;cores?:number;saveData?:boolean;pair:boolean;contextReady:boolean;resolution?:number;preference:string|null;solo:boolean;active:boolean;visible:boolean}, r:{at:number;sample:{fps:number;p95:number;longestMs:number;samples:number}}|null,now:number):AutoNeutralState;
}
