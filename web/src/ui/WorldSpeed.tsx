import { SIMULATION_SPEEDS, type Command, type SimulationSpeed } from '../protocols/simulation'

interface WorldSpeedProps {
  speed: SimulationSpeed | null
  error: boolean
  send: (command: Command) => void
  retry: () => void
}

export function WorldSpeed({ speed, error, send, retry }: WorldSpeedProps) {
  return (
    <div className="world-speed" role="group" aria-label="섬의 시간 속도">
      {SIMULATION_SPEEDS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === (speed ?? 1)}
          disabled={speed === null || error}
          onClick={() => send({ type: 'SET_SPEED', speed: option })}
        >
          ×{option}
        </button>
      ))}
      {error && (
        <p role="status">
          섬의 시간을 시작하지 못했어요.
          {' '}
          <button type="button" onClick={retry}>다시 시작</button>
        </p>
      )}
    </div>
  )
}
