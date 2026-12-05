import { lazy, Suspense, useEffect, useState } from 'react'
import { ControlsGuide } from '../ui/ControlsGuide'
import { ClockConsole } from '../ui/ClockConsole'
import { ResidentInspector } from '../ui/ResidentInspector'
import type { PersonId, Position } from '../domain/agents/person'
import { useCloudAccount } from './useCloudAccount'
import { useSimulation } from './useSimulation'
import { WorldSpeed } from '../ui/WorldSpeed'
import { isReactingToFire } from '../domain/world/fire'
import type { DivineTool } from '../domain/world/environment'
import { DivineTools } from '../ui/DivineTools'
import { IslandBoundary } from './IslandBoundary'

const Island = lazy(() => import('../renderer/Island'))

export function App() {
  const account = useCloudAccount()
  if (!account.ready) return <main className="eden"><p>저장한 섬을 확인하는 중…</p></main>
  return <IslandGame key={account.userId ?? 'guest'} account={account} />
}

function IslandGame({ account }: { account: ReturnType<typeof useCloudAccount> }) {
  const { snapshot, error, send, retry, saveStatus, editNotice, strikes, save } = useSimulation(account.backend)
  const [menuOpen, setMenuOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<PersonId | null>(null)
  const [tool, setTool] = useState<DivineTool | null>(null)
  function selectTool(next: DivineTool | null) {
    setTool(next)
    if (next) setMenuOpen(false)
  }
  function paint(points: readonly Position[]) {
    if (tool) send({ type: 'DIVINE_EDIT', tool, points })
  }
  useEffect(() => {
    if (!tool || menuOpen) return
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') setTool(null) }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [tool, menuOpen])
  const evacuating = tool ? snapshot?.world.people.filter((person) => person.walk && isReactingToFire(person)).length : 0
  return (
    <main className="eden">
      <header className="brand">
        <h1>Project.Eden</h1>
        <p>살아 움직이는 섬</p>
      </header>
      <section className="clock-panel" aria-label="시계와 시간 조작">
        <ClockConsole menuOpen={menuOpen} setMenuOpen={setMenuOpen} speedButtons={
          <WorldSpeed speed={snapshot?.speed ?? null} error={error} send={send} retry={retry} />
        } />
        <div id="eden-extra-menu" hidden={!menuOpen}>
          {account.userId ? (
            <div className="save-controls">
              <p>{saveStatus.message ?? (saveStatus.savedAt ? 'Google 계정에 자동 저장됐어요.' : 'Google 계정으로 연결됐어요.')}</p>
              <div className="save-actions">
                <button type="button" disabled={saveStatus.busy} onClick={async () => { await save(); await account.signOut() }}>로그아웃</button>
              </div>
              {account.message && <p role="status">{account.message}</p>}
            </div>
          ) : (
            <>
              {account.googleReady && (
                <div className="save-controls">
                  <div className="save-actions">
                    <button type="button" disabled={!snapshot || saveStatus.busy} onClick={() => void account.signIn(save)}>Google로 로그인</button>
                  </div>
                  {account.message && <p role="status">{account.message}</p>}
                </div>
              )}
            </>
          )}
          {snapshot && <details className="divine-tools">
            <summary>신의 손</summary>
            <DivineTools tool={tool} select={selectTool} />
          </details>}
          {snapshot && <ResidentInspector world={snapshot.world} selectedId={selectedId} onSelect={setSelectedId} />}
          <ControlsGuide />
        </div>
        {!account.userId && saveStatus.message && <p className="save-notice" role="status">{saveStatus.message}</p>}
      </section>
      {tool && !menuOpen && <aside className="divine-tools active-brush" aria-label="선택한 신의 손 도구">
        <p>{evacuating ? `주민 ${evacuating}명이 불길에서 대피 중이에요.` : '섬을 클릭하거나 드래그하세요.'}</p>
        <DivineTools tool={tool} select={selectTool} />
        {editNotice && <p role="status">{editNotice}</p>}
      </aside>}
      <section className="island-panel" aria-label="3D 섬">
        <IslandBoundary>
          <Suspense fallback={<p className="scene-status" role="status">섬을 불러오는 중…</p>}>
            <Island
              world={snapshot?.world}
              tool={menuOpen ? null : tool}
              onPaint={paint}
              strikes={strikes}
              people={snapshot?.world.people ?? []}
              selectedId={menuOpen ? selectedId : null}
              menuOpen={menuOpen}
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
