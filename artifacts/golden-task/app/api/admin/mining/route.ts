import { NextRequest, NextResponse } from "next/server"
import { verifySessionToken, COOKIE_NAME } from "@/lib/admin-auth"
import { getConfigValue, setConfigValue } from "@/lib/config-store"
import { DEFAULT_RATES, type MiningRates } from "@/lib/mining-config"

function auth(req: NextRequest): boolean {
  const token = req.cookies.get(COOKIE_NAME)?.value
  return !!(token && verifySessionToken(token))
}

function getRates(): MiningRates {
  const raw = getConfigValue("mining_rates")
  if (raw) {
    try { return { ...DEFAULT_RATES, ...JSON.parse(raw) } } catch {}
  }
  return { ...DEFAULT_RATES }
}

export async function GET(req: NextRequest) {
  if (!auth(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  return NextResponse.json({ rates: getRates() })
}

export async function POST(req: NextRequest) {
  if (!auth(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const body = await req.json()
  const { rates } = body as { rates?: Partial<MiningRates> }
  if (!rates) return NextResponse.json({ error: "rates required" }, { status: 400 })

  const merged = { ...getRates(), ...rates }
  setConfigValue("mining_rates", JSON.stringify(merged))

  // Also try to sync to Supabase app_config
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-server")
    const supabase = getSupabaseAdmin()
    await supabase.from("app_config").upsert({
      key: "mining_rates",
      value: JSON.stringify(merged),
      updated_at: new Date().toISOString(),
    })
  } catch {}

  return NextResponse.json({ success: true, rates: merged })
}
