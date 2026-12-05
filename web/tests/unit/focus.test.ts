import { expect, test } from 'vitest'
import {
  advanceTimers, formatDuration, initialTimers, MINUTE, rebaseTimers, remainingTime,
  resetPomodoro, SECOND, togglePomodoro, toggleTimer,
} from '../../src/focus/timers'

test('pausing freezes remaining time and resuming creates a new deadline', () => {
  const start = toggleTimer({ status: 'ready', remaining: 30 * SECOND }, 30 * SECOND, 0)
  expect(remainingTime(start, 4300)).toBe(25_700)
  const pause = toggleTimer(start, 30 * SECOND, 4300)
  expect(remainingTime(pause, 60_000)).toBe(25_700)
  const resume = toggleTimer(pause, 30 * SECOND, 60_000)
  expect(resume).toEqual({ status: 'running', deadline: 85_700 })
  const finished = advanceTimers({ ...initialTimers(), timer: resume }, 95_000)
  expect(finished.timer).toEqual({ status: 'finished', remaining: 0 })
  expect(formatDuration(25_700)).toBe('00:26')
  expect(formatDuration(3_600_001)).toBe('01:00:01')
})

test('a quiet timer can resume later using its stored wall deadline', () => {
  const timers = { ...initialTimers(), timer: { status: 'running', deadline: 17_000 } as const }
  const saved = rebaseTimers(timers, 10_000, 1_000_000)
  expect(saved.timer).toEqual({ status: 'running', deadline: 1_007_000 })
  expect(remainingTime(advanceTimers(saved, 1_004_000).timer, 1_004_000)).toBe(3000)
  expect(advanceTimers(saved, 1_008_000).timer.status).toBe('finished')
})

test('manual Pomodoro waits for the player and enters a long break after the configured rounds', () => {
  const initial = initialTimers()
  const settings = { focus: 1, short: 1, long: 4, rounds: 2, auto: false }
  let state = { ...initial, pomodoro: resetPomodoro(settings) }
  let now = 1000
  const advance = () => {
    state = { ...state, pomodoro: togglePomodoro(state.pomodoro, now) }
    now += MINUTE + 300
    state = advanceTimers(state, now)
  }
  advance()
  expect(state.pomodoro).toMatchObject({ phase: 'focus', clock: { status: 'finished' } })
  expect(advanceTimers(state, now + MINUTE * 60)).toBe(state)
  advance()
  expect(state.pomodoro.phase).toBe('short')
  advance()
  expect(state.pomodoro).toMatchObject({ phase: 'focus', completed: 1, clock: { status: 'finished' } })
  const longBreak = togglePomodoro(state.pomodoro, now)
  expect(longBreak).toMatchObject({ phase: 'long', completed: 0, clock: { status: 'running', deadline: now + 4 * MINUTE } })
})

test('automatic Pomodoro reconstructs its phase after many skipped cycles', () => {
  const settings = { focus: 2, short: 1, long: 3, rounds: 2, auto: true }
  const start = togglePomodoro(resetPomodoro(settings), 0)
  const now = 8 * MINUTE * 1000 + 6.5 * MINUTE
  const resumed = advanceTimers({ ...initialTimers(), pomodoro: start }, now)
  expect(resumed.pomodoro).toMatchObject({ phase: 'long', completed: 0 })
  expect(remainingTime(resumed.pomodoro.clock, now)).toBe(1.5 * MINUTE)
})
