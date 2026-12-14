// Device-only practice progression. Never a source of wallet balances or online entitlement.
export const STREET_CAREER_KEY = 'tonplaygram.racing-streets.career.v1'
export const DRIVER_STYLES = ['turi', 'helmet']
export const CAREER_PAINTS = ['#b9ff48', '#49b7ff', '#f97393', '#b99cff']
const plain = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}
const objectives = [
  {id:'speed',label:'Reach 125 km/h',goal:125,unit:'km/h'},
  {id:'drift',label:'Drift 25 metres',goal:25,unit:'m'},
  {id:'clean',label:'One clean lap',goal:1,unit:'lap'},
  {id:'draft',label:'Draft for 1 second',goal:1,unit:'s'},
  {id:'pace',label:'Improve your lap time',goal:1,unit:'gain'}
]

export function challengeProgress (stage, telemetry) {
  const laps = Array.isArray(telemetry?.laps)
    ? telemetry.laps.filter(lap => lap?.valid && Number.isFinite(lap.time) && lap.time > 0) : []
  let value = 0
  switch (stage.challenge.id) {
    case 'speed': value = telemetry?.topSpeed * 3.6; break
    case 'drift': value = telemetry?.driftDistance; break
    case 'clean': value = Number(laps.some(lap => lap.clean === true)); break
    case 'draft': value = telemetry?.draftSeconds; break
    case 'pace': value = Number(laps.some((lap, i) => i > 0 && lap.time < laps[i - 1].time)); break
  }
  const amount = Number.isFinite(value) ? Math.max(0, value) : 0
  return {amount, met: amount + 1e-6 >= stage.challenge.goal}
}

export function careerStages (tracks) {
  return tracks.map((track, i) => {
    const series = track.series || 'series'
    const number = track.number ?? i + 1
    const target = track.target ?? (i < 5 ? 3 : i < 12 ? 2 : 1)
    return {
      id: track.id, name: track.name, series, number, target,
      difficulty: target === 3 ? 'rookie' : target === 2 ? 'street' : 'pro',
      reward: series === 'cup' ? 300 + 50 * number : 100 + (number - 1) * 15,
      requires: series === 'series' ? tracks[i - 1]?.id : track.requires,
      challenge: objectives[(i + (series === 'return' ? 2 : 0)) % objectives.length]
    }
  })
}
export function normalizeStreetCareer (value, tracks, karts) {
  const d = plain(value); const completed = {}; const best = {}; const tasks = {}; const challenges = {}
  for (const t of tracks) { if (d.completed?.[t.id] === true)completed[t.id] = true; const time = d.best?.[t.id]; if (Number.isFinite(time) && time > 0)best[t.id] = time; tasks[t.id] = ['finish', 'podium', 'clean', 'winner'].filter(id => Array.isArray(d.tasks?.[t.id]) && d.tasks[t.id].includes(id)) }
  for (const stage of careerStages(tracks)) {
    if (best[stage.id] && d.challenges?.[stage.id] === stage.challenge.id) challenges[stage.id] = stage.challenge.id
  }
  const xp = careerStages(tracks).reduce((sum, s) => sum + (completed[s.id] ? s.reward : 0) + (tasks[s.id]?.length || 0) * 25 + (challenges[s.id] ? 50 : 0), 0)
  const load = plain(d.loadout)
  return { version: 1, completed, best, tasks, challenges, xp, loadout: { kart: karts.some(k => k.id === load.kart) ? load.kart : (karts[0]?.id || 'apex'), driver: DRIVER_STYLES.includes(load.driver) ? load.driver : 'turi', paint: CAREER_PAINTS.includes(load.paint) ? load.paint : CAREER_PAINTS[0], ammo: load.ammo === 'double' && xp >= 300 ? 'double' : 'single', shield: load.shield === 'double' && xp >= 600 ? 'double' : 'single' } }
}
export function loadStreetCareer (storage, tracks, karts) { try { return normalizeStreetCareer(JSON.parse(storage?.getItem(STREET_CAREER_KEY) || '{}'), tracks, karts) } catch { return normalizeStreetCareer({}, tracks, karts) } }
export function saveStreetCareer (storage, profile) { try { if (!storage) return false; storage.setItem(STREET_CAREER_KEY, JSON.stringify(profile)); return true } catch { return false } }
export function stageUnlocked (profile, stages, id) {
  const stage = stages.find(s => s.id === id)
  return !!stage && (!stage.requires || profile.completed[stage.requires] === true)
}
export function finishStreetStage (profile, tracks, karts, id, result) {
  const p = normalizeStreetCareer(profile, tracks, karts); const stages = careerStages(tracks); const stage = stages.find(s => s.id === id)
  const previousXP = p.xp
  if (!result || !Array.isArray(result.racers) || Array.from(result.racers).some(r => !r || typeof r !== 'object')) return { profile: p, bonus: 0, completed: false }
  const me = result?.racers?.find(r => r.id === result.playerId); const place = result?.racers?.indexOf(me) + 1
  if (!stage || !stageUnlocked(p, stages, id) || result.trackId !== id || result.online || result.timeTrial || !result.playerId || me?.ai || me?.retired || me?.disconnected || !me?.finished || !Number.isFinite(me.finishTime) || me.finishTime <= 0 || place < 1) return { profile: p, bonus: 0, completed: false }
  const earned = ['finish', ...(place <= 3 ? ['podium'] : []), ...(me.health >= 90 ? ['clean'] : []), ...(place === 1 ? ['winner'] : [])]
  p.tasks[id] = [...new Set([...p.tasks[id], ...earned])]; p.best[id] = Math.min(p.best[id] || Infinity, me.finishTime)
  if (place <= stage.target)p.completed[id] = true
  if (challengeProgress(stage, me.telemetry).met) p.challenges[id] = stage.challenge.id
  const next = normalizeStreetCareer(p, tracks, karts); return { profile: next, bonus: next.xp - previousXP, completed: place <= stage.target }
}
export function careerSupplies (loadout) { return { rocket: loadout?.ammo === 'double' ? 2 : 1, shield: loadout?.shield === 'double' ? 2 : 1 } }
export function equipCareerSupply (supplies, racer, kind) {
  if (!supplies || !racer || racer.finished || racer.retired || racer.raceItem || !['rocket', 'shield'].includes(kind) || !(supplies[kind] > 0)) return false
  supplies[kind]--; racer.raceItem = kind; return true
}
