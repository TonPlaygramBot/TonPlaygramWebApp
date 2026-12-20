import type {FenceStyle} from './fenceVisualArt';

type Rail=readonly [number,number,number,number,number,number];
export const POST_WIDTH:number;
export const POST_TOP:number;
export function postCenter(side:number,width:number):number;
export const FENCE_RAILS:Readonly<Record<FenceStyle,readonly [Rail,Rail]>>;
export function wireLattice(detail:boolean,rise?:number):import('three').BufferGeometry;
export function fencePost(side:number,height:number):import('three').BufferGeometry;
export function fenceBeam(rail:Rail,rise?:number):import('three').BufferGeometry;
export function ironPickets(detail:boolean,rise?:number):import('three').BufferGeometry[];
