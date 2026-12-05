import { useState, type ReactNode } from 'react'
import { Clock } from './Clock'
import { ClockMenu, type ClockType } from './ClockMenu'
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

function CountdownActions({ onToggle, onReset, clock, startLabel, finishLabel, settingsButton }: {
  clock: Countdown; onToggle: () => void; onReset: () => void
  startLabel: string; finishLabel: string; settingsButton: ReactNode
}) {
  const label = clock.status === 'running' ? '잠시 멈춤'
    : clock.status === 'paused' ? '이어서 시작'
      : clock.status === 'finished' ? finishLabel : startLabel
  return (
    <div className="focus-actions">
      <button type="button" className="focus-primary" onClick={onToggle} disabled={clock.status === 'ready' && clock.remaining === 0}>
        {label}
      </button>
      {clock.status === 'ready' ? settingsButton : <button type="button" onClick={onReset}>처음부터</button>}
    </div>
  )
}

const displayKey = 'eden:clock-type'

function storedClockType(): ClockType {
  try {
    const type = localStorage.getItem(displayKey)
    if (type === 'timer' || type === 'pomodoro') return type
  } catch {
    // The clock still works if browser storage is unavailable.
  }
  return 'clock'
}

function CountdownFace({ caption, label, time }: { caption: string; label: string; time: string }) {
  const parts = time.split(':')
  return (
    <>
      <p className="clock-date">{caption}</p>
      <div className="clock-time" role="timer" aria-label={label}>
        {parts.length === 3 ? <>{parts[0]}:{parts[1]}<span>:{parts[2]}</span></> : time}
      </div>
    </>
  )
}

export function ClockConsole({ speedButtons }: { speedButtons: ReactNode }) {
  const { timers, time, change, storageFailed } = useFocusTimers()
  const [mode, setMode] = useState<ClockType>(storedClockType)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { timer, timerDuration, pomodoro } = timers
  const timerTime = formatDuration(remainingTime(timer, time))
  const pomodoroTime = formatDuration(remainingTime(pomodoro.clock, time))
  const pomodoroCaption = pomodoro.phase === 'focus'
    ? `집중 · ${pomodoro.completed + 1}/${pomodoro.settings.rounds}회`
    : phaseLabel[pomodoro.phase]

  function selectMode(type: ClockType) {
    setMode(type)
    setSettingsOpen(false)
    try {
      localStorage.setItem(displayKey, type)
    } catch {
      // The selected clock type is still available for this visit.
    }
  }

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

  const settingsButton = (
    <button type="button" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
      시간 설정
    </button>
  )

  return (
    <>
      {mode === 'clock' ? <Clock /> : mode === 'timer' ? (
        <CountdownFace caption="타이머" label="타이머 남은 시간" time={timerTime} />
      ) : (
        <CountdownFace caption={pomodoroCaption} label="뽀모도로 남은 시간" time={pomodoroTime} />
      )}
      <ClockMenu speedButtons={speedButtons} mode={mode} select={selectMode} />
      {mode !== 'clock' && (
        <div className="focus-body">
          {mode === 'timer' ? (
            <>
              {timer.status === 'finished' && <p role="status">타이머가 끝났어요.</p>}
              {timer.status === 'paused' && <p>타이머를 잠시 멈췄어요.</p>}
              <CountdownActions
                settingsButton={settingsButton}
                clock={timer}
                startLabel="타이머 시작"
                finishLabel="다시 시작"
                onToggle={() => {
                  setSettingsOpen(false)
                  change((state, now) => state.timer.status !== timer.status ? state : ({
                    ...state, timer: toggleTimer(state.timer, state.timerDuration, now),
                  }))
                }}
                onReset={() => change((state) => ({
                  ...state, timer: { status: 'ready', remaining: state.timerDuration },
                }))}
              />
              {timer.status === 'ready' && settingsOpen && (
                <div className="focus-fields" role="group" aria-label="타이머 길이">
                  <NumberField label="시간" value={hours} max={99} onChange={(value) => setTimerDuration(value, minutes, seconds)} />
                  <NumberField label="분" value={minutes} max={59} onChange={(value) => setTimerDuration(hours, value, seconds)} />
                  <NumberField label="초" value={seconds} max={59} onChange={(value) => setTimerDuration(hours, minutes, value)} />
                </div>
              )}
            </>
          ) : (
            <>
              {pomodoro.clock.status === 'finished' && <p role="status">{phaseLabel[pomodoro.phase]} 시간이 끝났어요.</p>}
              {pomodoro.clock.status === 'paused' && <p>{phaseLabel[pomodoro.phase]} 시간을 잠시 멈췄어요.</p>}
              <CountdownActions
                settingsButton={settingsButton}
                clock={pomodoro.clock}
                startLabel="집중 시작"
                finishLabel={pomodoro.phase === 'focus' ? '휴식 시작' : '집중 시작'}
                onToggle={() => {
                  setSettingsOpen(false)
                  change((state, now) => state.pomodoro.clock.status !== pomodoro.clock.status ? state : ({
                    ...state, pomodoro: togglePomodoro(state.pomodoro, now),
                  }))
                }}
                onReset={() => change((state) => ({ ...state, pomodoro: resetPomodoro(state.pomodoro.settings) }))}
              />
              {pomodoro.clock.status === 'ready' && settingsOpen && (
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
            </>
          )}
          {storageFailed && <p role="status">이 브라우저에서는 시간을 저장할 수 없어요.</p>}
        </div>
      )}
    </>
  )
}
