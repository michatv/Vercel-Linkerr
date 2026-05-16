import { NextRequest, NextResponse } from "next/server"
import { getConfigsWithPrefix } from "@/lib/config-store"

// Public endpoint — returns active ad network info for the earn screen
// Never exposes secret keys, only safe fields needed by the frontend
const SAFE_FIELDS: Record<string, string[]> = {
  monetag: ["zone_id", "publisher_id"],
  adsense: ["client_id", "slot_id"],
  adsterra: ["banner_key"],
  propellerads: ["zone_id"],
  custom: ["iframe_url", "vast_url"],
}

async function getFromSupabase() {
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-server")
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from("app_config")
      .select("key, value")
      .like("key", "adnet_%")
    return { data, error }
  } catch {
    return { data: null, error: { code: "unavailable" } }
  }
}

export async function GET(_req: NextRequest) {
  // Try Supabase first, fall back to local store
  const { data, error } = await getFromSupabase()

  let rows: { key: string; value: string }[] = []

  if (error) {
    const localData = getConfigsWithPrefix("adnet_")
    rows = Object.entries(localData).map(([key, value]) => ({ key, value }))
  } else {
    rows = (data || []) as { key: string; value: string }[]
    // Merge local configs
    const localData = getConfigsWithPrefix("adnet_")
    const supabaseKeys = new Set(rows.map((r) => r.key))
    for (const [key, value] of Object.entries(localData)) {
      if (!supabaseKeys.has(key)) rows.push({ key, value })
    }
  }

  const activeNetworks: Array<{
    networkId: string
    fields: Record<string, string>
  }> = []

  for (const row of rows) {
    const networkId = row.key.replace("adnet_", "")
    try {
      const allFields: Record<string, string> = JSON.parse(row.value)
      const safeKeys = SAFE_FIELDS[networkId] ?? []
      const safeFields: Record<string, string> = {}
      for (const k of safeKeys) {
        if (allFields[k]) safeFields[k] = allFields[k]
      }
      // Only include if at least one safe field is present (means it was configured)
      if (Object.keys(safeFields).length > 0) {
        activeNetworks.push({ networkId, fields: safeFields })
      }
    } catch {}
  }

  return NextResponse.json({ activeNetworks })
}
