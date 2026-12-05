import { useRef, useState } from 'react'
import type { SaveStatus } from '../app/saveController'
import { readSaveFile, type ValidSave } from '../persistence/saves'

interface Props {
  status: SaveStatus
  ready: boolean
  save: () => Promise<boolean> | undefined
  exportFile: () => Promise<void> | undefined
  replace: (checkpoint: ValidSave) => Promise<boolean> | undefined
  recover: () => Promise<boolean> | undefined
}

export function SaveControls({ status, ready, save, exportFile, replace, recover }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [fileMessage, setFileMessage] = useState<string>()
  const [importing, setImporting] = useState(false)
  const disabled = !ready || status.busy || importing

  async function importFile(file: File) {
    setImporting(true)
    setFileMessage(undefined)
    try {
      const checkpoint = await readSaveFile(file)
      if (!checkpoint) {
        setFileMessage('이 파일을 읽을 수 없어요. 에덴에서 내려받은 저장 파일인지 확인해 주세요.')
        return
      }
      if (!window.confirm('파일에 있는 섬으로 바꿀까요? 지금 섬은 이전 저장으로 남아요.')) return
      if (!await replace(checkpoint)) setFileMessage('파일을 불러오지 못했어요. 지금 섬은 그대로예요.')
      else setFileMessage('파일에 있는 섬을 불러왔어요.')
    } finally {
      setImporting(false)
    }
  }

  async function restoreBackup() {
    if (!window.confirm('이전 저장에서 다시 시작할까요? 지금 섬도 이전 저장으로 남아요.')) return
    setFileMessage(await recover() ? '이전 저장에서 이어왔어요.' : '이전 저장을 불러오지 못했어요.')
  }

  return (
    <details className="save-controls">
      <summary>저장</summary>
      <div className="save-actions">
        <button type="button" disabled={disabled} onClick={() => { setFileMessage(undefined); void save() }}>지금 저장</button>
        <button type="button" disabled={disabled} onClick={() => void exportFile()}>파일로 내려받기</button>
        <button type="button" disabled={disabled} onClick={() => input.current?.click()}>저장 파일 열기</button>
        <button type="button" disabled={disabled || !status.canRecover} onClick={() => void restoreBackup()}>이전 저장 열기</button>
      </div>
      <input ref={input} type="file" hidden accept=".json,application/json" onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void importFile(file)
      }} />
      {status.savedAt && <p>마지막 저장 {new Date(status.savedAt).toLocaleTimeString('ko-KR')}</p>}
      {(fileMessage || status.message) && <p role="status">{fileMessage ?? status.message}</p>}
    </details>
  )
}
