"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import {
  Play, CheckCircle2, ExternalLink, Gift, X, WifiOff, RefreshCw,
  Pickaxe, Zap, Lock, Clock, TrendingUp, History, Users, Crown,
  ChevronRight, Sparkles
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { useUser } from "@/context/user-context"

// ─── Shared types ────────────────────────────────────────────────────────────

interface AdNetwork { networkId: string; fields: Record<string, string> }

// ─── Mining types ────────────────────────────────────────────────────────────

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
  rates: MiningRates; plans: MiningPlan[]
  isActive: boolean; isReady: boolean
  progress: number; remainingMs: number; totalEarned: number
  history: HistoryItem[]
}

// ─── Mining constants ─────────────────────────────────────────────────────────

const PLAN_VISUALS: Record<string, { bg: string; border: string; glow: string; particle: string }> = {
  basic:    { bg: "from-slate-700 to-slate-800",  border: "border-slate-500/50",  glow: "0 0 20px rgba(100,116,139,.4)", particle: "#94a3b8" },
  silver:   { bg: "from-blue-700 to-slate-700",   border: "border-blue-400/50",   glow: "0 0 20px rgba(96,165,250,.4)",  particle: "#60a5fa" },
  gold:     { bg: "from-yellow-600 to-amber-700", border: "border-yellow-400/60", glow: "0 0 20px rgba(251,191,36,.5)", particle: "#fbbf24" },
  diamond:  { bg: "from-cyan-600 to-blue-700",    border: "border-cyan-400/60",   glow: "0 0 20px rgba(34,211,238,.5)", particle: "#22d3ee" },
  ultimate: { bg: "from-purple-600 to-pink-700",  border: "border-purple-400/60", glow: "0 0 25px rgba(168,85,247,.6)", particle: "#a855f7" },
}
const VIP_NAMES = ["VIP 0","VIP 1","VIP 2","VIP 3","VIP 4","VIP 5"]
const DURATION_MS = 8 * 60 * 60 * 1000

function formatMs(ms: number) {
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`
}
function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const h = Math.floor(diff / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  return h > 0 ? `${h}h ago` : `${m}m ago`
}

// ─── Floating coins ───────────────────────────────────────────────────────────

function FloatingCoins({ active, color }: { active: boolean; color: string }) {
  if (!active) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="absolute text-base animate-bounce"
          style={{ left:`${15+i*13}%`, bottom:"10%", animationDelay:`${i*0.3}s`,
            animationDuration:`${1.5+i*0.2}s`, color, opacity:0.7 }}>$</div>
      ))}
    </div>
  )
}

// ─── Mining Plan Card ─────────────────────────────────────────────────────────

function PlanCard({ plan, dailyRate, vipLevel, isSelected, isActivePlan, onSelect }: {
  plan: MiningPlan; dailyRate: number; vipLevel: number
  isSelected: boolean; isActivePlan: boolean; onSelect: () => void
}) {
  const locked = vipLevel < plan.vipRequired
  const v = PLAN_VISUALS[plan.id] ?? PLAN_VISUALS.basic
  return (
    <button onClick={onSelect} disabled={locked}
      className={cn("relative w-full rounded-2xl border p-4 text-left transition-all duration-300 bg-gradient-to-br",
        v.bg, v.border, locked ? "opacity-50 cursor-not-allowed" : "hover:scale-[1.02] active:scale-[0.98]",
        isSelected && !locked && "ring-2 ring-white/40 scale-[1.02]")}
      style={{ boxShadow: isSelected && !locked ? v.glow : undefined }}>
      {locked && (
        <div className="absolute inset-0 rounded-2xl bg-black/40 flex items-center justify-center gap-2 z-10">
          <Lock className="h-4 w-4 text-white/70" />
          <span className="text-xs font-semibold text-white/70">يتطلب {VIP_NAMES[plan.vipRequired]}</span>
        </div>
      )}
      {isActivePlan && (
        <div className="absolute top-2 right-2 z-10">
          <span className="flex items-center gap-1 rounded-full bg-green-500/20 border border-green-400/40 px-2 py-0.5 text-[10px] font-semibold text-green-300">
            <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse inline-block" />نشط
          </span>
        </div>
      )}
      <div className="flex items-start gap-3">
        <div className="text-3xl">{plan.icon}</div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-white text-sm truncate">{plan.name}</p>
          <p className="text-xs text-white/60 mt-0.5">{plan.vipRequired === 0 ? "متاح للجميع" : `يتطلب ${VIP_NAMES[plan.vipRequired]}+`}</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-lg font-black text-white">{dailyRate}%</span>
            <span className="text-xs text-white/60">يومياً</span>
          </div>
        </div>
      </div>
      <div className="mt-3 h-1 w-full rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full bg-white/60" style={{ width:`${Math.min((dailyRate/10)*100,100)}%` }} />
      </div>
    </button>
  )
}

// ─── Active Mining Widget ─────────────────────────────────────────────────────

function ActiveMiningWidget({ plan, progress, remainingMs, isReady, onClaim, claiming }: {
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
            <p className="text-xs text-muted-foreground">{isReady ? "جاهز للحصاد! 🎉" : "التعدين جارٍ..."}</p>
          </div>
          {isReady && <Sparkles className="ml-auto h-5 w-5 text-yellow-400 animate-spin" style={{ animationDuration:"2s" }} />}
        </div>
        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>التقدم</span><span>{Math.round(progress)}%</span>
          </div>
          <div className="relative h-3 w-full rounded-full bg-secondary overflow-hidden">
            <div className={cn("h-full rounded-full transition-all duration-1000 bg-gradient-to-r", plan?.color ?? "from-slate-500 to-slate-400")}
              style={{ width:`${progress}%` }} />
          </div>
        </div>
        {!isReady ? (
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" /><span>المتبقي</span>
            </div>
            <span className="text-xl font-black text-foreground tabular-nums tracking-wider">{formatMs(remainingMs)}</span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 mb-4 py-2 rounded-xl bg-green-500/10 border border-green-500/20">
            <CheckCircle2 className="h-5 w-5 text-green-400" />
            <span className="font-semibold text-green-300">التعدين اكتمل — احصد الآن!</span>
          </div>
        )}
        <Button onClick={onClaim} disabled={!isReady || claiming}
          className={cn("w-full h-12 font-bold text-base", isReady
            ? "bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white shadow-lg shadow-green-500/30"
            : "bg-secondary text-muted-foreground cursor-not-allowed")}>
          {claiming ? "جارٍ الحصاد..." : isReady ? "🎁 احصد المكافأة" : "في انتظار الاكتمال..."}
        </Button>
      </CardContent>
    </Card>
  )
}

// ─── Spin constants ───────────────────────────────────────────────────────────

const wheelPrizes = ["$0.10","$0.50","$1.00","$0.25","$5.00","$0.05","$10.00","$0.15"]

// ─── Ad slot constants ────────────────────────────────────────────────────────

const SLOTS_PER_BATCH = 5
const SLOT_STYLES = [
  { gradient:"from-blue-600 to-purple-700",   label:"إعلان حصري" },
  { gradient:"from-emerald-600 to-teal-700",  label:"فيديو مدفوع" },
  { gradient:"from-orange-600 to-red-700",    label:"إعلان مميز" },
  { gradient:"from-pink-600 to-rose-700",     label:"فيديو حصري" },
  { gradient:"from-violet-600 to-indigo-700", label:"إعلان رقمي" },
]

function useMonetagRewarded(zoneId: string | null) {
  const injected = useRef(false)
  const showAd = useCallback((onComplete: () => void, fallbackSeconds = 30) => {
    if (!zoneId) { setTimeout(onComplete, fallbackSeconds * 1000); return }
    if (!injected.current) {
      const s = document.createElement("script")
      s.src = `https://vignette.top/tag.min.js?z=${zoneId}`
      s.async = true
      document.head.appendChild(s)
      injected.current = true
    }
    const fallback = setTimeout(onComplete, fallbackSeconds * 1000)
    const handler = (evt: MessageEvent) => {
      if (evt.data==="rewarded"||evt.data?.type==="rewarded"||evt.data?.event==="rewardedAdCompleted"||evt.data?.action==="reward") {
        clearTimeout(fallback); window.removeEventListener("message", handler); onComplete()
      }
    }
    window.addEventListener("message", handler)
    return () => { clearTimeout(fallback); window.removeEventListener("message", handler) }
  }, [zoneId])
  return { showAd }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EARN SCREEN
// ═══════════════════════════════════════════════════════════════════════════════

export function EarnScreen() {
  const { user, wallet, telegramId, authHeaders, refreshWallet } = useUser()

  // ── Ad Videos state ──
  const [adConfig, setAdConfig] = useState<AdNetwork[]>([])
  const [configLoading, setConfigLoading] = useState(true)
  const [watchedSlots, setWatchedSlots] = useState<Set<number>>(new Set())
  const [activeSlot, setActiveSlot] = useState<number | null>(null)
  const [allDone, setAllDone] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [adTimeRemaining, setAdTimeRemaining] = useState(30)
  const [adRunning, setAdRunning] = useState(false)
  const [showAdReward, setShowAdReward] = useState(false)
  const adTimerRef = useRef<NodeJS.Timeout | null>(null)
  const adCleanupRef = useRef<(() => void) | null>(null)
  const rewardPerSlot = 0.05

  // ── Mining state ──
  const [miningStatus, setMiningStatus] = useState<MiningStatus | null>(null)
  const [miningLoading, setMiningLoading] = useState(true)
  const [selectedPlan, setSelectedPlan] = useState("basic")
  const [starting, setStarting] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [claimResult, setClaimResult] = useState<number | null>(null)
  const [showClaimAnim, setShowClaimAnim] = useState(false)
  const [liveRemaining, setLiveRemaining] = useState(0)
  const [liveProgress, setLiveProgress] = useState(0)
  const miningIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // ── Spin state ──
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [spinsRemaining, setSpinsRemaining] = useState<number | null>(null)
  const [wonPrize, setWonPrize] = useState<string | null>(null)
  const [showPrizeDialog, setShowPrizeDialog] = useState(false)

  const vipLevel = user?.vip_level ?? 0
  const balance  = wallet?.balance ?? 0

  // ── Monetag ──
  const primaryNetwork = adConfig[0] ?? null
  const monetagZone = primaryNetwork?.networkId === "monetag"
    ? (primaryNetwork.fields.rewardedZoneId ?? primaryNetwork.fields.interstitialZoneId ?? null)
    : null
  const { showAd: showMonetagAd } = useMonetagRewarded(monetagZone)

  // ── Fetch ad config ──
  const fetchAdConfig = useCallback(async () => {
    setConfigLoading(true)
    try {
      const res = await fetch("/api/earn/ad-config")
      const data = await res.json()
      if (data.activeNetworks) setAdConfig(data.activeNetworks)
    } catch {}
    setConfigLoading(false)
  }, [])

  // ── Fetch real spin count ──
  const fetchSpinCount = useCallback(async () => {
    if (!telegramId) { setSpinsRemaining(3); return }
    try {
      const res = await fetch("/api/rewards/spin", { headers: authHeaders })
      const data = await res.json()
      setSpinsRemaining(data.spinsRemaining ?? 3)
    } catch { setSpinsRemaining(3) }
  }, [telegramId, authHeaders])

  useEffect(() => { fetchAdConfig() }, [fetchAdConfig])
  useEffect(() => { fetchSpinCount() }, [fetchSpinCount])
  useEffect(() => { if (watchedSlots.size >= SLOTS_PER_BATCH) setAllDone(true) }, [watchedSlots])

  // ── Ad timer ──
  useEffect(() => {
    if (!adRunning) return
    if (adTimeRemaining <= 0) { handleAdComplete(); return }
    adTimerRef.current = setInterval(() => setAdTimeRemaining(p => p - 1), 1000)
    return () => { if (adTimerRef.current) clearInterval(adTimerRef.current) }
  }, [adRunning, adTimeRemaining])

  const handleAdComplete = useCallback(() => {
    if (adTimerRef.current) clearInterval(adTimerRef.current)
    if (adCleanupRef.current) adCleanupRef.current()
    setAdRunning(false); setShowAdReward(true)
    if (activeSlot !== null) setWatchedSlots(prev => new Set([...prev, activeSlot]))
    refreshWallet()
    setTimeout(() => { setShowAdReward(false); setDialogOpen(false); setActiveSlot(null) }, 2500)
  }, [activeSlot, refreshWallet])

  const handleWatchSlot = (i: number) => {
    if (!primaryNetwork || watchedSlots.has(i)) return
    setActiveSlot(i); setAdTimeRemaining(30); setAdRunning(true); setShowAdReward(false); setDialogOpen(true)
    if (primaryNetwork.networkId === "monetag" && monetagZone) {
      const cleanup = showMonetagAd(handleAdComplete, 30)
      if (cleanup) adCleanupRef.current = cleanup
    }
  }

  const handleCloseAdDialog = () => {
    if (adTimerRef.current) clearInterval(adTimerRef.current)
    if (adCleanupRef.current) adCleanupRef.current()
    setAdRunning(false); setDialogOpen(false); setActiveSlot(null); setShowAdReward(false)
  }

  // ── Fetch mining status ──
  const fetchMining = useCallback(async () => {
    if (!telegramId) { setMiningLoading(false); return }
    try {
      const res = await fetch("/api/mining", { headers: authHeaders })
      const data = await res.json()
      setMiningStatus(data)
      setLiveRemaining(data.remainingMs)
      setLiveProgress(data.progress)
      if (data.state?.plan) setSelectedPlan(data.state.plan)
    } catch {}
    setMiningLoading(false)
  }, [telegramId, authHeaders])

  useEffect(() => { fetchMining() }, [fetchMining])

  // ── Mining live countdown ──
  useEffect(() => {
    if (!miningStatus?.isActive || miningStatus.isReady) {
      if (miningIntervalRef.current) clearInterval(miningIntervalRef.current); return
    }
    miningIntervalRef.current = setInterval(() => {
      setLiveRemaining(p => {
        const next = Math.max(p - 1000, 0)
        setLiveProgress(Math.min(((DURATION_MS - next) / DURATION_MS) * 100, 100))
        if (next === 0) fetchMining()
        return next
      })
    }, 1000)
    return () => { if (miningIntervalRef.current) clearInterval(miningIntervalRef.current) }
  }, [miningStatus?.isActive, miningStatus?.isReady, fetchMining])

  const handleStartMining = async () => {
    if (!telegramId || starting) return
    setStarting(true)
    try {
      const res = await fetch("/api/mining", {
        method: "POST", headers: authHeaders as HeadersInit,
        body: JSON.stringify({ action: "start", plan: selectedPlan }),
      })
      const data = await res.json()
      if (data.success) await fetchMining()
      else if (data.error === "vip_required") alert(`هذه الخطة تتطلب VIP ${data.required}`)
    } catch {}
    setStarting(false)
  }

  const handleClaimMining = async () => {
    if (!telegramId || claiming) return
    setClaiming(true)
    try {
      const res = await fetch("/api/mining", {
        method: "POST", headers: authHeaders as HeadersInit,
        body: JSON.stringify({ action: "claim" }),
      })
      const data = await res.json()
      if (data.success) {
        setClaimResult(data.earned); setShowClaimAnim(true)
        await fetchMining(); await refreshWallet()
        setTimeout(() => setShowClaimAnim(false), 3000)
      }
    } catch {}
    setClaiming(false)
  }

  const plans: MiningPlan[] = miningStatus?.plans ?? []
  const rates  = miningStatus?.rates ?? { basic:1, silver:2, gold:3.5, diamond:5, ultimate_4:7, ultimate_5:10 }
  const activePlan = plans.find(p => p.id === (miningStatus?.state?.plan || selectedPlan))
  const selPlan    = plans.find(p => p.id === selectedPlan)

  const getDailyRate = (plan: MiningPlan | undefined) => {
    if (!plan) return 0
    const key = (plan.id === "ultimate" && vipLevel >= 5) ? "ultimate_5" : plan.rateKey
    return rates[key as keyof MiningRates] ?? 0
  }

  const isActiveAndNotReady = miningStatus?.isActive && !miningStatus?.isReady

  // ── Spin ──
  // Calculate exact rotation to land pointer on the CENTER of the winning segment
  const spinToIndex = useCallback((idx: number) => {
    // Each segment is 45°. Segment i center is at (i * 45 + 22.5)° from 12 o'clock.
    // We need: (finalRotation) % 360 === (idx * 45 + 22.5)
    const targetAngle = idx * 45 + 22.5
    setRotation(prev => {
      const currentAngle = prev % 360
      let delta = targetAngle - currentAngle
      if (delta < 0) delta += 360
      // Add 5 full rotations (1800°) so the spin feels satisfying, then land exactly on target
      return prev + 1800 + delta
    })
  }, [])

  const handleSpin = async () => {
    const currentSpins = spinsRemaining ?? 0
    if (spinning || currentSpins <= 0) return
    setSpinning(true)
    try {
      const res = await fetch("/api/rewards/spin", { method:"POST", headers: authHeaders as HeadersInit })
      const data = await res.json()
      if (data.success) {
        const idx: number = data.prizeIndex ?? Math.floor(Math.random() * 8)
        spinToIndex(idx)
        setSpinsRemaining(data.spinsRemaining ?? currentSpins - 1)
        setTimeout(() => {
          setSpinning(false)
          // Prize label from wheel array at the exact index
          setWonPrize(wheelPrizes[idx] ?? `$${Number(data.prize).toFixed(2)}`)
          setShowPrizeDialog(true)
          refreshWallet()
        }, 4000)
        return
      } else if (data.error === "No spins remaining today") {
        setSpinsRemaining(0)
        setSpinning(false)
        return
      }
    } catch {}
    // Offline fallback
    const idx = Math.floor(Math.random() * 8)
    spinToIndex(idx)
    setSpinsRemaining(p => Math.max(0, (p ?? 1) - 1))
    setTimeout(() => { setSpinning(false); setWonPrize(wheelPrizes[idx]); setShowPrizeDialog(true) }, 4000)
  }

  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="flex flex-col gap-4 p-4 safe-area-top">
      <h1 className="text-2xl font-bold text-foreground">Earn Rewards</h1>

      <Tabs defaultValue="videos" className="w-full">
        <TabsList className="grid w-full grid-cols-3 bg-secondary/50">
          <TabsTrigger value="videos">Videos</TabsTrigger>
          <TabsTrigger value="mining">Mining</TabsTrigger>
          <TabsTrigger value="spin">Spin</TabsTrigger>
        </TabsList>

        {/* ════════════════ VIDEOS TAB ════════════════ */}
        <TabsContent value="videos" className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">شاهد إعلانات الشركات واكسب USDT</p>
            <Badge variant="outline" className="border-primary text-primary">{watchedSlots.size}/{SLOTS_PER_BATCH} اليوم</Badge>
          </div>

          {!configLoading && !primaryNetwork && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-muted/40 text-muted-foreground border border-border">
              <WifiOff className="h-3.5 w-3.5" /><span>الإعلانات غير متاحة حالياً · حاول لاحقاً</span>
            </div>
          )}

          {allDone && (
            <Card className="glass-card border-green-500/30 bg-green-500/10">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-400 flex-shrink-0" />
                  <p className="text-sm font-medium text-green-300">أنهيت جميع إعلانات اليوم! 🎉</p>
                </div>
                <Button size="sm" className="primary-gradient flex-shrink-0" onClick={() => { setWatchedSlots(new Set()); setAllDone(false) }}>
                  <RefreshCw className="h-4 w-4 mr-1" /> تجديد
                </Button>
              </CardContent>
            </Card>
          )}

          {configLoading
            ? Array.from({ length: SLOTS_PER_BATCH }).map((_, i) => (
                <Card key={i} className="glass-card"><CardContent className="p-0"><div className="flex gap-3"><Skeleton className="h-24 w-32 flex-shrink-0 rounded-none" /><div className="flex-1 py-3 pr-3 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-8 w-28 mt-2" /></div></div></CardContent></Card>
              ))
            : Array.from({ length: SLOTS_PER_BATCH }).map((_, i) => {
                const style = SLOT_STYLES[i % SLOT_STYLES.length]
                const isWatched = watchedSlots.has(i)
                const isWatching = activeSlot === i && adRunning
                return (
                  <Card key={i} className={cn("glass-card overflow-hidden transition-opacity", isWatched && "opacity-55")}>
                    <CardContent className="p-0">
                      <div className="flex gap-3">
                        <div className={cn("relative h-24 w-32 flex-shrink-0 bg-gradient-to-br", style.gradient)}>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <Play className="h-10 w-10 text-white/80" fill="white" />
                          </div>
                          {isWatched && <div className="absolute inset-0 bg-black/40 flex items-center justify-center"><CheckCircle2 className="h-9 w-9 text-green-400" /></div>}
                          <div className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">0:30</div>
                        </div>
                        <div className="flex flex-1 flex-col justify-between py-2 pr-3">
                          <div>
                            <h3 className="font-medium text-foreground">{style.label}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">شاهد الفيديو واكسب USDT</p>
                            <p className="mt-1 text-sm font-semibold text-primary">+${rewardPerSlot.toFixed(2)} USDT</p>
                          </div>
                          <Button size="sm"
                            className={cn("w-fit", isWatched ? "bg-green-600 hover:bg-green-600 cursor-default" : primaryNetwork ? "primary-gradient" : "bg-muted text-muted-foreground cursor-not-allowed")}
                            disabled={isWatched || isWatching || !primaryNetwork}
                            onClick={() => handleWatchSlot(i)}>
                            {isWatched ? "تمت المشاهدة" : isWatching ? "جارٍ التشغيل..." : "شاهد الآن"}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
          }

          <Card className="glass-card">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-muted-foreground">تقدم اليوم</span>
                <span className="text-sm font-medium text-foreground">{watchedSlots.size}/{SLOTS_PER_BATCH}</span>
              </div>
              <Progress value={(watchedSlots.size / SLOTS_PER_BATCH) * 100} className="h-2" />
              <p className="mt-2 text-xs text-muted-foreground">
                أكمل {SLOTS_PER_BATCH} إعلانات يومياً لتكسب +${(rewardPerSlot * SLOTS_PER_BATCH).toFixed(2)} USDT
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ════════════════ MINING TAB ════════════════ */}
        <TabsContent value="mining" className="mt-4 space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-foreground flex items-center gap-2">
                <span>⛏️</span> Mining
              </h2>
              <p className="text-xs text-muted-foreground">عدّن USDT وكسب كل 8 ساعات</p>
            </div>
            <div className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold",
              vipLevel===0?"border-gray-500/40 text-gray-400 bg-gray-500/10":
              vipLevel===1?"border-blue-400/40 text-blue-400 bg-blue-400/10":
              vipLevel===2?"border-yellow-400/40 text-yellow-400 bg-yellow-400/10":
              vipLevel===3?"border-cyan-400/40 text-cyan-400 bg-cyan-400/10":
              vipLevel===4?"border-purple-400/40 text-purple-400 bg-purple-400/10":
              "border-pink-400/40 text-pink-400 bg-pink-400/10")}>
              <Crown className="h-3 w-3" />{VIP_NAMES[vipLevel]??`VIP ${vipLevel}`}
            </div>
          </div>

          {/* Balance + stats card */}
          <Card className="glass-card border-primary/20 overflow-hidden relative">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-purple-600/10" />
            <CardContent className="p-4 relative">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">رصيدك الحالي</p>
                  <p className="text-2xl font-black text-foreground">${balance.toFixed(2)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground mb-1">إجمالي ربح التعدين</p>
                  <p className="text-base font-bold text-primary">${(miningStatus?.totalEarned??0).toFixed(3)}</p>
                  <p className="text-xs text-green-400">+${((balance*(getDailyRate(activePlan??selPlan))/100)*(8/24)).toFixed(4)}/8h</p>
                </div>
              </div>
              <div className="mt-3 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label:"نسبة يومية", value:`${getDailyRate(activePlan??selPlan)}%` },
                  { label:"ربح 8h",     value:`$${((balance*(getDailyRate(activePlan??selPlan))/100)*(8/24)).toFixed(4)}` },
                  { label:"السجل",      value:`${miningStatus?.history?.length??0} مرة` },
                ].map(s=>(
                  <div key={s.label} className="text-center">
                    <p className="text-sm font-bold text-foreground">{s.value}</p>
                    <p className="text-[10px] text-muted-foreground">{s.label}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Claim animation */}
          {showClaimAnim && claimResult!==null && (
            <Card className="glass-card border-green-500/40 bg-green-500/10 animate-in zoom-in duration-300">
              <CardContent className="p-4 flex flex-col items-center text-center">
                <div className="text-4xl mb-2">🎉</div>
                <p className="font-bold text-green-300">تم الحصاد!</p>
                <p className="text-2xl font-black text-green-400 mt-1">+${claimResult.toFixed(4)} USDT</p>
              </CardContent>
            </Card>
          )}

          {/* Guest notice */}
          {!telegramId && (
            <Card className="glass-card border-yellow-500/30 bg-yellow-500/10">
              <CardContent className="p-4 flex items-center gap-3">
                <span className="text-2xl">⚠️</span>
                <div>
                  <p className="font-bold text-yellow-300 text-sm">افتح التطبيق من Telegram</p>
                  <p className="text-xs text-muted-foreground mt-0.5">يجب تسجيل الدخول عبر Telegram لبدء التعدين</p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Active mining widget */}
          {miningStatus?.isActive && (
            <ActiveMiningWidget
              plan={activePlan} progress={liveProgress} remainingMs={liveRemaining}
              isReady={miningStatus.isReady || liveRemaining===0}
              onClaim={handleClaimMining} claiming={claiming}
            />
          )}

          {/* Plan cards */}
          {miningLoading
            ? <div className="grid grid-cols-2 gap-3">{Array.from({length:5}).map((_,i)=><Skeleton key={i} className="h-36 rounded-2xl"/>)}</div>
            : (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-foreground text-sm">خطط التعدين</h3>
                  <Badge variant="outline" className="border-primary/40 text-primary text-[10px]">
                    {plans.filter(p=>vipLevel>=p.vipRequired).length}/{plans.length} متاحة
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {plans.map(plan=>(
                    <PlanCard key={plan.id} plan={plan} dailyRate={getDailyRate(plan)} vipLevel={vipLevel}
                      isSelected={selectedPlan===plan.id}
                      isActivePlan={miningStatus?.isActive===true && miningStatus.state?.plan===plan.id}
                      onSelect={()=>{ if(vipLevel>=plan.vipRequired) setSelectedPlan(plan.id) }} />
                  ))}
                </div>
              </div>
            )
          }

          {/* Start button */}
          {!isActiveAndNotReady && (
            <Button onClick={handleStartMining}
              disabled={starting || isActiveAndNotReady || !telegramId}
              className={cn("h-14 w-full text-lg font-black rounded-2xl",
                "bg-gradient-to-r from-primary via-purple-600 to-primary",
                "hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/30",
                "disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100")}>
              {starting
                ? <span className="flex items-center gap-2"><Pickaxe className="h-5 w-5 animate-bounce"/>جارٍ التشغيل...</span>
                : <span className="flex items-center gap-2"><Zap className="h-5 w-5"/>ابدأ التعدين — {selPlan?.name??"Basic"}</span>}
            </Button>
          )}

          {/* Mining history */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <History className="h-4 w-4 text-muted-foreground"/>
              <h3 className="font-bold text-foreground text-sm">سجل التعدين</h3>
            </div>
            {!miningStatus?.history?.length
              ? <Card className="glass-card"><CardContent className="p-6 text-center"><Pickaxe className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2"/><p className="text-sm text-muted-foreground">لا يوجد سجل · ابدأ التعدين!</p></CardContent></Card>
              : <div className="space-y-2">
                  {miningStatus.history.map((h,i)=>{
                    const p=plans.find(pl=>pl.id===h.plan)
                    return(
                      <Card key={i} className="glass-card">
                        <CardContent className="p-3 flex items-center gap-3">
                          <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-lg flex-shrink-0", p?.color??"from-slate-600 to-slate-700")}>{p?.icon??"⛏️"}</div>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">{p?.name??h.plan}</p>
                            <p className="text-xs text-muted-foreground">{timeAgo(h.claimed_at)}</p>
                          </div>
                          <p className="font-bold text-green-400">+${h.amount.toFixed(4)}</p>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
            }
          </div>

          {/* Referral boost */}
          <Card className="glass-card border-blue-500/20 bg-blue-500/5">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/20 flex-shrink-0">
                <Users className="h-5 w-5 text-blue-400"/>
              </div>
              <div className="flex-1">
                <p className="font-bold text-foreground text-sm">دعوة الأصدقاء</p>
                <p className="text-xs text-muted-foreground">احصل على مكافأة إضافية عند دعوة أصدقائك</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0"/>
            </CardContent>
          </Card>

          {/* VIP upgrade banner */}
          {vipLevel < 5 && (
            <Card className="glass-card border-purple-500/30 overflow-hidden relative">
              <div className="absolute inset-0 bg-gradient-to-br from-purple-600/10 to-pink-600/10"/>
              <CardContent className="p-4 relative">
                <div className="flex items-center gap-3">
                  <div className="text-2xl">👑</div>
                  <div className="flex-1">
                    <p className="font-bold text-foreground text-sm">ترقّ إلى {VIP_NAMES[vipLevel+1]}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">أرباح تعدين أعلى حتى <span className="text-purple-400 font-semibold">10%/يوم</span></p>
                  </div>
                  <Button size="sm" className="bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0 flex-shrink-0">
                    ترقية <TrendingUp className="ml-1 h-3 w-3"/>
                  </Button>
                </div>
                <div className="mt-3 flex gap-1">
                  {[0,1,2,3,4,5].map(v=>(
                    <div key={v} className={cn("flex-1 h-1.5 rounded-full", v<=vipLevel?"bg-purple-400":"bg-white/10")}/>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ════════════════ SPIN TAB ════════════════ */}
        <TabsContent value="spin" className="mt-4">
          <Card className="glass-card overflow-hidden">
            <CardContent className="flex flex-col items-center p-6">
              <h2 className="text-xl font-bold text-foreground mb-2">Lucky Wheel</h2>
              <p className="text-sm text-muted-foreground mb-6">Spin to win up to $10 USDT!</p>
              <div className="relative mb-6">
                <div className="absolute -inset-3 rounded-full bg-gradient-to-r from-amber-500/30 via-yellow-400/20 to-amber-500/30 blur-xl animate-pulse"/>
                <div className="absolute -inset-4 rounded-full border-4 border-amber-400/50"
                  style={{ boxShadow:"0 0 20px rgba(251,191,36,.4),inset 0 0 20px rgba(251,191,36,.1)" }}>
                  {Array.from({length:16}).map((_,i)=>(
                    <div key={i} className={cn("absolute w-2.5 h-2.5 rounded-full",
                      spinning?i%2===0?"bg-yellow-300 shadow-[0_0_8px_rgba(253,224,71,.9)]":"bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,.9)]":"bg-yellow-400 shadow-[0_0_6px_rgba(250,204,21,.8)]")}
                      style={{ left:"50%", top:"50%", transform:`rotate(${i*22.5}deg) translateY(-140px) translateX(-50%)` }}/>
                  ))}
                </div>
                <div className="relative h-64 w-64 rounded-full transition-transform ease-out"
                  style={{ transform:`rotate(${rotation}deg)`, transitionDuration:spinning?"4000ms":"0ms",
                    transitionTimingFunction:"cubic-bezier(.17,.67,.12,.99)",
                    boxShadow:"0 0 0 6px #1a1a2e,0 0 0 8px rgba(251,191,36,.6),0 0 30px rgba(251,191,36,.3),inset 0 0 30px rgba(0,0,0,.3)" }}>
                  <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full">
                    {wheelPrizes.map((prize,i)=>{
                      const colors=[{bg:"#f43f5e",text:"#fff"},{bg:"#1e1e32",text:"#fbbf24"},{bg:"#10b981",text:"#fff"},{bg:"#1e1e32",text:"#fbbf24"},{bg:"#f59e0b",text:"#fff"},{bg:"#1e1e32",text:"#fbbf24"},{bg:"#8b5cf6",text:"#fff"},{bg:"#1e1e32",text:"#fbbf24"}]
                      const a=i*45,s=(a-90)*Math.PI/180,e=(a+45-90)*Math.PI/180
                      const x1=100+100*Math.cos(s),y1=100+100*Math.sin(s),x2=100+100*Math.cos(e),y2=100+100*Math.sin(e)
                      const ta=a+22.5,tx=100+65*Math.cos((ta-90)*Math.PI/180),ty=100+65*Math.sin((ta-90)*Math.PI/180)
                      return(<g key={i}><path d={`M100,100 L${x1},${y1} A100,100 0 0,1 ${x2},${y2} Z`} fill={colors[i].bg} stroke="#2a2a4a" strokeWidth="1"/><text x={tx} y={ty} fill={colors[i].text} fontSize="12" fontWeight="bold" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ta},${tx},${ty})`}>{prize}</text></g>)
                    })}
                  </svg>
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600 flex items-center justify-center" style={{ boxShadow:"0 4px 15px rgba(251,191,36,.5)" }}>
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-yellow-300 to-amber-500 flex items-center justify-center">
                      <span className="text-amber-900 font-bold text-xs">SPIN</span>
                    </div>
                  </div>
                </div>
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-20">
                  <div className="w-0 h-0" style={{ borderLeft:"14px solid transparent", borderRight:"14px solid transparent", borderTop:"28px solid #fbbf24", filter:"drop-shadow(0 2px 4px rgba(0,0,0,.4))" }}/>
                </div>
              </div>
              <div className="flex items-center gap-2 mb-4">
                <Gift className="h-5 w-5 text-amber-400"/>
                <span className="text-sm text-muted-foreground">
                  {spinsRemaining === null ? "جارٍ التحميل..." : `${spinsRemaining} spins remaining today`}
                </span>
              </div>
              <Button onClick={handleSpin} disabled={spinning || (spinsRemaining ?? 0) <= 0 || spinsRemaining === null}
                className="h-12 w-full text-lg font-semibold bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 hover:from-amber-600 hover:via-yellow-600 hover:to-amber-600 text-amber-950 shadow-lg shadow-amber-500/30">
                {spinning ? "Spinning..." : spinsRemaining === null ? "Loading..." : (spinsRemaining ?? 0) <= 0 ? "No Spins Left" : "Spin Now"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── Ad Player Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={open => !open && handleCloseAdDialog()}>
        <DialogContent className="glass-card border-primary/20 p-0 max-w-sm overflow-hidden">
          <DialogHeader className="sr-only"><DialogTitle>مشاهدة الإعلان</DialogTitle><DialogDescription>شاهد لتربح</DialogDescription></DialogHeader>
          {showAdReward ? (
            <div className="flex flex-col items-center justify-center py-12 px-6 bg-gradient-to-b from-green-900/50 to-background">
              <div className="h-20 w-20 rounded-full bg-green-500/20 flex items-center justify-center mb-4 animate-in zoom-in duration-300">
                <CheckCircle2 className="h-12 w-12 text-green-400"/>
              </div>
              <p className="text-2xl font-bold text-white mb-1">تم ربح المكافأة!</p>
              <p className="text-3xl font-bold text-green-400">+${rewardPerSlot.toFixed(2)} USDT</p>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-blue-700 to-purple-700">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                  <Play className="h-5 w-5 text-white" fill="white"/>
                </div>
                <div>
                  <p className="font-semibold text-white">فيديو مدفوع</p>
                  <p className="text-xs text-white/70">شاهد حتى النهاية لتكسب مكافأتك</p>
                </div>
                <button onClick={handleCloseAdDialog} className="ml-auto p-1.5 rounded-full bg-black/30 hover:bg-black/50">
                  <X className="h-4 w-4 text-white"/>
                </button>
              </div>
              <div className="flex flex-col items-center justify-center py-8 px-6 gap-4">
                <div className="relative">
                  <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
                    <Play className="h-10 w-10 text-primary" fill="currentColor"/>
                  </div>
                  <div className="absolute inset-0 rounded-full border-4 border-primary/30 animate-ping"/>
                </div>
                <p className="text-center text-sm text-muted-foreground">الإعلان يعمل في الخلفية...</p>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-4xl font-bold text-primary tabular-nums">
                    {Math.floor(adTimeRemaining/60)}:{String(adTimeRemaining%60).padStart(2,"0")}
                  </span>
                  <span className="text-xs text-muted-foreground">متبقية للمكافأة</span>
                </div>
                <Progress value={((30-adTimeRemaining)/30)*100} className="h-2 w-full"/>
                <p className="text-xs text-muted-foreground text-center">
                  ستحصل على <span className="text-primary font-semibold">+${rewardPerSlot.toFixed(2)} USDT</span> عند انتهاء العداد
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Prize Dialog ── */}
      <Dialog open={showPrizeDialog} onOpenChange={setShowPrizeDialog}>
        <DialogContent className="glass-card border-primary/20 text-center">
          <DialogHeader className="sr-only"><DialogTitle>Prize</DialogTitle><DialogDescription>You won</DialogDescription></DialogHeader>
          <div className="flex flex-col items-center py-6">
            <div className="h-20 w-20 rounded-full bg-green-500/20 flex items-center justify-center mb-4 animate-bounce">
              <Gift className="h-12 w-12 text-green-400"/>
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Congratulations!</h2>
            <p className="text-4xl font-bold text-green-400 mb-2">{wonPrize}</p>
            <p className="text-sm text-muted-foreground">has been added to your balance</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
