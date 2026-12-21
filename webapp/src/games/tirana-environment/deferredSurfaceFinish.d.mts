export function deferredSurfaceFinish<Slot, Texture>(
 total:number,
 commit:(maps:Map<Slot,Texture>)=>void,
 onComplete:()=>void,
 timing?:{wait?:number;schedule?:typeof setTimeout;unschedule?:typeof clearTimeout}
):{settle(slot:Slot,texture?:Texture):void;cancel():void};
