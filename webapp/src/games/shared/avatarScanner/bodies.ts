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
    id: 'operator', label: 'City Operator', url: '/assets/tirana-streets/living/operator.glb',
    size: 1058784, sha256: 'de314438d264c9a9bd8f4862124161a7d2ec90d02e89f4eeb9947372999bc74c'
  }
] as const

export function avatarBody(id?: string) {
  return AVATAR_BODIES.find(body => body.id === id) ?? AVATAR_BODIES[0]
}
