import { lazy, Suspense, useState } from 'react'
import { Clock } from '../ui/Clock'
import { ResidentInspector } from '../ui/ResidentInspector'
import type { PersonId } from '../domain/agents/person'
import { useSimulation } from './useSimulation'
import { SaveControls } from '../ui/SaveControls'
import { WorldSpeed } from '../ui/WorldSpeed'
import { IslandBoundary } from './IslandBoundary'

const Island = lazy(() => import('../renderer/Island'))

export function App() {
  const { snapshot, error, send, retry, saveStatus, save, exportFile, replace, recover } = useSimulation()
  const [selectedId, setSelectedId] = useState<PersonId | null>(null)
  return (
    <main className="eden">
      <header className="brand">
        <h1>Project.Eden</h1>
        <p>살아 움직이는 섬</p>
      </header>
      <section className="clock-panel" aria-label="현지 시각">
        <Clock />
        <WorldSpeed speed={snapshot?.speed ?? null} error={error} send={send} retry={retry} />
        <SaveControls status={saveStatus} ready={!!snapshot && !error} save={save} exportFile={exportFile} replace={replace} recover={recover} />
        {snapshot && <ResidentInspector world={snapshot.world} selectedId={selectedId} onSelect={setSelectedId} />}
      </section>
      <section className="island-panel" aria-label="3D 섬">
        <IslandBoundary>
          <Suspense fallback={<p className="scene-status" role="status">섬을 불러오는 중…</p>}>
            <Island
              people={snapshot?.world.people ?? []}
              selectedId={selectedId}
              speed={snapshot?.speed ?? 1}
              paused={snapshot ? snapshot.pausedBy.length > 0 : true}
              onSelect={setSelectedId}
            />
          </Suspense>
        </IslandBoundary>
      </section>
    </main>
  )
}
