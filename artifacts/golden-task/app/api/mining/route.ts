import { NextRequest, NextResponse } from "next/server"
import { getConfig, setConfig } from "@/lib/config-store"

const MINING_DURATION_MS = 8 * 60 * 60 * 1000 // 8 hours

export interface MiningPlanConfig {
  basic: number
  silver: number
  gold: number
  diamond: number
  ultimate_4: number
  ultimate_5: number
}

export const DEFAULT_RATES: MiningPlanConfig = {
  basic: 1,
  silver: 2,
  gold: 3.5,
  diamond: 5,
  ultimate_4: 7,
  ultimate_5: 10,
}

export const PLANS = [
  { id: "basic",    name: "Basic Mining",    icon: "⛏️",  vipRequired: 0, rateKey: "basic"     as keyof MiningPlanConfig, color: "from-gray-500 to-slate-600",      glow: "shadow-gray-500/30"    },
  { id: "silver",   name: "Silver Mining",   icon: "🥈",  vipRequired: 1, rateKey: "silver"    as keyof MiningPlanConfig, color: "from-slate-400 to-blue-500",     glow: "shadow-blue-500/30"    },
  { id: "gold",     name: "Gold Mining",     icon: "🥇",  vipRequired: 2, rateKey: "gold"      as keyof MiningPlanConfig, color: "from-yellow-500 to-amber-600",    glow: "shadow-yellow-500/30"  },
  { id: "diamond",  name: "Diamond Mining",  icon: "💎",  vipRequired: 3, rateKey: "diamond"   as keyof MiningPlanConfig, color: "from-cyan-400 to-blue-600",      glow: "shadow-cyan-400/30"    },
  { id: "ultimate", name: "Ultimate Mining", icon: "🚀",  vipRequired: 4, rateKey: "ultimate_4" as keyof MiningPlanConfig, color: "from-purple-500 to-pink-600",    glow: "shadow-purple-500/30"  },
]

interface UserMiningState {
  plan: string
  started_at: string
  claimed_at: string | null
  total_earned: number
  history: Array<{ plan: string; amount: number; claimed_at: string }>
}

function getMiningState(telegramId: string): UserMiningState {
  const raw = getConfig(`mining_user_${telegramId}`)
  if (raw) {
    try { return JSON.parse(raw) } catch {}
  }
  return { plan: "", started_at: "", claimed_at: null, total_earned: 0, history: [] }
}

function saveMiningState(telegramId: string, state: UserMiningState) {
  setConfig(`mining_user_${telegramId}`, JSON.stringify(state))
}

function getRates(): MiningPlanConfig {
  const raw = getConfig("mining_rates")
  if (raw) { try { return { ...DEFAULT_RATES, ...JSON.parse(raw) } } catch {} }
  return DEFAULT_RATES
}

export async function GET(req: NextRequest) {
  const telegramId = req.headers.get("x-telegram-id")
  if (!telegramId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const state = getMiningState(telegramId)
  const rates = getRates()

  const now = Date.now()
  const startedAt = state.started_at ? new Date(state.started_at).getTime() : 0
  const elapsed = now - startedAt
  const isActive = !!state.started_at && !state.claimed_at
  const isReady = isActive && elapsed >= MINING_DURATION_MS
  const progress = isActive ? Math.min((elapsed / MINING_DURATION_MS) * 100, 100) : 0
  const remainingMs = isActive ? Math.max(MINING_DURATION_MS - elapsed, 0) : 0

  return NextResponse.json({
    state,
    rates,
    plans: PLANS,
    isActive,
    isReady,
    progress,
    remainingMs,
    totalEarned: state.total_earned,
    history: (state.history || []).slice(-10).reverse(),
  })
}

export async function POST(req: NextRequest) {
  const telegramId = req.headers.get("x-telegram-id")
  if (!telegramId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const body = await req.json()
  const { action, plan: planId } = body

  // Fetch user's vip level and balance
  let vipLevel = 0
  let balance = 0
  try {
    const { getUserByTelegramId } = await import("@/lib/user-store")
    const user = await getUserByTelegramId(telegramId)
    vipLevel = user?.vip_level ?? 0
    balance = user?.wallets?.balance ?? 0
  } catch {}

  const state = getMiningState(telegramId)
  const rates = getRates()
  const now = new Date().toISOString()

  if (action === "start") {
    const plan = PLANS.find(p => p.id === planId)
    if (!plan) return NextResponse.json({ error: "invalid plan" }, { status: 400 })
    if (vipLevel < plan.vipRequired) return NextResponse.json({ error: "vip_required", required: plan.vipRequired }, { status: 403 })

    // Allow restart only if not currently active or already claimed
    const startedAt = state.started_at ? new Date(state.started_at).getTime() : 0
    const isActive = !!state.started_at && !state.claimed_at
    const elapsed = Date.now() - startedAt
    if (isActive && elapsed < MINING_DURATION_MS) {
      return NextResponse.json({ error: "already_mining" }, { status: 400 })
    }

    state.plan = planId
    state.started_at = now
    state.claimed_at = null
    saveMiningState(telegramId, state)
    return NextResponse.json({ success: true, message: "Mining started" })
  }

  if (action === "claim") {
    const startedAt = state.started_at ? new Date(state.started_at).getTime() : 0
    const elapsed = Date.now() - startedAt
    const isActive = !!state.started_at && !state.claimed_at

    if (!isActive) return NextResponse.json({ error: "not_mining" }, { status: 400 })
    if (elapsed < MINING_DURATION_MS) return NextResponse.json({ error: "not_ready" }, { status: 400 })

    const plan = PLANS.find(p => p.id === state.plan)
    if (!plan) return NextResponse.json({ error: "invalid_plan" }, { status: 400 })

    // Use vip 5 rate for ultimate if vip >= 5
    const rateKey = (state.plan === "ultimate" && vipLevel >= 5) ? "ultimate_5" : plan.rateKey
    const dailyRate = rates[rateKey] ?? 1
    const earned = Math.max(balance * (dailyRate / 100) * (8 / 24), 0.001)
    const roundedEarned = Math.round(earned * 1000) / 1000

    state.claimed_at = now
    state.total_earned = (state.total_earned || 0) + roundedEarned
    state.history = state.history || []
    state.history.push({ plan: state.plan, amount: roundedEarned, claimed_at: now })
    saveMiningState(telegramId, state)

    // Credit to wallet
    try {
      const { creditUserBalance } = await import("@/lib/user-store")
      await creditUserBalance(telegramId, roundedEarned)
    } catch {}

    return NextResponse.json({ success: true, earned: roundedEarned, total: state.total_earned })
  }

  return NextResponse.json({ error: "invalid action" }, { status: 400 })
}
