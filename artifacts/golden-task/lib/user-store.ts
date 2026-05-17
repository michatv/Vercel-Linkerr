import { getConfig, setConfig } from "./config-store"

export interface UserWallet {
  balance: number
  total_earned: number
  total_withdrawn: number
  coins: number
}

export interface StoredUser {
  id: string
  telegram_id: string
  username: string | null
  first_name: string | null
  last_name: string | null
  photo_url: string | null
  referral_code: string
  referred_by: string | null
  vip_level: number
  created_at: string
  wallets: UserWallet | null
}

function getUsersStore(): Record<string, StoredUser> {
  const raw = getConfig("users_store")
  if (raw) { try { return JSON.parse(raw) } catch {} }
  return {}
}

function saveUsersStore(store: Record<string, StoredUser>) {
  setConfig("users_store", JSON.stringify(store))
}

export async function getUserByTelegramId(telegramId: string): Promise<StoredUser | null> {
  // Try Supabase first
  try {
    const { getSupabaseAdmin } = await import("./supabase-server")
    const supabase = getSupabaseAdmin()
    const { data } = await supabase
      .from("users")
      .select("*, wallets(*)")
      .eq("telegram_id", telegramId)
      .single()
    if (data) return data as StoredUser
  } catch {}

  // Fallback to local store
  const store = getUsersStore()
  return store[telegramId] ?? null
}

export async function creditUserBalance(telegramId: string, amount: number): Promise<boolean> {
  // Try Supabase first
  try {
    const { getSupabaseAdmin } = await import("./supabase-server")
    const supabase = getSupabaseAdmin()
    const { data: user } = await supabase
      .from("users")
      .select("id")
      .eq("telegram_id", telegramId)
      .single()
    if (user) {
      const { data: wallet } = await supabase
        .from("wallets")
        .select("balance, total_earned")
        .eq("user_id", user.id)
        .single()
      if (wallet) {
        await supabase
          .from("wallets")
          .update({
            balance: wallet.balance + amount,
            total_earned: wallet.total_earned + amount,
          })
          .eq("user_id", user.id)
        return true
      }
    }
  } catch {}

  // Fallback: local store
  const store = getUsersStore()
  if (store[telegramId]?.wallets) {
    store[telegramId].wallets!.balance += amount
    store[telegramId].wallets!.total_earned += amount
    saveUsersStore(store)
    return true
  }
  return false
}
