export interface MiningRates {
  basic: number
  silver: number
  gold: number
  diamond: number
  ultimate_4: number
  ultimate_5: number
}

export interface MiningPlan {
  id: string
  name: string
  icon: string
  vipRequired: number
  rateKey: keyof MiningRates
  color: string
  glow: string
}

export const DEFAULT_RATES: MiningRates = {
  basic: 1,
  silver: 2,
  gold: 3.5,
  diamond: 5,
  ultimate_4: 7,
  ultimate_5: 10,
}

export const PLANS: MiningPlan[] = [
  { id: "basic",    name: "Basic Mining",    icon: "⛏️",  vipRequired: 0, rateKey: "basic",      color: "from-gray-500 to-slate-600",    glow: "shadow-gray-500/30"   },
  { id: "silver",   name: "Silver Mining",   icon: "🥈",  vipRequired: 1, rateKey: "silver",     color: "from-slate-400 to-blue-500",   glow: "shadow-blue-500/30"   },
  { id: "gold",     name: "Gold Mining",     icon: "🥇",  vipRequired: 2, rateKey: "gold",       color: "from-yellow-500 to-amber-600", glow: "shadow-yellow-500/30" },
  { id: "diamond",  name: "Diamond Mining",  icon: "💎",  vipRequired: 3, rateKey: "diamond",    color: "from-cyan-400 to-blue-600",    glow: "shadow-cyan-400/30"   },
  { id: "ultimate", name: "Ultimate Mining", icon: "🚀",  vipRequired: 4, rateKey: "ultimate_4", color: "from-purple-500 to-pink-600",  glow: "shadow-purple-500/30" },
]

export const MINING_DURATION_MS = 8 * 60 * 60 * 1000
