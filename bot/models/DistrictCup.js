import mongoose from 'mongoose';
import { DISTRICTS } from '../services/districtCup.js';

// One verified account can represent just one team. An invite is shared only
// with members. Neither names nor account IDs appear on the standings.
const membership = new mongoose.Schema({
  _id: String,
  team: { type: String, required: true, index: true },
  district: { type: String, required: true, enum: DISTRICTS }
});

// _id = Saturday + account. The existing Mongo primary key serializes starts
// across processes. Each answer and its point are committed in the same write.
const board = new mongoose.Schema({
  _id: String,
  team: { type: String, required: true },
  district: { type: String, required: true, enum: DISTRICTS },
  week: { type: String, required: true },
  ticket: { type: String, required: true },
  puzzles: [mongoose.Schema.Types.Mixed],
  choices: { type: [Number], default: () => [null, null, null] },
  played: { type: Boolean, default: false },
  points: { type: Number, default: 0 }
});
board.index({ week: 1, played: 1, team: 1 });
board.index({ team: 1, week: 1 });

export const CupMember = mongoose.model('CupMember', membership);
export const CupBoard = mongoose.model('CupBoard', board);
