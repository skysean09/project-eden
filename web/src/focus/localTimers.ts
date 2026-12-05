import { advanceTimers, type Countdown, type FocusTimers, initialTimers, MAX_POMODORO, MAX_TIMER, MINUTE, SECOND } from './timers'

const storageKey = 'eden:focus-timers:v1'

function range(value: unknown, low: number, high: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high
}

function validCountdown(value: Countdown | undefined, maximum: number, now: number): value is Countdown {
  if (value?.status === 'running') return range(value.deadline, 0, now + maximum)
  if (value?.status === 'finished') return value.remaining === 0
  return (value?.status === 'paused' || value?.status === 'ready') && range(value.remaining, 0, maximum)
}

export function readTimers(now: number): FocusTimers {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<FocusTimers> | null
    const pomodoro = raw?.pomodoro
    const settings = pomodoro?.settings
    if (raw?.version !== 1 || !range(raw.timerDuration, 0, MAX_TIMER)
      || !validCountdown(raw.timer, MAX_TIMER, now)
      || !pomodoro || (pomodoro.phase !== 'focus' && pomodoro.phase !== 'short' && pomodoro.phase !== 'long')
      || !settings || ![settings.focus, settings.short, settings.long].every((item) => range(item, SECOND / MINUTE, MAX_POMODORO / MINUTE))
      || !Number.isInteger(settings.rounds) || !range(settings.rounds, 1, 12) || typeof settings.auto !== 'boolean'
      || !Number.isInteger(pomodoro.completed) || !range(pomodoro.completed, 0, settings.rounds - 1)
      || !validCountdown(pomodoro.clock, MAX_POMODORO, now)) return initialTimers()
    return advanceTimers({ version: 1, timerDuration: raw.timerDuration, timer: raw.timer, pomodoro }, now)
  } catch {
    return initialTimers()
  }
}

export function storeTimers(timers: FocusTimers) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(timers))
    return true
  } catch {
    return false
  }
}
