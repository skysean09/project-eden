import { useCallback, useEffect, useRef, useState } from 'react'
import { readTimers, storeTimers } from './localTimers'
import { advanceTimers, rebaseTimers, type FocusTimers } from './timers'

interface Anchor { wall: number; monotonic: number }

export function useFocusTimers() {
  const [initial] = useState(() => {
    const wall = Date.now()
    return { wall, monotonic: performance.now(), timers: readTimers(wall) }
  })
  const [timers, setTimers] = useState(initial.timers)
  const [time, setTime] = useState(initial.wall)
  const [storageFailed, setStorageFailed] = useState(false)
  const latest = useRef(initial.timers)
  const sleepOffset = useRef(0)
  const background = useRef<Anchor | null>(null)
  const now = useCallback(() => initial.wall + performance.now() - initial.monotonic + sleepOffset.current, [initial])

  const persist = useCallback((state: FocusTimers, logicalTime: number) => {
    setStorageFailed(!storeTimers(rebaseTimers(state, logicalTime, Date.now())))
  }, [])

  const refresh = useCallback(() => {
    const current = now()
    const next = advanceTimers(latest.current, current)
    if (next !== latest.current) {
      latest.current = next
      setTimers(next)
      persist(next, current)
    }
    setTime(current)
  }, [now, persist])

  const running = timers.timer.status === 'running' || timers.pomodoro.clock.status === 'running'
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => { if (!document.hidden) refresh() }, 200)
    return () => window.clearInterval(timer)
  }, [running, refresh])

  useEffect(() => {
    function suspend() {
      background.current ??= { wall: Date.now(), monotonic: performance.now() }
      persist(latest.current, now())
    }
    function resume() {
      if (background.current) {
        const wallElapsed = Date.now() - background.current.wall
        const monotonicElapsed = performance.now() - background.current.monotonic
        sleepOffset.current += Math.max(0, wallElapsed - monotonicElapsed)
        background.current = null
      }
      refresh()
      persist(latest.current, now())
    }
    function visibility() {
      if (document.hidden) suspend()
      else resume()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', resume)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('pageshow', resume)
    }
  }, [now, persist, refresh])

  function change(action: (state: FocusTimers, logicalTime: number) => FocusTimers) {
    const current = now()
    const next = action(advanceTimers(latest.current, current), current)
    latest.current = next
    setTimers(next)
    setTime(current)
    persist(next, current)
  }

  return { timers, time, change, storageFailed }
}
