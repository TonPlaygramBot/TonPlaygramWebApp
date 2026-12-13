export type Sport = 'soccer' | 'basketball' | 'tennis' | 'volleyball' | 'beachvolleyball';
export type Court = {
  way:number; sport:Sport; surface:string|null; x:number; z:number;
  yaw:number; w:number; d:number;
};
export const COURTS: readonly Court[];
