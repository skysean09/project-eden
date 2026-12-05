import { lazy, Suspense } from 'react'
import { Clock } from '../ui/Clock'
import { WorldTime } from '../ui/WorldTime'
import { IslandBoundary } from './IslandBoundary'

const Island = lazy(() => import('../renderer/Island'))

export function App() {
  return (
    <main className="eden">
      <header className="brand">
        <h1>Project.Eden</h1>
        <p>살아움직이는 섬</p>
      </header>
      <section className="clock-panel" aria-label="현지 시각">
        <Clock />
        <WorldTime />
      </section>
      <section className="island-panel" aria-label="3D 섬">
        <IslandBoundary>
          <Suspense fallback={<p className="scene-status" role="status">섬을 불러오는 중…</p>}>
            <Island />
          </Suspense>
        </IslandBoundary>
      </section>
    </main>
  )
}
