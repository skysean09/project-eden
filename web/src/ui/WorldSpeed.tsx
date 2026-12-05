import { SIMULATION_SPEEDS, type Command, type SimulationSpeed } from '../protocols/simulation'

interface WorldSpeedProps {
  speed: SimulationSpeed | null
  error: boolean
  send: (command: Command) => void
  retry: () => void
}

export function WorldSpeed({ speed, error, send, retry }: WorldSpeedProps) {
  return (
    <div className="world-speed" role="group" aria-label="세계 진행 속도">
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
          세계 진행을 시작할 수 없어요.
          {' '}
          <button type="button" onClick={retry}>다시 시작</button>
        </p>
      )}
    </div>
  )
}
