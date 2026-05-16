"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Play, CheckCircle2, ExternalLink, MessageCircle, Globe, UserPlus, Calendar, Gift, X, RefreshCw } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { useUser } from "@/context/user-context"

// ─── Types ────────────────────────────────────────────────────────────────────

interface EarnVideo {
  id: string
  title: string
  company: string
  youtube_id: string | null
  youtube_url: string
  reward: number
  duration: number
}

interface Task {
  id: string
  title: string
  description: string
  reward: number
  icon: string
  action_url: string | null
  task_type: string
  completed?: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const wheelPrizes = ["$0.10", "$0.50", "$1.00", "$0.25", "$5.00", "$0.05", "$10.00", "$0.15"]

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  MessageCircle, Globe, UserPlus, Calendar, Play, Gift,
}

function formatTime(s: number) {
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`
}

// ─── YouTube embed helper ─────────────────────────────────────────────────────

function YoutubeEmbed({ videoId, autoplay }: { videoId: string; autoplay?: boolean }) {
  const src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=${autoplay ? 1 : 0}&controls=1&rel=0&modestbranding=1`
  return (
    <iframe
      src={src}
      className="absolute inset-0 h-full w-full"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      title="Company video"
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function EarnScreen() {
  const { telegramId, authHeaders, refreshWallet } = useUser()

  // ── Video batch state ──
  const [videos, setVideos] = useState<EarnVideo[]>([])
  const [videosLoading, setVideosLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(0)
  const [nextPage, setNextPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [watchedIds, setWatchedIds] = useState<Set<string>>(new Set())
  const [allBatchWatched, setAllBatchWatched] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  // ── Active video player ──
  const [watchingVideo, setWatchingVideo] = useState<EarnVideo | null>(null)
  const [timeRemaining, setTimeRemaining] = useState(0)
  const [timerActive, setTimerActive] = useState(false)
  const [earnedAmount, setEarnedAmount] = useState(0)
  const [showReward, setShowReward] = useState(false)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // ── Tasks state ──
  const [tasks, setTasks] = useState<Task[]>([])
  const [tasksLoading, setTasksLoading] = useState(false)
  const [completingTask, setCompletingTask] = useState<string | null>(null)
  const [taskCompletedDialog, setTaskCompletedDialog] = useState(false)
  const [completedTaskReward, setCompletedTaskReward] = useState(0)

  // ── Spin state ──
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [spinsRemaining, setSpinsRemaining] = useState(3)
  const [wonPrize, setWonPrize] = useState<string | null>(null)
  const [showPrizeDialog, setShowPrizeDialog] = useState(false)

  // ─── Fetch video batch ─────────────────────────────────────────────────────

  const fetchVideos = useCallback(async (page: number, isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setVideosLoading(true)
    try {
      const res = await fetch(`/api/earn/videos?page=${page}`)
      const data = await res.json()
      if (data.videos) {
        setVideos(data.videos)
        setCurrentPage(data.page ?? page)
        setNextPage(data.nextPage ?? page + 1)
        setHasMore(data.hasMore ?? false)
        setWatchedIds(new Set())
        setAllBatchWatched(false)
      }
    } catch {}
    setVideosLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => { fetchVideos(0) }, [fetchVideos])

  // ─── Check if entire batch is watched ─────────────────────────────────────

  useEffect(() => {
    if (videos.length > 0 && watchedIds.size >= videos.length) {
      setAllBatchWatched(true)
    }
  }, [watchedIds, videos])

  // ─── Video timer ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (timerActive && timeRemaining > 0) {
      timerRef.current = setInterval(() => setTimeRemaining(p => p - 1), 1000)
    } else if (timerActive && timeRemaining === 0 && watchingVideo) {
      handleVideoComplete()
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [timerActive, timeRemaining, watchingVideo])

  const handleVideoComplete = useCallback(() => {
    if (!watchingVideo) return
    if (timerRef.current) clearInterval(timerRef.current)
    setTimerActive(false)
    setEarnedAmount(watchingVideo.reward)
    setShowReward(true)
    setWatchedIds(prev => new Set([...prev, watchingVideo.id]))
    refreshWallet()
    setTimeout(() => {
      setShowReward(false)
      setWatchingVideo(null)
    }, 2500)
  }, [watchingVideo, refreshWallet])

  const startWatching = (video: EarnVideo) => {
    if (watchedIds.has(video.id)) return
    setWatchingVideo(video)
    setTimeRemaining(video.duration)
    setTimerActive(true)
    setShowReward(false)
    setEarnedAmount(0)
  }

  const closeVideoDialog = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    setTimerActive(false)
    setWatchingVideo(null)
    setShowReward(false)
  }

  // ─── Tasks ─────────────────────────────────────────────────────────────────

  const fetchTasks = useCallback(async () => {
    if (!telegramId) { setTasksLoading(false); return }
    setTasksLoading(true)
    try {
      const res = await fetch("/api/tasks", { headers: authHeaders })
      const data = await res.json()
      if (data.tasks) setTasks(data.tasks)
    } catch {}
    finally { setTasksLoading(false) }
  }, [telegramId, authHeaders])

  useEffect(() => { fetchTasks() }, [fetchTasks])

  const handleStartTask = async (task: Task) => {
    if (task.completed || completingTask) return
    if (task.action_url) window.open(task.action_url, "_blank")
    setCompletingTask(task.id)
    try {
      const res = await fetch("/api/tasks/complete", {
        method: "POST", headers: authHeaders,
        body: JSON.stringify({ task_id: task.id }),
      })
      const data = await res.json()
      if (data.success) {
        setTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed: true } : t))
        setCompletedTaskReward(task.reward)
        setTaskCompletedDialog(true)
        setTimeout(() => setTaskCompletedDialog(false), 2500)
        refreshWallet()
      }
    } catch {}
    finally { setCompletingTask(null) }
  }

  // ─── Spin ──────────────────────────────────────────────────────────────────

  const handleSpin = async () => {
    if (spinning || spinsRemaining <= 0) return
    setSpinning(true)
    if (telegramId) {
      try {
        const res = await fetch("/api/rewards/spin", { method: "POST", headers: authHeaders })
        const data = await res.json()
        if (data.success) {
          const idx = data.prizeIndex ?? Math.floor(Math.random() * 8)
          const target = rotation + 1800 + idx * 45 + Math.random() * 30
          setRotation(target)
          setSpinsRemaining(data.spinsRemaining ?? spinsRemaining - 1)
          setTimeout(() => { setSpinning(false); setWonPrize(`$${data.prize.toFixed(2)}`); setShowPrizeDialog(true); refreshWallet() }, 4000)
          return
        }
      } catch {}
    }
    const idx = Math.floor(Math.random() * 8)
    const target = rotation + 1800 + idx * 45 + Math.random() * 30
    setRotation(target)
    setSpinsRemaining(p => p - 1)
    setTimeout(() => { setSpinning(false); setWonPrize(wheelPrizes[idx]); setShowPrizeDialog(true) }, 4000)
  }

  const completedCount = tasks.filter(t => t.completed).length

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-4 p-4 safe-area-top">
      <h1 className="text-2xl font-bold text-foreground">Earn Rewards</h1>

      <Tabs defaultValue="videos" className="w-full">
        <TabsList className="grid w-full grid-cols-3 bg-secondary/50">
          <TabsTrigger value="videos">Videos</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="spin">Spin</TabsTrigger>
        </TabsList>

        {/* ── Videos Tab ── */}
        <TabsContent value="videos" className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Watch company videos and earn USDT</p>
            <Badge variant="outline" className="border-primary text-primary">
              {watchedIds.size}/{videos.length} watched
            </Badge>
          </div>

          {/* All-batch-watched banner */}
          {allBatchWatched && videos.length > 0 && (
            <Card className="glass-card border-green-500/30 bg-green-500/10">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-400 flex-shrink-0" />
                  <p className="text-sm font-medium text-green-300">
                    {hasMore ? "تهانينا! شاهدت جميع الفيديوهات. هل تريد المزيد؟" : "شاهدت جميع الفيديوهات! سيتم تدوير القائمة."}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="primary-gradient flex-shrink-0"
                  onClick={() => fetchVideos(nextPage, true)}
                  disabled={refreshing}
                >
                  {refreshing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  <span className="ml-1">تجديد</span>
                </Button>
              </CardContent>
            </Card>
          )}

          {videosLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="glass-card">
                <CardContent className="p-0">
                  <div className="flex gap-3">
                    <Skeleton className="h-24 w-32 flex-shrink-0 rounded-none" />
                    <div className="flex-1 py-3 pr-3 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                      <Skeleton className="h-8 w-24 mt-2" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          ) : videos.length === 0 ? (
            <Card className="glass-card">
              <CardContent className="p-10 text-center">
                <Play className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">لا توجد فيديوهات حالياً</p>
                <p className="text-xs text-muted-foreground/60 mt-1">سيتم إضافة فيديوهات قريباً من قِبَل الأدمن</p>
              </CardContent>
            </Card>
          ) : (
            videos.map((video) => {
              const isWatched = watchedIds.has(video.id)
              const thumb = video.youtube_id
                ? `https://img.youtube.com/vi/${video.youtube_id}/mqdefault.jpg`
                : null
              return (
                <Card key={video.id} className={cn("glass-card overflow-hidden", isWatched && "opacity-60")}>
                  <CardContent className="p-0">
                    <div className="flex gap-3">
                      {/* Thumbnail */}
                      <div className="relative h-24 w-32 flex-shrink-0 bg-secondary">
                        {thumb ? (
                          <img src={thumb} alt={video.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="h-full w-full bg-gradient-to-br from-blue-600 to-purple-600" />
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
                            {isWatched
                              ? <CheckCircle2 className="h-5 w-5 text-green-400" />
                              : <Play className="h-5 w-5 text-white" fill="white" />}
                          </div>
                        </div>
                        <div className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                          {formatTime(video.duration)}
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex flex-1 flex-col justify-between py-2 pr-3">
                        <div>
                          <h3 className="font-medium text-foreground line-clamp-1">{video.title}</h3>
                          {video.company && (
                            <p className="text-xs text-muted-foreground mt-0.5">{video.company}</p>
                          )}
                          <p className="mt-1 text-sm font-semibold text-primary">+${video.reward.toFixed(2)} USDT</p>
                        </div>
                        <Button
                          size="sm"
                          className={cn("w-fit", isWatched ? "bg-green-600 hover:bg-green-600" : "primary-gradient")}
                          onClick={() => startWatching(video)}
                          disabled={isWatched}
                        >
                          {isWatched ? "تمت المشاهدة" : "شاهد الآن"}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })
          )}

          {/* Progress bar */}
          {videos.length > 0 && (
            <Card className="glass-card">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-muted-foreground">تقدم الدفعة الحالية</span>
                  <span className="text-sm font-medium text-foreground">{watchedIds.size}/{videos.length}</span>
                </div>
                <Progress value={(watchedIds.size / videos.length) * 100} className="h-2" />
                {!allBatchWatched && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    شاهد {videos.length - watchedIds.size} فيديو إضافي لتحميل دفعة جديدة
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── Tasks Tab ── */}
        <TabsContent value="tasks" className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Complete tasks to earn more</p>
            {!tasksLoading && (
              <Badge variant="outline" className="border-success text-success">{completedCount}/{tasks.length} done</Badge>
            )}
          </div>
          {tasksLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="glass-card"><CardContent className="p-4"><Skeleton className="h-12 w-full" /></CardContent></Card>
            ))
          ) : tasks.length === 0 ? (
            <Card className="glass-card">
              <CardContent className="p-8 text-center">
                <Gift className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground">No tasks available right now</p>
              </CardContent>
            </Card>
          ) : (
            tasks.map((task) => {
              const Icon = iconMap[task.icon] ?? Gift
              return (
                <Card key={task.id} className={cn("glass-card", task.completed && "opacity-60")}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <div className={cn("flex h-10 w-10 items-center justify-center rounded-full", task.completed ? "bg-success/20" : "bg-primary/20")}>
                        <Icon className={cn("h-5 w-5", task.completed ? "text-success" : "text-primary")} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium text-foreground">{task.title}</h3>
                          {task.completed && <CheckCircle2 className="h-4 w-4 text-success" />}
                        </div>
                        <p className="text-sm font-semibold text-primary">+${task.reward.toFixed(2)} USDT</p>
                      </div>
                      <Button
                        size="sm"
                        variant={task.completed ? "secondary" : "default"}
                        className={cn(!task.completed && "primary-gradient")}
                        disabled={task.completed || completingTask === task.id}
                        onClick={() => handleStartTask(task)}
                      >
                        {task.completed ? "Done" : completingTask === task.id ? "..." : "Start"}
                        {!task.completed && completingTask !== task.id && <ExternalLink className="ml-1 h-3 w-3" />}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })
          )}
        </TabsContent>

        {/* ── Spin Tab ── */}
        <TabsContent value="spin" className="mt-4">
          <Card className="glass-card overflow-hidden">
            <CardContent className="flex flex-col items-center p-6">
              <h2 className="text-xl font-bold text-foreground mb-2">Lucky Wheel</h2>
              <p className="text-sm text-muted-foreground mb-6">Spin to win up to $10 USDT!</p>
              <div className="relative mb-6">
                <div className="absolute -inset-3 rounded-full bg-gradient-to-r from-amber-500/30 via-yellow-400/20 to-amber-500/30 blur-xl animate-pulse" />
                <div className="absolute -inset-4 rounded-full border-4 border-amber-400/50" style={{ boxShadow: "0 0 20px rgba(251,191,36,0.4),inset 0 0 20px rgba(251,191,36,0.1)" }}>
                  {Array.from({ length: 16 }).map((_, i) => (
                    <div key={i} className={cn("absolute w-2.5 h-2.5 rounded-full", spinning ? i % 2 === 0 ? "bg-yellow-300 shadow-[0_0_8px_rgba(253,224,71,0.9)]" : "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.9)]" : "bg-yellow-400 shadow-[0_0_6px_rgba(250,204,21,0.8)]")}
                      style={{ left: "50%", top: "50%", transform: `rotate(${i * 22.5}deg) translateY(-140px) translateX(-50%)` }} />
                  ))}
                </div>
                <div className="relative h-64 w-64 rounded-full transition-transform ease-out"
                  style={{ transform: `rotate(${rotation}deg)`, transitionDuration: spinning ? "4000ms" : "0ms", transitionTimingFunction: "cubic-bezier(0.17,0.67,0.12,0.99)", boxShadow: "0 0 0 6px #1a1a2e,0 0 0 8px rgba(251,191,36,0.6),0 0 30px rgba(251,191,36,0.3),inset 0 0 30px rgba(0,0,0,0.3)" }}>
                  <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full">
                    {wheelPrizes.map((prize, i) => {
                      const colors = [
                        { bg: "#f43f5e", text: "#fff" }, { bg: "#1e1e32", text: "#fbbf24" },
                        { bg: "#10b981", text: "#fff" }, { bg: "#1e1e32", text: "#fbbf24" },
                        { bg: "#f59e0b", text: "#fff" }, { bg: "#1e1e32", text: "#fbbf24" },
                        { bg: "#8b5cf6", text: "#fff" }, { bg: "#1e1e32", text: "#fbbf24" },
                      ]
                      const angle = i * 45
                      const s = (angle - 90) * Math.PI / 180, e = (angle + 45 - 90) * Math.PI / 180
                      const x1 = 100 + 100 * Math.cos(s), y1 = 100 + 100 * Math.sin(s)
                      const x2 = 100 + 100 * Math.cos(e), y2 = 100 + 100 * Math.sin(e)
                      const ta = angle + 22.5
                      const tx = 100 + 65 * Math.cos((ta - 90) * Math.PI / 180)
                      const ty = 100 + 65 * Math.sin((ta - 90) * Math.PI / 180)
                      return (
                        <g key={i}>
                          <path d={`M100,100 L${x1},${y1} A100,100 0 0,1 ${x2},${y2} Z`} fill={colors[i].bg} stroke="#2a2a4a" strokeWidth="1" />
                          <text x={tx} y={ty} fill={colors[i].text} fontSize="12" fontWeight="bold" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ta},${tx},${ty})`}>{prize}</text>
                        </g>
                      )
                    })}
                  </svg>
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600 flex items-center justify-center" style={{ boxShadow: "0 4px 15px rgba(251,191,36,0.5)" }}>
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-yellow-300 to-amber-500 flex items-center justify-center">
                      <span className="text-amber-900 font-bold text-xs">SPIN</span>
                    </div>
                  </div>
                </div>
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-20">
                  <div className="w-0 h-0" style={{ borderLeft: "14px solid transparent", borderRight: "14px solid transparent", borderTop: "28px solid #fbbf24", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.4))" }} />
                </div>
              </div>
              <div className="flex items-center gap-2 mb-4">
                <Gift className="h-5 w-5 text-amber-400" />
                <span className="text-sm text-muted-foreground">{spinsRemaining} spins remaining today</span>
              </div>
              <Button onClick={handleSpin} disabled={spinning || spinsRemaining <= 0}
                className="h-12 w-full text-lg font-semibold bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 hover:from-amber-600 hover:via-yellow-600 hover:to-amber-600 text-amber-950 shadow-lg shadow-amber-500/30">
                {spinning ? "Spinning..." : spinsRemaining <= 0 ? "No Spins Left" : "Spin Now"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── Video Player Dialog ── */}
      <Dialog open={!!watchingVideo} onOpenChange={(open) => !open && closeVideoDialog()}>
        <DialogContent className="glass-card border-primary/20 p-0 max-w-md overflow-hidden">
          <DialogHeader className="sr-only">
            <DialogTitle>مشاهدة الفيديو</DialogTitle>
            <DialogDescription>شاهد الفيديو كاملاً لتحصل على مكافأتك</DialogDescription>
          </DialogHeader>

          {watchingVideo && (
            <>
              {/* Video area */}
              <div className="relative w-full" style={{ paddingTop: "56.25%" }}>
                {showReward ? (
                  <div className="absolute inset-0 bg-gradient-to-br from-green-900 to-green-800 flex flex-col items-center justify-center">
                    <div className="h-20 w-20 rounded-full bg-green-500/30 flex items-center justify-center mb-4 animate-in zoom-in duration-300">
                      <CheckCircle2 className="h-12 w-12 text-green-400" />
                    </div>
                    <p className="text-2xl font-bold text-white mb-1">تم ربح المكافأة!</p>
                    <p className="text-3xl font-bold text-green-400">+${earnedAmount.toFixed(2)} USDT</p>
                  </div>
                ) : watchingVideo.youtube_id ? (
                  <YoutubeEmbed videoId={watchingVideo.youtube_id} autoplay />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-700 to-purple-700 flex flex-col items-center justify-center">
                    <Play className="h-16 w-16 text-white mb-3" fill="white" />
                    <p className="text-white font-semibold">{watchingVideo.title}</p>
                  </div>
                )}

                {/* Close button */}
                {!showReward && (
                  <button onClick={closeVideoDialog}
                    className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/60 hover:bg-black/80 transition-colors">
                    <X className="h-4 w-4 text-white" />
                  </button>
                )}

                {/* Countdown badge */}
                {!showReward && (
                  <div className="absolute bottom-2 left-2 px-3 py-1 rounded-full bg-black/70 text-white text-sm font-medium">
                    {formatTime(timeRemaining)}
                  </div>
                )}
              </div>

              {/* Progress bar + info */}
              {!showReward && (
                <div className="p-4">
                  <div className="flex items-center justify-between mb-2 text-xs text-muted-foreground">
                    <span>{watchingVideo.company || watchingVideo.title}</span>
                    <span className="text-primary font-semibold">+${watchingVideo.reward.toFixed(2)} USDT</span>
                  </div>
                  <Progress
                    value={((watchingVideo.duration - timeRemaining) / watchingVideo.duration) * 100}
                    className="h-2"
                  />
                  <p className="mt-2 text-xs text-muted-foreground text-center">
                    سيتم احتساب المكافأة عند انتهاء العداد · {formatTime(timeRemaining)} متبقية
                  </p>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Prize Dialog ── */}
      <Dialog open={showPrizeDialog} onOpenChange={setShowPrizeDialog}>
        <DialogContent className="glass-card border-primary/20 text-center">
          <DialogHeader className="sr-only">
            <DialogTitle>Prize Won</DialogTitle>
            <DialogDescription>You won a prize</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center py-6">
            <div className="h-20 w-20 rounded-full bg-green-500/20 flex items-center justify-center mb-4 animate-bounce">
              <Gift className="h-12 w-12 text-green-400" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Congratulations!</h2>
            <p className="text-4xl font-bold text-green-400 mb-2">{wonPrize}</p>
            <p className="text-sm text-muted-foreground">has been added to your balance</p>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Task Completed Dialog ── */}
      <Dialog open={taskCompletedDialog} onOpenChange={setTaskCompletedDialog}>
        <DialogContent className="glass-card border-primary/20 text-center">
          <DialogHeader className="sr-only">
            <DialogTitle>Task Completed</DialogTitle>
            <DialogDescription>You completed a task</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center py-6">
            <div className="h-20 w-20 rounded-full bg-green-500/20 flex items-center justify-center mb-4">
              <CheckCircle2 className="h-12 w-12 text-green-400" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Task Completed!</h2>
            <p className="text-3xl font-bold text-green-400">+${completedTaskReward.toFixed(2)} USDT</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
