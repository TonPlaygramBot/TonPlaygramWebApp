import type {Building} from './lowRiseFacade';
export function plainCivilianWall(building:Building):boolean;
export function plainOfficeUpperWall(building:Building,rows:readonly {y:number;height:number}[]):boolean;

export function plainRecordedBrickWall(building:Building):boolean;

export function plainRecordedStoneWall(building:Building):boolean;

export function plainRecordedConcreteWall(building:Building):boolean;
