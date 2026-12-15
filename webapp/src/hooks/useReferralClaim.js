import { useEffect } from 'react'
import { claimReferral } from '../utils/api.js'
import { isUnsignedNativeTelegram } from '../utils/telegram.js'

// Telegram and the Android bridge also put login, navigation and game links
// in start_param. Accept only the ID formats issued by the account routes.
const referralIds = [
  /^w_[A-Za-z0-9_-]{24}$/,
  /^\d{1,32}$/,
  /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i,
  /^tpc-[a-z\d]+-[a-z\d]+$/i,
  /^[EU0k][Qf][A-Za-z\d+/_-]{46}$/,
  /^(?:0|-1):[a-f\d]{64}$/i
]
const inFlight = new Set()

async function tryClaim (explicitCode) {
  if (isUnsignedNativeTelegram()) return
  const launch = window.Telegram?.WebApp?.initDataUnsafe
  // A cached user from another session or a URL's ?tg= is not a claimant.
  const telegramId = Number(launch?.user?.id)
  if (!Number.isSafeInteger(telegramId) || telegramId <= 0) return
  const code = launch.start_param || explicitCode
  if (typeof code !== 'string' || !code || code === String(telegramId)) return
  // Keep direct ?ref= links compatible with older opaque account codes.
  if (code !== explicitCode && !referralIds.some(pattern => pattern.test(code))) return

  const key = `referral_claimed_${telegramId}:${code}`
  if (inFlight.has(key)) return
  inFlight.add(key)
  try {
    if (localStorage.getItem(key) === '1') return
    const result = await claimReferral(telegramId, code)
    // The API resolves on errors, and "already claimed" may be a different code.
    if (!result?.error && ['claimed', 'invite recorded'].includes(result?.message)) {
      localStorage.setItem(key, '1')
    }
  } catch {
    // Leave the invite retryable if the request or storage is unavailable.
  } finally {
    inFlight.delete(key)
  }
}

export default function useReferralClaim () {
  useEffect(() => {
    const explicitCode = new URLSearchParams(window.location.search).get('ref')
    const claim = () => tryClaim(explicitCode)
    claim()
    window.addEventListener('telegramAuthUpdated', claim)
    return () => window.removeEventListener('telegramAuthUpdated', claim)
  }, [])
}
