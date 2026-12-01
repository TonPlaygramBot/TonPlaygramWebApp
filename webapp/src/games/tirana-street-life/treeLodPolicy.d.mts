export function useMediumTree(distance:number,wasMedium?:boolean,battery?:boolean):boolean;
export function importedTreeBudget(battery:boolean):number;

type TreeLevel<T> = {ready:boolean;unavailable:boolean;request():void;add(tree:T,battery?:boolean):boolean};
export function selectImportedTree<T>(tree:T,battery:boolean,useMedium:boolean,bridge:boolean,close:TreeLevel<T>,medium:TreeLevel<T>):'close'|'medium'|'bridge'|null;
