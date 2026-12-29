const normalizeSeat = (seat) => (seat === 'B' ? 'B' : 'A')

export function shouldApplySnookerRevision (payload = {}, latestRevision = 0) {
  const revision = Number(payload.revision ?? payload.state?.seq ?? 0)
  if (!Number.isFinite(revision) || revision < 0) return false
  return revision === 0 || revision > latestRevision ||
    (revision === latestRevision && payload.resync === true && Boolean(payload.state))
}

export function resolveSnookerViewerScores (scores, localSeat = 'A') {
  const seat = normalizeSeat(localSeat)
  const playerScore = Number(scores?.[seat] ?? 0)
  const opponentScore = Number(scores?.[seat === 'A' ? 'B' : 'A'] ?? 0)
  return {
    playerScore: Number.isFinite(playerScore) ? playerScore : 0,
    opponentScore: Number.isFinite(opponentScore) ? opponentScore : 0
  }
}

export function buildSnookerViewerHud (state, previousHud = {}, localSeat = 'A') {
  if (!state || typeof state !== 'object') return { ...previousHud }
  const seat = normalizeSeat(localSeat)
  const meta = state.meta && typeof state.meta === 'object' ? state.meta : null
  const metaHud = meta?.hud && typeof meta.hud === 'object' ? meta.hud : null
  const playerTurn = normalizeSeat(state.activePlayer) === seat
  return {
    ...previousHud,
    A: Number(state.players?.A?.score ?? previousHud.A ?? 0),
    B: Number(state.players?.B?.score ?? previousHud.B ?? 0),
    turn: playerTurn ? 0 : 1,
    phase: metaHud?.phase ?? previousHud.phase ?? 'reds',
    next: metaHud?.next ?? previousHud.next ?? 'red',
    inHand: Boolean(meta?.state?.ballInHand),
    over: Boolean(state.frameOver),
    power: 0
  }
}

export function buildSnookerRemoteHud ({ state, incomingHud, previousHud = {}, localSeat = 'A' }) {
  // A streamed HUD is in the sender's point of view. Turn/score/placement
  // controls must always come from our current frame and our own seat.
  if (!state) return { ...previousHud }
  return buildSnookerViewerHud(state, { ...previousHud, ...incomingHud }, localSeat)
}

export function resolveSnookerShotClockExpiry ({ rules, state, localSeat = 'A', retainUnplacedCue = false }) {
  if (!rules?.applyShot || !state || state.frameOver) return null
  if (normalizeSeat(state.activePlayer) !== normalizeSeat(localSeat)) return null
  const expired = rules.applyShot(
    state,
    [{ type: 'FOUL', reason: 'shot clock expired' }],
    { contactMade: false }
  )
  // A time foul before the white is placed is not a physical stroke or a pot.
  // In a regular free local match, the incoming AI still has to place it.
  // The caller supplies this only when the placement UI has not committed.
  if (retainUnplacedCue && state.meta?.variant === 'snooker' &&
      state.meta?.state?.ballInHand && expired && !expired.frameOver &&
      expired.meta?.variant === 'snooker' && expired.meta?.state) {
    return { ...expired, meta: { ...expired.meta, state: { ...expired.meta.state, ballInHand: true } } }
  }
  return expired
}
