// Positions use the player's view of the opponent's half, from net (0) to baseline (1).
export type ArcadeDrill = {
  kind: 'target' | 'defend' | 'score';
  name: string;
  detail: string;
  goal: number;
  attempts: number;
  tour: number;
};

type Position = { tour: number; round: number; completed: boolean };
export const DRILLS_PER_STOP = 3;
const STOPS = 5;
export const DRILL_COUNT = DRILLS_PER_STOP * STOPS;

export function careerTaskIndex(career: Position) {
  return career.completed
    ? DRILL_COUNT - 1
    : career.tour * DRILLS_PER_STOP + career.round;
}

const targetRoutes = [
  [
    [0, 0.64],
    [-0.25, 0.62],
    [0.25, 0.62]
  ],
  [
    [-0.46, 0.6],
    [0.46, 0.6]
  ],
  [
    [0, 0.44],
    [0, 0.77]
  ],
  [
    [-0.56, 0.73],
    [0.5, 0.46],
    [0.56, 0.73],
    [-0.5, 0.46]
  ],
  [
    [-0.63, 0.77],
    [0.63, 0.77],
    [-0.48, 0.42],
    [0.48, 0.42]
  ]
];
const targetNames = [
  'Find the mark',
  'Switch sides',
  'Short and deep',
  'Work the angles',
  'Corner circuit'
];

export function careerDrill(
  career: Position,
  index = careerTaskIndex(career)
): ArcadeDrill {
  const tour = Math.floor(index / DRILLS_PER_STOP);
  const round = index % DRILLS_PER_STOP;
  const goal = [2, 3, 3, 4, 5][tour];
  const attempts = goal + (tour === 4 ? 1 : 2);
  if (round === 0) {
    return {
      kind: 'target',
      tour,
      goal,
      attempts,
      name: targetNames[tour],
      detail:
        'Tap the ring to aim your shot. A bounce inside scores a point and moves the target.'
    };
  }
  if (round === 1) {
    return {
      kind: 'defend',
      tour,
      goal,
      attempts,
      name: 'Return practice',
      detail:
        'Read the incoming ball and time your swing. Each return that lands in play scores a point.'
    };
  }
  return {
    kind: 'score',
    tour,
    goal,
    attempts,
    name: 'Point challenge',
    detail:
      'Play out each rally against Pro. Aim into open space to win the point.'
  };
}

export function drillTarget(drill: ArcadeDrill, hits: number) {
  const route = targetRoutes[drill.tour];
  const [x, depth] = route[hits % route.length];
  return {
    x,
    depth,
    radiusX: 0.4 - 0.045 * drill.tour,
    radiusDepth: 0.23 - 0.025 * drill.tour
  };
}

export function hitsDrillTarget(
  drill: ArcadeDrill,
  hits: number,
  x: number,
  depth: number
) {
  const target = drillTarget(drill, hits);
  return (
    ((x - target.x) / target.radiusX) ** 2 +
      ((depth - target.depth) / target.radiusDepth) ** 2 <=
    1
  );
}
