import { createCareerSession } from '../racketCareerSession.js';
import type {
  MatchConfig,
  MatchState,
  Input,
  Seat,
  Surface
} from './engine.js';
import { careerDrill, careerTaskIndex } from '../racketDrills.js';
export {
  careerDrill,
  careerTaskIndex,
  DRILL_COUNT,
  drillTarget,
  hitsDrillTarget
} from '../racketDrills.js';
export type { ArcadeDrill } from '../racketDrills.js';

export const TOUR = [
  {
    place: 'Split',
    surface: 'hard' as Surface,
    prize: 3
  },
  {
    place: 'Barcelona',
    surface: 'clay' as Surface,
    prize: 4
  },
  {
    place: 'London',
    surface: 'grass' as Surface,
    prize: 5
  },
  {
    place: 'Tokyo',
    surface: 'hard' as Surface,
    prize: 6
  },
  {
    place: 'Melbourne',
    surface: 'hard' as Surface,
    prize: 8
  }
];
export type Career = {
  tour: number;
  round: number;
  wins: number;
  losses: number;
  credits: number;
  upgrades: number[];
  bestRally: number;
  completed: boolean;
};
export const freshCareer = (): Career => ({
  tour: 0,
  round: 0,
  wins: 0,
  losses: 0,
  credits: 0,
  upgrades: [0, 0, 0],
  bestRally: 0,
  completed: false
});
export function normalizeCareer(
  value: Partial<Career> | null | undefined
): Career {
  const base = freshCareer();
  const number = (candidate: unknown, fallback = 0) =>
    Number.isFinite(Number(candidate))
      ? Math.max(0, Math.floor(Number(candidate)))
      : fallback;
  const completed = Boolean(value?.completed);
  const tour = Math.min(number(value?.tour), TOUR.length - 1);
  const round = completed ? 3 : Math.min(number(value?.round), 2);
  const upgrades = Array.from({ length: 3 }, (_, index) =>
    Math.min(3, number(value?.upgrades?.[index]))
  );
  return {
    ...base,
    ...value,
    tour,
    round,
    wins: number(value?.wins),
    losses: number(value?.losses),
    credits: number(value?.credits),
    upgrades,
    bestRally: number(value?.bestRally),
    completed
  };
}
export function careerResult(c: Career, won: boolean, rally: number): Career {
  const current = normalizeCareer(c);
  const n = {
    ...current,
    upgrades: [...current.upgrades],
    bestRally: Math.max(current.bestRally, rally)
  };
  if (n.completed) return n;
  if (won) {
    n.wins++;
    n.credits += 2;
    n.round++;
    if (n.round === 3) {
      n.credits += TOUR[n.tour].prize;
      n.round = 0;
      n.tour++;
      if (n.tour === TOUR.length) {
        n.tour = TOUR.length - 1;
        n.completed = true;
        n.round = 3;
      }
    }
  } else n.losses++;
  return n;
}
export type RoomSnapshot = {
  players?: { name: string; avatar: string }[];
  settlement?: { status: string; winner?: string | null; reason?: string };
  code: string;
  seat: Seat;
  state: MatchState;
  joined: boolean;
  peerSeen: number;
  revision: number;
};
export interface GameServices {
  online: boolean;
  career(): Promise<Career>;
  startCareer(taskIndex?: number): Promise<{
    id: string;
    career: Career;
    taskIndex: number;
  }>;
  finishCareer(
    id: string,
    score: number,
    attemptsUsed: number,
    bestRally: number
  ): Promise<Career>;
  upgrade(stat: number): Promise<Career>;
  createRoom(): Promise<RoomSnapshot>;
  joinRoom(code: string): Promise<RoomSnapshot>;
  syncRoom(code: string, input: Input): Promise<RoomSnapshot>;
  leaveRoom(code: string): Promise<void>;
}
export const careerSession = createCareerSession({
  fresh: freshCareer,
  currentIndex: careerTaskIndex,
  drill: careerDrill,
  result: careerResult
});
export function previewServices(): GameServices {
  return careerSession.preview();
}
export const matchConfig = (
  mode: string,
  c: Career,
  surface: Surface
): Partial<MatchConfig> => {
  const career = normalizeCareer(c);
  return mode === 'career'
    ? {
        ai: true,
        surface: TOUR[career.tour].surface,
        gamesToWin: 3,
        setsToWin: 1,
        upgrades: career.upgrades,
        seed: Date.now() >>> 0
      }
    : {
        ai: true,
        surface,
        gamesToWin: mode === 'full' ? 6 : mode === 'set' ? 3 : 1,
        setsToWin: mode === 'full' ? 2 : 1,
        upgrades: [0, 0, 0],
        seed: Date.now() >>> 0
      };
};
