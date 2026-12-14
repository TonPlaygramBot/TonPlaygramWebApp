export const ACCESSIBLE_PLATFORMS: ReadonlySet<number>;
export const DESTINATIONS: Readonly<Record<number,[ref:string,destination:string]>>;
export const PLATFORMS: Readonly<Partial<Record<number,[directions:number[],lit:number,bin:number]>>>;
export const CENTRAL_LINES: Readonly<Partial<Record<number,string>>>;
export const ONWARD: Readonly<Partial<Record<number,number[]>>>;
export const STOP_NAMES: Readonly<Record<number,string>>;
