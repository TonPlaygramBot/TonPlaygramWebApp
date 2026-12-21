import type {ComponentType} from 'react';
import type {CareerGameId,CareerStorage} from './index.mjs';
/** Runtime receives the matching Bowling or Rooftop callback contract. */
export function makePrivateRoyaleCareerAdapter(gameId:CareerGameId,Runtime:ComponentType<any>):ComponentType<{onExit?:()=>void;storage?:CareerStorage|null}>|null;
