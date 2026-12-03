type VehicleAudioState = { id: string; combustion: boolean };
export const STREET_AUDIO_FILES: Readonly<Record<'stone'|'sand'|'vehicle'|'traffic',string>>;
export function recordedStreetClip(key:string, sequence:number):
  {bank:'stone'|'sand'|'vehicle'; start:number; duration:number; gain:number; cutoff?:number} | null;
export function hasRecordedDoor(kind:string):boolean;
export function recordedVehicleTransition(previous:VehicleAudioState|null|undefined,next:VehicleAudioState|null):
  {close:boolean; ignition:boolean};
