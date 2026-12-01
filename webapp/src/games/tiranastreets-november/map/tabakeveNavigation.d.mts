export type BridgeRoutePoint={x:number;z:number;deckY?:number};
export const TABAKEVE_MAP_PLACE:Readonly<{id:string;name:string;x:number;z:number}>;
export function bridgeNavigationPolyline(points:readonly BridgeRoutePoint[]):readonly BridgeRoutePoint[];
