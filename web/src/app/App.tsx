import { lazy, Suspense, useState } from 'react'
import { ControlsGuide } from '../ui/ControlsGuide'
import { ClockConsole } from '../ui/ClockConsole'
import { ResidentInspector } from '../ui/ResidentInspector'
import type { PersonId } from '../domain/agents/person'
import { useCloudAccount } from './useCloudAccount'
import { useSimulation } from './useSimulation'
import { WorldSpeed } from '../ui/WorldSpeed'
import { DivineTools } from '../ui/DivineTools'
import { IslandBoundary } from './IslandBoundary'

const Island = lazy(() => import('../renderer/Island'))

export function App() {
  const account = useCloudAccount()
  if (!account.ready) return <main className="eden"><p>저장한 섬을 확인하는 중…</p></main>
  return <IslandGame key={account.userId ?? 'guest'} account={account} />
}

function IslandGame({ account }: { account: ReturnType<typeof useCloudAccount> }) {
  const { snapshot, error, send, retry, saveStatus, editNotice, save } = useSimulation(account.backend)
  const [menuOpen, setMenuOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<PersonId | null>(null)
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
          {snapshot && <DivineTools world={snapshot.world} send={send} notice={editNotice} />}
          {snapshot && <ResidentInspector world={snapshot.world} selectedId={selectedId} onSelect={setSelectedId} />}
          <ControlsGuide />
        </div>
        {!account.userId && saveStatus.message && <p className="save-notice" role="status">{saveStatus.message}</p>}
      </section>
      <section className="island-panel" aria-label="3D 섬">
        <IslandBoundary>
          <Suspense fallback={<p className="scene-status" role="status">섬을 불러오는 중…</p>}>
            <Island
              world={snapshot?.world}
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
