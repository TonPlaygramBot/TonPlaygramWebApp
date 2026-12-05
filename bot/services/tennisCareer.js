import TennisCareer from '../models/TennisCareer.js';
import * as rules from '../../shared/tennis/career.js';
import { createRacketCareerStore } from './racketCareer.js';

export const updateTennisCareer = createRacketCareerStore(TennisCareer, rules);
