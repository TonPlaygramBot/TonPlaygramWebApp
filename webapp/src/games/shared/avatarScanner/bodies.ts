import { CAREER_TURI, READY_PLAYER_ME_MODEL_URL } from '../../../config/playerCharacter.js'

// Only free, local bodies with an independently replaceable head. A local save
// contains an ID, never a model path or an integrity value supplied by a user.
export const AVATAR_BODIES = [
  { ...CAREER_TURI, label: 'Turi' },
  {
    id: 'rpm-current', label: 'Ready Player Me', url: READY_PLAYER_ME_MODEL_URL,
    size: 1838884, sha256: 'b69cec7a5cc7dc7e1c1f19c324024d090ae06e1315441a7bce4bf236112addc1'
  },
  {
    id: 'classic', label: 'Classic · broad shoulders', url: '/assets/tirana-streets/players/turi.glb',
    size: 12156604, sha256: '15aa91bb5206589087df60e47911f3b64ec1d95b4e380a685b3b025f21446f02'
  }
] as const

export function avatarBody(id?: string) {
  // Migrate just the retired body. The saved scan, outfit and opt-in survive.
  const current = id === 'operator' ? 'classic' : id
  return AVATAR_BODIES.find(body => body.id === current) ?? AVATAR_BODIES[0]
}
