import type {DirectionBoard} from './ringRoadData.mjs';
export const POST_X:number, POST_Z:number, DIVIDER_HALF_WIDTH:number, DIVIDER_HEIGHT:number;
export function directionPosts(board:DirectionBoard):{id:string;x:number;z:number}[];
export function ringObstacles():Generator<{id:string;radius:number;height:number;material:string}&({a:number[];b:number[]}|{x:number;z:number})>;
