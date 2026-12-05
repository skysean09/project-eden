import { useState } from 'react'
import { useFocusTimers } from '../focus/useFocusTimers'
import {
  formatDuration, MINUTE, remainingTime, resetPomodoro, SECOND, togglePomodoro, toggleTimer,
  type Countdown, type Phase, type PomodoroSettings,
} from '../focus/timers'

const phaseLabel: Record<Phase, string> = { focus: '집중', short: '짧은 휴식', long: '긴 휴식' }

function NumberField({ label, value, min = 0, max, onChange }: {
  label: string; value: number; min?: number; max: number; onChange: (value: number) => void
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          const number = event.currentTarget.valueAsNumber
          onChange(Number.isFinite(number) ? Math.min(max, Math.max(min, Math.trunc(number))) : min)
        }}
      />
    </label>
  )
}

function CountdownActions({ onToggle, onReset, clock, startLabel, finishLabel }: {
  clock: Countdown; onToggle: () => void; onReset: () => void
  startLabel: string; finishLabel: string
}) {
  const label = clock.status === 'running' ? '잠시 멈춤'
    : clock.status === 'paused' ? '이어서 시작'
      : clock.status === 'finished' ? finishLabel : startLabel
  return (
    <div className="focus-actions">
      <button type="button" className="focus-primary" onClick={onToggle} disabled={clock.status === 'ready' && clock.remaining === 0}>
        {label}
      </button>
      {clock.status !== 'ready' && <button type="button" onClick={onReset}>처음부터</button>}
    </div>
  )
}

export function FocusPanel() {
  const { timers, time, change, storageFailed } = useFocusTimers()
  const [mode, setMode] = useState<'timer' | 'pomodoro'>('timer')
  const { timer, timerDuration, pomodoro } = timers
  const runningTimer = timer.status === 'running' || timer.status === 'paused'
  const runningPomodoro = pomodoro.clock.status === 'running' || pomodoro.clock.status === 'paused'
  const timerTime = formatDuration(remainingTime(timer, time))
  const pomodoroTime = formatDuration(remainingTime(pomodoro.clock, time))
  const hours = Math.floor(timerDuration / (60 * MINUTE))
  const minutes = Math.floor(timerDuration / MINUTE) % 60
  const seconds = Math.floor(timerDuration / SECOND) % 60

  function setTimerDuration(hour: number, minute: number, second: number) {
    const duration = (hour * 3600 + minute * 60 + second) * SECOND
    change((state) => ({ ...state, timerDuration: duration, timer: { status: 'ready', remaining: duration } }))
  }

  function changePomodoro(settings: Partial<PomodoroSettings>) {
    change((state) => ({ ...state, pomodoro: resetPomodoro({ ...state.pomodoro.settings, ...settings }) }))
  }

  return (
    <details className="focus-panel">
      <summary>
        집중 도구
        {runningTimer && <span>타이머 {timerTime}</span>}
        {runningPomodoro && <span>{phaseLabel[pomodoro.phase]} {pomodoroTime}</span>}
        {timer.status === 'finished' && <span>타이머 끝</span>}
        {pomodoro.clock.status === 'finished' && <span>{phaseLabel[pomodoro.phase]} 끝</span>}
      </summary>
      <div className="focus-body">
        <div className="focus-actions" role="group" aria-label="집중 도구 선택">
          <button type="button" aria-pressed={mode === 'timer'} onClick={() => setMode('timer')}>타이머</button>
          <button type="button" aria-pressed={mode === 'pomodoro'} onClick={() => setMode('pomodoro')}>뽀모도로</button>
        </div>
        {mode === 'timer' ? (
          <>
            <div className="focus-readout" role="timer" aria-label="타이머 남은 시간">{timerTime}</div>
            {timer.status === 'finished' && <p role="status">타이머가 끝났어요.</p>}
            {timer.status === 'paused' && <p>타이머를 잠시 멈췄어요.</p>}
            {timer.status === 'ready' && (
              <div className="focus-fields" role="group" aria-label="타이머 길이">
                <NumberField label="시간" value={hours} max={99} onChange={(value) => setTimerDuration(value, minutes, seconds)} />
                <NumberField label="분" value={minutes} max={59} onChange={(value) => setTimerDuration(hours, value, seconds)} />
                <NumberField label="초" value={seconds} max={59} onChange={(value) => setTimerDuration(hours, minutes, value)} />
              </div>
            )}
            <CountdownActions
              clock={timer}
              startLabel="타이머 시작"
              finishLabel="다시 시작"
              onToggle={() => change((state, now) => state.timer.status !== timer.status ? state : ({
                ...state, timer: toggleTimer(state.timer, state.timerDuration, now),
              }))}
              onReset={() => change((state) => ({
                ...state, timer: { status: 'ready', remaining: state.timerDuration },
              }))}
            />
          </>
        ) : (
          <>
            <p className="focus-phase">
              {phaseLabel[pomodoro.phase]}
              {pomodoro.phase === 'focus' && ` · ${pomodoro.completed + 1}/${pomodoro.settings.rounds}회`}
            </p>
            <div className="focus-readout" role="timer" aria-label="뽀모도로 남은 시간">{pomodoroTime}</div>
            {pomodoro.clock.status === 'finished' && <p role="status">{phaseLabel[pomodoro.phase]} 시간이 끝났어요.</p>}
            {pomodoro.clock.status === 'paused' && <p>{phaseLabel[pomodoro.phase]} 시간을 잠시 멈췄어요.</p>}
            {pomodoro.clock.status === 'ready' && (
              <>
                <div className="focus-fields focus-pomodoro-fields" role="group" aria-label="뽀모도로 길이">
                  <NumberField label="집중(분)" value={pomodoro.settings.focus} min={1} max={180} onChange={(focus) => changePomodoro({ focus })} />
                  <NumberField label="짧은 휴식(분)" value={pomodoro.settings.short} min={1} max={180} onChange={(short) => changePomodoro({ short })} />
                  <NumberField label="긴 휴식(분)" value={pomodoro.settings.long} min={1} max={180} onChange={(long) => changePomodoro({ long })} />
                  <NumberField label="긴 휴식 전 집중 횟수" value={pomodoro.settings.rounds} min={1} max={12} onChange={(rounds) => changePomodoro({ rounds })} />
                </div>
                <label className="focus-checkbox">
                  <input type="checkbox" checked={pomodoro.settings.auto} onChange={(event) => changePomodoro({ auto: event.currentTarget.checked })} />
                  집중과 휴식 자동 전환
                </label>
              </>
            )}
            <CountdownActions
              clock={pomodoro.clock}
              startLabel="집중 시작"
              finishLabel={pomodoro.phase === 'focus' ? '휴식 시작' : '집중 시작'}
              onToggle={() => change((state, now) => state.pomodoro.clock.status !== pomodoro.clock.status ? state : ({
                ...state, pomodoro: togglePomodoro(state.pomodoro, now),
              }))}
              onReset={() => change((state) => ({ ...state, pomodoro: resetPomodoro(state.pomodoro.settings) }))}
            />
          </>
        )}
        {storageFailed && <p role="status">이 브라우저에서는 시간을 저장할 수 없어요.</p>}
      </div>
    </details>
  )
}
