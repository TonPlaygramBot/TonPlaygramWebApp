export function buildingSurfaceUV(x: number, y: number, z: number, nx: number, ny: number, nz: number, metresPerTile?: number): [number, number];
export type FacadeTextureVariant={scale:number;u:number;v:number};
export function facadeTextureVariant(buildingId:unknown,archetype?:string|null):FacadeTextureVariant|null;
export function facadeTextureUV(x:number,y:number,z:number,nx:number,ny:number,nz:number,metresPerTile:number,variant?:FacadeTextureVariant|null):[number,number];
