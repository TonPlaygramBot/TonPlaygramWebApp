type Final={mode?:'solo'|'duo';opponentsRemaining?:number;winnerId:string|null;playerEliminated:boolean;playerExit?:'zone'|'rival'|null;result:string|null;remaining:number;elapsed:number};
export function royaleRecap(round:Final|undefined):{title:string;cause:string|null;placement:number|null;survivors:number|null;time:string}|null;
