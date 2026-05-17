import { NextRequest, NextResponse } from "next/server"
import { getConfig, setConfig } from "@/lib/config-store"
import { requireAdmin } from "@/lib/admin-auth"
import { DEFAULT_RATES } from "../../../api/mining/route"

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req)
  if (!auth.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const raw = getConfig("mining_rates")
  const rates = raw ? { ...DEFAULT_RATES, ...JSON.parse(raw) } : DEFAULT_RATES
  return NextResponse.json({ rates })
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req)
  if (!auth.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const body = await req.json()
  const { rates } = body
  if (!rates) return NextResponse.json({ error: "rates required" }, { status: 400 })

  setConfig("mining_rates", JSON.stringify(rates))
  return NextResponse.json({ success: true, rates })
}
