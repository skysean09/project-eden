import { TOOLS, type DivineTool } from '../domain/world/environment'

const labels: Record<DivineTool, string> = {
  RAIN: '비',
  PLANT: '나무',
  RAISE: '땅 높이기',
  LOWER: '땅 낮추기',
  LIGHTNING: '번개',
  FIRE: '불',
}

export function DivineTools({ tool, select }: { tool: DivineTool | null; select: (tool: DivineTool | null) => void }) {
  return (
    <div className="save-actions" role="group" aria-label="신의 손 도구">
      {TOOLS.map((option) => (
        <button key={option} type="button" aria-pressed={tool === option} onClick={() => select(option)}>{labels[option]}</button>
      ))}
      {tool && <button type="button" onClick={() => select(null)}>도구 해제</button>}
    </div>
  )
}
