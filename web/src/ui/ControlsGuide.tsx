import { useState } from 'react'

const guideKey = 'eden:guide-seen:v1'

export function ControlsGuide() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(guideKey) !== 'seen'
    } catch {
      return true
    }
  })

  function toggle() {
    if (open) {
      try {
        localStorage.setItem(guideKey, 'seen')
      } catch {
        // Closing the guide still works for this visit.
      }
    }
    setOpen(!open)
  }

  return (
    <div className="controls-guide">
      <button type="button" aria-expanded={open} aria-controls="eden-guide" onClick={toggle}>조작 안내</button>
      {open && (
        <dl id="eden-guide" aria-label="처음 둘러보기">
          <div>
            <dt>섬 둘러보기</dt>
            <dd>마우스 오른쪽 버튼으로 드래그하면 회전하고, 휠로 확대·축소해요.</dd>
            <dd>터치 화면에서는 한 손가락으로 돌리고, 두 손가락을 벌리거나 모아 크기를 바꿔요.</dd>
          </div>
          <div>
            <dt>주민 살펴보기</dt>
            <dd>섬 위의 주민을 누르거나 <strong>주민 7명</strong>을 열면 최근 행동을 볼 수 있어요.</dd>
          </div>
          <div>
            <dt>시계 바꾸기</dt>
            <dd>시계 아래 버튼 줄을 옆으로 밀면 타이머와 뽀모도로를 고를 수 있어요.</dd>
          </div>
        </dl>
      )}
    </div>
  )
}
