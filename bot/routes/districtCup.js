import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import socialAuthenticate from '../middleware/socialAuth.js';
import { CupMember, CupBoard } from '../models/DistrictCup.js';
import {
  DISCIPLINES, DISTRICTS, cupCalendar, dealBoard, isCorrect, publicBoard
} from '../services/districtCup.js';

async function standings({ week, previous }, team) {
  // Count a team once per weekend when a member submits a valid choice.
  // Merely visiting the tab, signing up or requesting a deal is not a return.
  const rows = await CupBoard.aggregate([
    { $match: { week: { $in: [week, previous] }, played: true } },
    { $group: {
      _id: '$team', district: { $first: '$district' },
      points: { $sum: { $cond: [{ $eq: ['$week', week] }, '$points', 0] } },
      weeks: { $addToSet: '$week' }
    } },
    { $group: {
      _id: '$district', points: { $sum: '$points' },
      teamPoints: { $sum: { $cond: [{ $eq: ['$_id', team ?? null] }, '$points', 0] } },
      previous: { $sum: { $cond: [{ $in: [previous, '$weeks'] }, 1, 0] } },
      returned: { $sum: { $cond: [{ $eq: [{ $size: '$weeks' }, 2] }, 1, 0] } }
    } }
  ]);
  return {
    districts: DISTRICTS.map(name => ({ name, points: rows.find(r => r._id === name)?.points ?? 0 })),
    teamPoints: rows.reduce((sum, r) => sum + r.teamPoints, 0),
    previousTeams: rows.reduce((sum, r) => sum + r.previous, 0),
    returningTeams: rows.reduce((sum, r) => sum + r.returned, 0)
  };
}

function reject(res, status, error) {
  return res.status(status).json({ error });
}

export function createCupRouter(now = () => new Date()) {
  const router = Router();
  router.use(socialAuthenticate);

  async function handle(req, res) {
    const account = req.auth.accountId;
    const calendar = cupCalendar(now());
    const { open, week, season } = calendar;
    const key = week + ':' + account;
    const body = req.body ?? {};
    let member = await CupMember.findById(account).lean();
    if (req.path === '/join' && !member) {
      let district = body.district, team;
      if (typeof body.code === 'string' && /^[a-f0-9]{16}$/i.test(body.code)) {
        team = body.code.toLowerCase();
        const existing = await CupMember.findOne({ team }).lean();
        if (!existing) return reject(res, 404, 'Unknown team code.');
        district = existing.district;
      } else {
        if (body.code !== undefined || !DISTRICTS.includes(district))
          return reject(res, 400, 'Choose a district or enter a valid code.');
        team = randomBytes(8).toString('hex');
      }
      member = await CupMember.findOneAndUpdate({ _id: account },
        { $setOnInsert: { district, team } }, { upsert: true, new: true }).lean();
    }
    if (req.path === '/begin' || req.path === '/answer') {
      if (!open) return reject(res, 409, 'The Cup is closed for this weekend.');
      if (!member) return reject(res, 403, 'Join a team first.');
    }
    let board;
    if (req.path === '/begin') {
      board = await CupBoard.findOneAndUpdate({ _id: key }, {
        $setOnInsert: { week, team: member.team, district: member.district, ...dealBoard() }
      }, { upsert: true, new: true }).lean();
    } else if (member) {
      board = await CupBoard.findById(key).lean();
    }
    if (req.path === '/answer') {
      const { game, choice, ticket } = body;
      const index = DISCIPLINES.indexOf(game);
      if (index < 0 || !Number.isInteger(choice) || choice < 0 || choice > 2)
        return reject(res, 400, 'Select one of the three options.');
      if (!board || ticket !== board.ticket) return reject(res, 409, 'Refresh your Cup board.');
      const field = 'choices.' + index;
      const correct = isCorrect(game, board.puzzles[index], choice);
      // A retried answer returns the original receipt, never a second point.
      board = await CupBoard.findOneAndUpdate({ _id: key, ticket, [field]: null }, {
        $set: { [field]: choice, played: true }, $inc: { points: correct ? 1 : 0 }
      }, { new: true }).lean() ?? await CupBoard.findById(key).lean();
    }
    const [scores, badge] = await Promise.all([
      standings(calendar, member?.team),
      member && CupBoard.exists({
        team: member.team, week: { $gte: season + '-01-01', $lte: week }, points: { $gt: 0 }
      })
    ]);
    return res.json({
      calendar, ...scores,
      team: member ? { code: member.team, district: member.district, badge: Boolean(badge) } : null,
      board: publicBoard(board)
    });
  }

  const request = (req, res) => handle(req, res).catch(() =>
    reject(res, 503, 'Cup results unavailable. Refresh to check your board.'));
  router.get('/status', request);
  router.post(['/join', '/begin', '/answer'], request);
  return router;
}

export default createCupRouter();
