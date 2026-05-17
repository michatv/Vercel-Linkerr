import { NextRequest, NextResponse } from "next/server"
import { getConfigValue, setConfigValue } from "@/lib/config-store"
import { creditUserBalance } from "@/lib/user-store"

const PRIZES  = [0.10, 0.50, 1.00, 0.25, 5.00, 0.05, 10.00, 0.15]
const WEIGHTS = [25,   20,   10,   20,   3,    30,   1,     15  ]
const MAX_DAILY_SPINS = 3

function weightedRandom(): { prize: number; index: number } {
  const total = WEIGHTS.reduce((a, b) => a + b, 0)
  let rand = Math.random() * total
  for (let i = 0; i < PRIZES.length; i++) {
    rand -= WEIGHTS[i]
    if (rand <= 0) return { prize: PRIZES[i], index: i }
  }
  return { prize: PRIZES[PRIZES.length - 1], index: PRIZES.length - 1 }
}

// ── Local spin tracking (fallback when Supabase unavailable) ───────────────

interface LocalSpinRecord { date: string; count: number }

function getLocalSpins(telegramId: string): LocalSpinRecord {
  const raw = getConfigValue(`spin_${telegramId}`)
  if (raw) { try { return JSON.parse(raw) } catch {} }
  return { date: "", count: 0 }
}

function saveLocalSpins(telegramId: string, record: LocalSpinRecord) {
  setConfigValue(`spin_${telegramId}`, JSON.stringify(record))
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10)
}

function getLocalSpinsRemaining(telegramId: string): number {
  const rec = getLocalSpins(telegramId)
  if (rec.date !== todayStr()) return MAX_DAILY_SPINS
  return Math.max(0, MAX_DAILY_SPINS - rec.count)
}

function consumeLocalSpin(telegramId: string): boolean {
  const today = todayStr()
  const rec = getLocalSpins(telegramId)
  const count = rec.date === today ? rec.count : 0
  if (count >= MAX_DAILY_SPINS) return false
  saveLocalSpins(telegramId, { date: today, count: count + 1 })
  return true
}

// ── Supabase helpers ───────────────────────────────────────────────────────

async function getSupabaseSpinsUsed(userId: string): Promise<number> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-server")
  const supabase = getSupabaseAdmin()
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const { count } = await supabase
    .from("spin_history")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", today.toISOString())
  return count ?? 0
}

async function recordSupabaseSpin(userId: string, prize: number) {
  const { getSupabaseAdmin } = await import("@/lib/supabase-server")
  const supabase = getSupabaseAdmin()
  await supabase.from("spin_history").insert({ user_id: userId, prize })
  const { data: wallet } = await supabase.from("wallets").select("balance, total_earned").eq("user_id", userId).single()
  if (wallet) {
    await supabase.from("wallets").update({
      balance: wallet.balance + prize,
      total_earned: wallet.total_earned + prize,
      updated_at: new Date().toISOString(),
    }).eq("user_id", userId)
  }
  await supabase.from("transactions").insert({
    user_id: userId, type: "spin", amount: prize, status: "completed", source: "Lucky Wheel",
  })
}

// ═══════════════════════════════════════════════════════════════════════════
// POST — do a spin
// ═══════════════════════════════════════════════════════════════════════════

export async function POST(req: NextRequest) {
  const telegramId = req.headers.get("x-telegram-id")
  if (!telegramId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // Try Supabase path first
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-server")
    const supabase = getSupabaseAdmin()
    const { data: user } = await supabase.from("users").select("id").eq("telegram_id", telegramId).single()
    if (user) {
      const spinsUsed = await getSupabaseSpinsUsed(user.id)
      if (spinsUsed >= MAX_DAILY_SPINS) {
        return NextResponse.json({ error: "No spins remaining today", spinsRemaining: 0 }, { status: 400 })
      }
      const { prize, index } = weightedRandom()
      await recordSupabaseSpin(user.id, prize)
      return NextResponse.json({ success: true, prize, prizeIndex: index, spinsRemaining: MAX_DAILY_SPINS - spinsUsed - 1 })
    }
  } catch {}

  // Local fallback (no Supabase)
  const remaining = getLocalSpinsRemaining(telegramId)
  if (remaining <= 0) {
    return NextResponse.json({ error: "No spins remaining today", spinsRemaining: 0 }, { status: 400 })
  }
  const { prize, index } = weightedRandom()
  consumeLocalSpin(telegramId)
  await creditUserBalance(telegramId, prize)
  return NextResponse.json({ success: true, prize, prizeIndex: index, spinsRemaining: remaining - 1 })
}

// ═══════════════════════════════════════════════════════════════════════════
// GET — spins remaining today
// ═══════════════════════════════════════════════════════════════════════════

export async function GET(req: NextRequest) {
  const telegramId = req.headers.get("x-telegram-id")
  if (!telegramId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // Try Supabase
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-server")
    const supabase = getSupabaseAdmin()
    const { data: user } = await supabase.from("users").select("id").eq("telegram_id", telegramId).single()
    if (user) {
      const spinsUsed = await getSupabaseSpinsUsed(user.id)
      return NextResponse.json({ spinsRemaining: Math.max(0, MAX_DAILY_SPINS - spinsUsed) })
    }
  } catch {}

  // Local fallback
  return NextResponse.json({ spinsRemaining: getLocalSpinsRemaining(telegramId) })
}
