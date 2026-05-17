import { NextRequest, NextResponse } from "next/server"
import { getConfigValue, setConfigValue } from "@/lib/config-store"
import { DEFAULT_RATES, PLANS, MINING_DURATION_MS, type MiningRates } from "@/lib/mining-config"

// ── Local state helpers ────────────────────────────────────────────────────

interface UserMiningState {
  plan: string
  started_at: string
  claimed_at: string | null
  total_earned: number
  history: Array<{ plan: string; amount: number; claimed_at: string }>
}

function getMiningState(telegramId: string): UserMiningState {
  const raw = getConfigValue(`mining_user_${telegramId}`)
  if (raw) {
    try { return JSON.parse(raw) } catch {}
  }
  return { plan: "", started_at: "", claimed_at: null, total_earned: 0, history: [] }
}

function saveMiningState(telegramId: string, state: UserMiningState) {
  setConfigValue(`mining_user_${telegramId}`, JSON.stringify(state))
}

function getRates(): MiningRates {
  const raw = getConfigValue("mining_rates")
  if (raw) {
    try { return { ...DEFAULT_RATES, ...JSON.parse(raw) } } catch {}
  }
  return { ...DEFAULT_RATES }
}

// ── Try to get user data from Supabase ─────────────────────────────────────

async function getUserData(telegramId: string): Promise<{ vipLevel: number; balance: number; userId: string | null }> {
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-server")
    const supabase = getSupabaseAdmin()
    const { data: user } = await supabase
      .from("users")
      .select("id, vip_level, wallets(balance)")
      .eq("telegram_id", telegramId)
      .single()
    if (user) {
      const walletBalance = Array.isArray(user.wallets)
        ? (user.wallets[0]?.balance ?? 0)
        : ((user.wallets as any)?.balance ?? 0)
      return { vipLevel: user.vip_level ?? 0, balance: walletBalance, userId: user.id }
    }
  } catch {}
  // Fallback: read from config store local user entry
  const localRaw = getConfigValue(`local_user_${telegramId}`)
  if (localRaw) {
    try {
      const local = JSON.parse(localRaw)
      return { vipLevel: local.vip_level ?? 0, balance: local.balance ?? 0, userId: null }
    } catch {}
  }
  return { vipLevel: 0, balance: 0, userId: null }
}

// ── Try to credit balance in Supabase ──────────────────────────────────────

async function creditBalance(telegramId: string, amount: number): Promise<void> {
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-server")
    const supabase = getSupabaseAdmin()

    const { data: user } = await supabase
      .from("users")
      .select("id")
      .eq("telegram_id", telegramId)
      .single()

    if (!user) throw new Error("user not found")

    const { data: wallet } = await supabase
      .from("wallets")
      .select("balance, total_earned")
      .eq("user_id", user.id)
      .single()

    if (!wallet) throw new Error("wallet not found")

    await supabase
      .from("wallets")
      .update({
        balance: (wallet.balance ?? 0) + amount,
        total_earned: (wallet.total_earned ?? 0) + amount,
      })
      .eq("user_id", user.id)

    // Log transaction
    await supabase.from("transactions").insert({
      user_id: user.id,
      type: "mining",
      amount,
      status: "completed",
      description: "Mining reward",
    })
  } catch {
    // Supabase unavailable — store credit locally for later sync
    const localRaw = getConfigValue(`local_user_${telegramId}`)
    let local = { vip_level: 0, balance: 0 }
    if (localRaw) { try { local = JSON.parse(localRaw) } catch {} }
    local.balance = (local.balance ?? 0) + amount
    setConfigValue(`local_user_${telegramId}`, JSON.stringify(local))
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// GET — mining status
// ═══════════════════════════════════════════════════════════════════════════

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
    totalEarned: state.total_earned ?? 0,
    history: (state.history ?? []).slice(-10).reverse(),
  })
}

// ═══════════════════════════════════════════════════════════════════════════
// POST — start or claim
// ═══════════════════════════════════════════════════════════════════════════

export async function POST(req: NextRequest) {
  const telegramId = req.headers.get("x-telegram-id")
  if (!telegramId) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const body = await req.json()
  const { action, plan: planId } = body

  const state = getMiningState(telegramId)
  const rates = getRates()
  const now = new Date().toISOString()

  // ── START ────────────────────────────────────────────────────────────────
  if (action === "start") {
    const plan = PLANS.find((p) => p.id === planId)
    if (!plan) return NextResponse.json({ error: "invalid_plan" }, { status: 400 })

    // Check if already actively mining
    const startedAt = state.started_at ? new Date(state.started_at).getTime() : 0
    const isActive = !!state.started_at && !state.claimed_at
    const elapsed = Date.now() - startedAt
    if (isActive && elapsed < MINING_DURATION_MS) {
      return NextResponse.json({ error: "already_mining" }, { status: 400 })
    }

    // VIP check — skip if VIP data unavailable (allow basic plan always)
    if (plan.vipRequired > 0) {
      const { vipLevel } = await getUserData(telegramId)
      if (vipLevel < plan.vipRequired) {
        return NextResponse.json({ error: "vip_required", required: plan.vipRequired }, { status: 403 })
      }
    }

    state.plan = planId
    state.started_at = now
    state.claimed_at = null
    saveMiningState(telegramId, state)
    return NextResponse.json({ success: true, message: "Mining started", plan: planId })
  }

  // ── CLAIM ────────────────────────────────────────────────────────────────
  if (action === "claim") {
    const startedAt = state.started_at ? new Date(state.started_at).getTime() : 0
    const elapsed = Date.now() - startedAt
    const isActive = !!state.started_at && !state.claimed_at

    if (!isActive) return NextResponse.json({ error: "not_mining" }, { status: 400 })
    if (elapsed < MINING_DURATION_MS) return NextResponse.json({ error: "not_ready", remainingMs: MINING_DURATION_MS - elapsed }, { status: 400 })

    const plan = PLANS.find((p) => p.id === state.plan)
    if (!plan) return NextResponse.json({ error: "invalid_plan" }, { status: 400 })

    const { vipLevel, balance } = await getUserData(telegramId)

    const rateKey = state.plan === "ultimate" && vipLevel >= 5 ? "ultimate_5" : plan.rateKey
    const dailyRate = rates[rateKey as keyof MiningRates] ?? 1

    // Profit = balance × dailyRate% × (8/24)   minimum $0.001
    const rawEarned = balance > 0
      ? balance * (dailyRate / 100) * (8 / 24)
      : dailyRate * 0.001  // tiny reward even with $0 balance so users see it work
    const earned = Math.max(Math.round(rawEarned * 10000) / 10000, 0.001)

    state.claimed_at = now
    state.total_earned = (state.total_earned ?? 0) + earned
    state.history = state.history ?? []
    state.history.push({ plan: state.plan, amount: earned, claimed_at: now })
    // Keep last 20 in storage
    if (state.history.length > 20) state.history = state.history.slice(-20)
    saveMiningState(telegramId, state)

    await creditBalance(telegramId, earned)

    return NextResponse.json({ success: true, earned, total: state.total_earned, plan: plan.name })
  }

  return NextResponse.json({ error: "invalid_action" }, { status: 400 })
}
