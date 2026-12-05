export const SECOND = 1000
export const MINUTE = 60 * SECOND
export const MAX_POMODORO = 180 * MINUTE
export const MAX_TIMER = (99 * 3600 + 59 * 60 + 59) * SECOND

export type Countdown =
  | { readonly status: 'running'; readonly deadline: number }
  | { readonly status: 'ready' | 'paused' | 'finished'; readonly remaining: number }

export type Phase = 'focus' | 'short' | 'long'
export interface PomodoroSettings {
  readonly focus: number
  readonly short: number
  readonly long: number
  readonly rounds: number
  readonly auto: boolean
}

export interface Pomodoro {
  readonly phase: Phase
  readonly completed: number
  readonly settings: PomodoroSettings
  readonly clock: Countdown
}

export interface FocusTimers {
  readonly version: 1
  readonly timerDuration: number
  readonly timer: Countdown
  readonly pomodoro: Pomodoro
}

export function initialTimers(): FocusTimers {
  const settings = { focus: 25, short: 5, long: 15, rounds: 4, auto: false }
  return {
    version: 1,
    timerDuration: 5 * MINUTE,
    timer: { status: 'ready', remaining: 5 * MINUTE },
    pomodoro: { phase: 'focus', completed: 0, settings, clock: { status: 'ready', remaining: 25 * MINUTE } },
  }
}

export function remainingTime(clock: Countdown, now: number) {
  return clock.status === 'running' ? Math.max(0, clock.deadline - now) : clock.remaining
}

export function formatDuration(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / SECOND)
  const ss = String(seconds % 60).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const mm = String(Math.floor(seconds / 60) % 60).padStart(2, '0')
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`
}

export function resetPomodoro(settings: PomodoroSettings): Pomodoro {
  return { phase: 'focus', completed: 0, settings, clock: { status: 'ready', remaining: Math.round(settings.focus * MINUTE) } }
}

function nextPhase(pomodoro: Pomodoro): Pomodoro {
  const { phase, completed, settings } = pomodoro
  const next = phase !== 'focus' ? 'focus' : completed + 1 >= settings.rounds ? 'long' : 'short'
  const count = phase === 'focus' ? (completed + 1) % settings.rounds : completed
  return {
    ...pomodoro,
    phase: next,
    completed: count,
    clock: { status: 'ready', remaining: Math.round(settings[next] * MINUTE) },
  }
}

function start(clock: Countdown, now: number): Countdown {
  const remaining = remainingTime(clock, now)
  return remaining > 0 ? { status: 'running', deadline: now + remaining } : clock
}

export function toggleTimer(clock: Countdown, duration: number, now: number): Countdown {
  if (clock.status === 'running') return { status: 'paused', remaining: remainingTime(clock, now) }
  if (clock.status === 'finished') return start({ status: 'ready', remaining: duration }, now)
  return start(clock, now)
}

export function togglePomodoro(pomodoro: Pomodoro, now: number): Pomodoro {
  const next = pomodoro.clock.status === 'finished' ? nextPhase(pomodoro) : pomodoro
  return { ...next, clock: toggleTimer(next.clock, 0, now) }
}

export function advanceTimers(timers: FocusTimers, now: number): FocusTimers {
  const { timer, pomodoro } = timers
  const nextTimer = timer.status === 'running' && timer.deadline <= now
    ? { status: 'finished', remaining: 0 } as const
    : timer
  let nextPomodoro = pomodoro
  if (pomodoro.clock.status === 'running' && pomodoro.clock.deadline <= now) {
    if (!pomodoro.settings.auto) {
      nextPomodoro = { ...pomodoro, clock: { status: 'finished', remaining: 0 } }
    } else {
      const { settings } = pomodoro
      const cycle = settings.rounds * Math.round(settings.focus * MINUTE)
        + (settings.rounds - 1) * Math.round(settings.short * MINUTE) + Math.round(settings.long * MINUTE)
      let deadline = pomodoro.clock.deadline
      deadline += Math.floor((now - deadline) / cycle) * cycle
      do {
        nextPomodoro = nextPhase(nextPomodoro)
        deadline += Math.round(settings[nextPomodoro.phase] * MINUTE)
      } while (deadline <= now)
      nextPomodoro = { ...nextPomodoro, clock: { status: 'running', deadline } }
    }
  }
  return nextTimer === timer && nextPomodoro === pomodoro
    ? timers
    : { ...timers, timer: nextTimer, pomodoro: nextPomodoro }
}

export function rebaseTimers(timers: FocusTimers, clockNow: number, wallNow: number): FocusTimers {
  const rebase = (clock: Countdown): Countdown => clock.status === 'running'
    ? { status: 'running', deadline: wallNow + clock.deadline - clockNow }
    : clock
  return { ...timers, timer: rebase(timers.timer), pomodoro: { ...timers.pomodoro, clock: rebase(timers.pomodoro.clock) } }
}
