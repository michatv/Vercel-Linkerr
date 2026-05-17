"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Pickaxe, Zap, Lock, CheckCircle2, Clock, TrendingUp, History, Users, Crown, ChevronRight, Sparkles } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { useUser } from "@/context/user-context"

// ─── Types ──────────────────────────────────────────────────────────────────

interface MiningRates {
  basic: number; silver: number; gold: number
  diamond: number; ultimate_4: number; ultimate_5: number
}

interface MiningPlan {
  id: string; name: string; icon: string; vipRequired: number
  rateKey: keyof MiningRates; color: string; glow: string
}

interface HistoryItem { plan: string; amount: number; claimed_at: string }

interface MiningStatus {
  state: { plan: string; started_at: string; claimed_at: string | null; total_earned: number }
  rates: MiningRates
  plans: MiningPlan[]
  isActive: boolean; isReady: boolean
  progress: number; remainingMs: number; totalEarned: number
  history: HistoryItem[]
}

// ─── Constants ───────────────────────────────────────────────────────────────

const PLAN_VISUALS: Record<string, { bg: string; border: string; glow: string; particle: string }> = {
  basic:    { bg: "from-slate-700 to-slate-800",   border: "border-slate-500/50",  glow: "0 0 20px rgba(100,116,139,.4)", particle: "#94a3b8" },
  silver:   { bg: "from-blue-700 to-slate-700",    border: "border-blue-400/50",   glow: "0 0 20px rgba(96,165,250,.4)",  particle: "#60a5fa" },
  gold:     { bg: "from-yellow-600 to-amber-700",  border: "border-yellow-400/60", glow: "0 0 20px rgba(251,191,36,.5)", particle: "#fbbf24" },
  diamond:  { bg: "from-cyan-600 to-blue-700",     border: "border-cyan-400/60",   glow: "0 0 20px rgba(34,211,238,.5)", particle: "#22d3ee" },
  ultimate: { bg: "from-purple-600 to-pink-700",   border: "border-purple-400/60", glow: "0 0 25px rgba(168,85,247,.6)", particle: "#a855f7" },
}

const VIP_NAMES = ["VIP 0", "VIP 1", "VIP 2", "VIP 3", "VIP 4", "VIP 5"]
const VIP_COLORS = [
  "text-gray-400", "text-blue-400", "text-yellow-400",
  "text-cyan-400", "text-purple-400", "text-pink-400",
]

function formatMs(ms: number) {
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  if (h > 0) return `${h}h ago`
  return `${m}m ago`
}

// ─── Floating coin animation ─────────────────────────────────────────────────

function FloatingCoins({ active, color }: { active: boolean; color: string }) {
  const coins = Array.from({ length: 6 }, (_, i) => i)
  if (!active) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {coins.map((i) => (
        <div
          key={i}
          className="absolute text-base animate-bounce"
          style={{
            left: `${15 + i * 13}%`,
            bottom: "10%",
            animationDelay: `${i * 0.3}s`,
            animationDuration: `${1.5 + i * 0.2}s`,
            color,
            opacity: 0.7,
            transform: `translateY(${Math.sin(i) * 8}px)`,
          }}
        >
          $
        </div>
      ))}
    </div>
  )
}

// ─── Plan Card ────────────────────────────────────────────────────────────────

function PlanCard({
  plan, dailyRate, vipLevel, isSelected, isActive, onSelect,
}: {
  plan: MiningPlan; dailyRate: number; vipLevel: number
  isSelected: boolean; isActive: boolean; onSelect: () => void
}) {
  const locked = vipLevel < plan.vipRequired
  const v = PLAN_VISUALS[plan.id] ?? PLAN_VISUALS.basic

  return (
    <button
      onClick={onSelect}
      disabled={locked}
      className={cn(
        "relative w-full rounded-2xl border p-4 text-left transition-all duration-300",
        "bg-gradient-to-br",
        v.bg, v.border,
        locked ? "opacity-50 cursor-not-allowed" : "hover:scale-[1.02] active:scale-[0.98]",
        isSelected && !locked && "ring-2 ring-white/40 scale-[1.02]",
      )}
      style={{ boxShadow: isSelected && !locked ? v.glow : undefined }}
    >
      {/* Lock overlay */}
      {locked && (
        <div className="absolute inset-0 rounded-2xl bg-black/40 flex items-center justify-center gap-2 z-10">
          <Lock className="h-4 w-4 text-white/70" />
          <span className="text-xs font-semibold text-white/70">يتطلب {VIP_NAMES[plan.vipRequired]}</span>
        </div>
      )}

      {/* Active badge */}
      {isActive && isSelected && (
        <div className="absolute top-2 right-2 z-10">
          <span className="flex items-center gap-1 rounded-full bg-green-500/20 border border-green-400/40 px-2 py-0.5 text-[10px] font-semibold text-green-300">
            <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse inline-block" />
            نشط
          </span>
        </div>
      )}

      <div className="flex items-start gap-3">
        <div className="text-3xl">{plan.icon}</div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-white text-sm truncate">{plan.name}</p>
          <p className="text-xs text-white/60 mt-0.5">
            {plan.vipRequired === 0 ? "متاح للجميع" : `يتطلب ${VIP_NAMES[plan.vipRequired]}+`}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-lg font-black text-white">{dailyRate}%</span>
            <span className="text-xs text-white/60">يومياً</span>
          </div>
        </div>
      </div>

      {/* Mini speed bar */}
      <div className="mt-3 h-1 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-white/60"
          style={{ width: `${Math.min((dailyRate / 10) * 100, 100)}%` }}
        />
      </div>
    </button>
  )
}

// ─── Active Mining Widget ─────────────────────────────────────────────────────

function ActiveMiningWidget({
  plan, progress, remainingMs, isReady, onClaim, claiming,
}: {
  plan: MiningPlan | undefined; progress: number; remainingMs: number
  isReady: boolean; onClaim: () => void; claiming: boolean
}) {
  const v = plan ? (PLAN_VISUALS[plan.id] ?? PLAN_VISUALS.basic) : PLAN_VISUALS.basic

  return (
    <Card className={cn("glass-card border overflow-hidden relative", plan ? v.border : "border-border")}>
      <FloatingCoins active={isReady} color={v.particle} />
      <CardContent className="p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className={cn("flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl", plan?.color ?? "from-slate-600 to-slate-700")}>
            {plan?.icon ?? "⛏️"}
          </div>
          <div>
            <p className="font-bold text-foreground">{plan?.name ?? "Mining"}</p>
            <p className="text-xs text-muted-foreground">
              {isReady ? "جاهز للحصاد! 🎉" : "التعدين جارٍ..."}
            </p>
          </div>
          {isReady && (
            <div className="ml-auto">
              <Sparkles className="h-5 w-5 text-yellow-400 animate-spin" style={{ animationDuration: "2s" }} />
            </div>
          )}
        </div>

        {/* Progress */}
        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>التقدم</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="relative h-3 w-full rounded-full bg-secondary overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-1000 bg-gradient-to-r",
                plan?.color ?? "from-slate-500 to-slate-400"
              )}
              style={{ width: `${progress}%` }}
            />
            {!isReady && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-[shimmer_2s_infinite]" />
            )}
          </div>
        </div>

        {/* Timer */}
        {!isReady ? (
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>المتبقي</span>
            </div>
            <span className="text-xl font-black text-foreground tabular-nums tracking-wider">
              {formatMs(remainingMs)}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 mb-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20">
            <CheckCircle2 className="h-5 w-5 text-green-400" />
            <span className="font-semibold text-green-300">التعدين اكتمل — احصد الآن!</span>
          </div>
        )}

        <Button
          onClick={onClaim}
          disabled={!isReady || claiming}
          className={cn(
            "w-full h-12 font-bold text-base",
            isReady
              ? "bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white shadow-lg shadow-green-500/30"
              : "bg-secondary text-muted-foreground cursor-not-allowed"
          )}
        >
          {claiming ? "جارٍ الحصاد..." : isReady ? "🎁 احصد المكافأة" : "في انتظار الاكتمال..."}
        </Button>
      </CardContent>
    </Card>
  )
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export function MiningScreen() {
  const { user, wallet, authHeaders, telegramId, refreshWallet } = useUser()

  const [status, setStatus] = useState<MiningStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedPlan, setSelectedPlan] = useState("basic")
  const [starting, setStarting] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [claimResult, setClaimResult] = useState<number | null>(null)
  const [showClaimAnim, setShowClaimAnim] = useState(false)
  const [liveRemaining, setLiveRemaining] = useState(0)
  const [liveProgress, setLiveProgress] = useState(0)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const DURATION_MS = 8 * 60 * 60 * 1000

  const fetchStatus = useCallback(async () => {
    if (!telegramId) { setLoading(false); return }
    try {
      const res = await fetch("/api/mining", { headers: authHeaders })
      const data = await res.json()
      setStatus(data)
      setLiveRemaining(data.remainingMs)
      setLiveProgress(data.progress)
      if (data.state?.plan) setSelectedPlan(data.state.plan)
    } catch {}
    setLoading(false)
  }, [telegramId, authHeaders])

  useEffect(() => { fetchStatus() }, [fetchStatus])

  // Live countdown
  useEffect(() => {
    if (!status?.isActive || status.isReady) {
      if (intervalRef.current) clearInterval(intervalRef.current)
      return
    }
    intervalRef.current = setInterval(() => {
      setLiveRemaining(p => {
        const next = Math.max(p - 1000, 0)
        setLiveProgress(Math.min(((DURATION_MS - next) / DURATION_MS) * 100, 100))
        if (next === 0) fetchStatus()
        return next
      })
    }, 1000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [status?.isActive, status?.isReady, fetchStatus])

  const handleStart = async () => {
    if (!telegramId || starting) return
    setStarting(true)
    try {
      const res = await fetch("/api/mining", {
        method: "POST",
        headers: authHeaders as HeadersInit,
        body: JSON.stringify({ action: "start", plan: selectedPlan }),
      })
      const data = await res.json()
      if (data.success) {
        await fetchStatus()
      } else if (data.error === "vip_required") {
        alert(`هذه الخطة تتطلب VIP ${data.required}`)
      }
    } catch {}
    setStarting(false)
  }

  const handleClaim = async () => {
    if (!telegramId || claiming) return
    setClaiming(true)
    try {
      const res = await fetch("/api/mining", {
        method: "POST",
        headers: authHeaders as HeadersInit,
        body: JSON.stringify({ action: "claim" }),
      })
      const data = await res.json()
      if (data.success) {
        setClaimResult(data.earned)
        setShowClaimAnim(true)
        await fetchStatus()
        await refreshWallet()
        setTimeout(() => setShowClaimAnim(false), 3000)
      }
    } catch {}
    setClaiming(false)
  }

  const vipLevel = user?.vip_level ?? 0
  const balance = wallet?.balance ?? 0
  const rates = status?.rates ?? { basic: 1, silver: 2, gold: 3.5, diamond: 5, ultimate_4: 7, ultimate_5: 10 }
  const plans: MiningPlan[] = status?.plans ?? []
  const activePlan = plans.find(p => p.id === (status?.state?.plan || selectedPlan))
  const selPlan = plans.find(p => p.id === selectedPlan)

  // Compute today's profit for selected plan
  const getDailyRate = (plan: MiningPlan | undefined) => {
    if (!plan) return 0
    const key = (plan.id === "ultimate" && vipLevel >= 5) ? "ultimate_5" : plan.rateKey
    return rates[key as keyof MiningRates] ?? 0
  }

  const dailyProfit = (balance * getDailyRate(selPlan ?? activePlan)) / 100

  const canStart = !status?.isActive || status?.isReady === false && !status?.isActive
  const isActiveAndNotReady = status?.isActive && !status?.isReady

  return (
    <div className="flex flex-col gap-4 p-4 safe-area-top pb-6">
      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-foreground">⛏️ Mining</h1>
          <p className="text-xs text-muted-foreground mt-0.5">عدّن USDT وكسب يومياً</p>
        </div>
        <div className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold",
          vipLevel === 0 ? "border-gray-500/40 text-gray-400 bg-gray-500/10" :
          vipLevel === 1 ? "border-blue-400/40 text-blue-400 bg-blue-400/10" :
          vipLevel === 2 ? "border-yellow-400/40 text-yellow-400 bg-yellow-400/10" :
          vipLevel === 3 ? "border-cyan-400/40 text-cyan-400 bg-cyan-400/10" :
          vipLevel === 4 ? "border-purple-400/40 text-purple-400 bg-purple-400/10" :
          "border-pink-400/40 text-pink-400 bg-pink-400/10"
        )}>
          <Crown className="h-3 w-3" />
          {VIP_NAMES[vipLevel] ?? `VIP ${vipLevel}`}
        </div>
      </div>

      {/* ── Balance card ── */}
      <Card className="glass-card border-primary/20 overflow-hidden relative">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-purple-600/10" />
        <CardContent className="p-5 relative">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-muted-foreground mb-1">رصيدك الحالي</p>
              <p className="text-3xl font-black text-foreground">${balance.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground mt-1">USDT</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground mb-1">إجمالي ربح التعدين</p>
              <p className="text-lg font-bold text-primary">${(status?.totalEarned ?? 0).toFixed(3)}</p>
              <p className="text-xs text-green-400 mt-1">+${dailyProfit.toFixed(3)}/يوم</p>
            </div>
          </div>

          {/* Glow line */}
          <div className="mt-3 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

          <div className="mt-3 grid grid-cols-3 gap-3">
            {[
              { label: "سرعة التعدين", value: `${getDailyRate(activePlan ?? selPlan)}%/يوم` },
              { label: "دفعة 8 ساعات", value: `$${((balance * getDailyRate(activePlan ?? selPlan) / 100) * (8/24)).toFixed(4)}` },
              { label: "التاريخ", value: `${status?.history?.length ?? 0} مرة` },
            ].map(item => (
              <div key={item.label} className="text-center">
                <p className="text-sm font-bold text-foreground">{item.value}</p>
                <p className="text-[10px] text-muted-foreground">{item.label}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── Claim animation overlay ── */}
      {showClaimAnim && claimResult !== null && (
        <Card className="glass-card border-green-500/40 bg-green-500/10 animate-in zoom-in duration-300">
          <CardContent className="p-5 flex flex-col items-center text-center">
            <div className="text-5xl mb-2">🎉</div>
            <p className="font-bold text-green-300 text-lg">تم الحصاد!</p>
            <p className="text-3xl font-black text-green-400 mt-1">+${claimResult.toFixed(4)} USDT</p>
            <p className="text-xs text-muted-foreground mt-1">تمت إضافته لرصيدك</p>
          </CardContent>
        </Card>
      )}

      {/* ── Active mining widget ── */}
      {status?.isActive && (
        <ActiveMiningWidget
          plan={activePlan}
          progress={liveProgress}
          remainingMs={liveRemaining}
          isReady={status.isReady || liveRemaining === 0}
          onClaim={handleClaim}
          claiming={claiming}
        />
      )}

      {/* ── Mining plans ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-foreground">خطط التعدين</h2>
          <Badge variant="outline" className="border-primary/40 text-primary text-[10px]">
            {plans.filter(p => vipLevel >= p.vipRequired).length}/{plans.length} متاحة
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {plans.map(plan => (
            <PlanCard
              key={plan.id}
              plan={plan}
              dailyRate={getDailyRate(plan)}
              vipLevel={vipLevel}
              isSelected={selectedPlan === plan.id}
              isActive={status?.isActive === true && status.state?.plan === plan.id}
              onSelect={() => { if (vipLevel >= plan.vipRequired) setSelectedPlan(plan.id) }}
            />
          ))}
        </div>
      </div>

      {/* ── Start mining button ── */}
      {!isActiveAndNotReady && (
        <Button
          onClick={handleStart}
          disabled={starting || (status?.isActive && !status?.isReady) || !telegramId}
          className={cn(
            "h-14 w-full text-lg font-black rounded-2xl transition-all duration-300",
            "bg-gradient-to-r from-primary via-purple-600 to-primary bg-[length:200%]",
            "hover:bg-[position:100%] hover:scale-[1.02] active:scale-[0.98]",
            "shadow-lg shadow-primary/30",
            "disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
          )}
        >
          {starting ? (
            <span className="flex items-center gap-2"><Pickaxe className="h-5 w-5 animate-bounce" /> جارٍ التشغيل...</span>
          ) : (
            <span className="flex items-center gap-2"><Zap className="h-5 w-5" /> ابدأ التعدين — {selPlan?.name ?? "Basic"}</span>
          )}
        </Button>
      )}

      {/* ── Stats row ── */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: "💰", label: "إجمالي الكسب", value: `$${(status?.totalEarned ?? 0).toFixed(3)}` },
          { icon: "⚡", label: "VIP الحالي",   value: VIP_NAMES[vipLevel] ?? `VIP ${vipLevel}` },
          { icon: "📈", label: "نسبة يومية",   value: `${getDailyRate(activePlan ?? selPlan)}%` },
        ].map(s => (
          <Card key={s.label} className="glass-card">
            <CardContent className="p-3 text-center">
              <div className="text-xl mb-1">{s.icon}</div>
              <p className="text-sm font-bold text-foreground">{s.value}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Mining History ── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <History className="h-4 w-4 text-muted-foreground" />
          <h2 className="font-bold text-foreground">سجل التعدين</h2>
        </div>
        {!status?.history?.length ? (
          <Card className="glass-card">
            <CardContent className="p-6 text-center">
              <Pickaxe className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">لا يوجد سجل بعد · ابدأ التعدين!</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {status.history.map((h, i) => {
              const plan = plans.find(p => p.id === h.plan)
              const v = PLAN_VISUALS[h.plan] ?? PLAN_VISUALS.basic
              return (
                <Card key={i} className="glass-card">
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-lg flex-shrink-0", plan?.color ?? "from-slate-600 to-slate-700")}>
                      {plan?.icon ?? "⛏️"}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">{plan?.name ?? h.plan}</p>
                      <p className="text-xs text-muted-foreground">{timeAgo(h.claimed_at)}</p>
                    </div>
                    <p className="font-bold text-green-400">+${h.amount.toFixed(4)}</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Referral Boost ── */}
      <Card className="glass-card border-blue-500/20 bg-blue-500/5">
        <CardContent className="p-4 flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-2xl flex-shrink-0">
            <Users className="h-6 w-6 text-blue-400" />
          </div>
          <div className="flex-1">
            <p className="font-bold text-foreground">دعوة الأصدقاء</p>
            <p className="text-xs text-muted-foreground mt-0.5">احصل على مكافأة إضافية عند دعوة أصدقائك للتعدين</p>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />
        </CardContent>
      </Card>

      {/* ── VIP Upgrade Banner ── */}
      {vipLevel < 5 && (
        <Card className="glass-card border-purple-500/30 overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-600/10 to-pink-600/10" />
          <CardContent className="p-4 relative">
            <div className="flex items-center gap-3">
              <div className="text-3xl">👑</div>
              <div className="flex-1">
                <p className="font-bold text-foreground">ترقّ إلى {VIP_NAMES[vipLevel + 1]}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  رفع VIP = أرباح تعدين أعلى حتى <span className="text-purple-400 font-semibold">10%/يوم</span>
                </p>
              </div>
              <Button size="sm" className="bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0 flex-shrink-0">
                ترقية <TrendingUp className="ml-1 h-3 w-3" />
              </Button>
            </div>
            <div className="mt-3 flex gap-1">
              {[0,1,2,3,4,5].map(v => (
                <div key={v} className={cn("flex-1 h-1.5 rounded-full", v <= vipLevel ? "bg-purple-400" : "bg-white/10")} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
