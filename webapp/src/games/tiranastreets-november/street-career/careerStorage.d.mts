import type {StoragePort} from './campaignCore.mjs';
export function selectedCareerAccount(storage?:StoragePort):string|undefined;
export function matchesCareerAccount(storage:StoragePort|undefined,owner:string|undefined,accountId:string):boolean;
export function careerStorage(storage:StoragePort|undefined,owner?:string):StoragePort|undefined;
