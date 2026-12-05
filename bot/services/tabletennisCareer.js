import TableTennisCareer from '../models/TableTennisCareer.js';
import * as rules from '../../shared/tabletennis/career.js';
import { createRacketCareerStore } from './racketCareer.js';

export const updateTableTennisCareer = createRacketCareerStore(TableTennisCareer, rules);
