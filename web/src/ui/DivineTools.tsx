import { useState } from 'react'
import { isRaining, SIDES, TOOLS, type DivineTool, type Side } from '../domain/world/environment'
import type { WorldState } from '../domain/world/world'
import type { Command } from '../protocols/simulation'

const region = { west: '서쪽', east: '동쪽' }
const action: Record<DivineTool, string> = {
  RAIN: '비 내리기',
  PLANT: '나무 심기',
  RAISE: '땅 높이기',
  LOWER: '땅 낮추기',
}

export function DivineTools({ world, send, notice }: { world: WorldState; send: (command: Command) => void; notice: string }) {
  const [side, setSide] = useState<Side>('west')
  const land = world.environment[side]
  const food = world.resourceLedger.foodPatches.find(({ position }) => (position.x < 0) === (side === 'west'))
  return (
    <details className="divine-tools">
      <summary>신의 손</summary>
      <div className="save-actions" role="group" aria-label="조작 구역">
        {SIDES.map((option) => (
          <button key={option} type="button" aria-pressed={side === option} onClick={() => setSide(option)}>{region[option]}</button>
        ))}
      </div>
      <div className="save-actions" role="group" aria-label="환경 조작">
        {TOOLS.map((tool) => (
          <button key={tool} type="button" onClick={() => send({ type: 'DIVINE_EDIT', side, tool })}>{action[tool]}</button>
        ))}
      </div>
      <p>{isRaining(land, world.tick) ? '비 오는 중 · ' : ''}토양 수분 {land.moisture}% · 높이 {land.elevation}</p>
      <p>나무 {land.tree ? `성장 ${land.tree}/5` : '없음'}{food && ` · 먹을거리 ${food.units}개`}</p>
      {notice && <p role="status">{notice}</p>}
    </details>
  )
}
