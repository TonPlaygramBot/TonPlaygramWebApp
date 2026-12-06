type Final={winnerId:string|null;playerEliminated:boolean;result:string|null;remaining:number;elapsed:number};
export function royaleRecap(round:Final|undefined):{title:string;placement:number|null;survivors:number|null;time:string}|null;
