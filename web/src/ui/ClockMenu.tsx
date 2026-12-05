import { useRef, useState, type ReactNode } from 'react'

export const clockTypes = [
  ['clock', '현재 시각'], ['timer', '타이머'], ['pomodoro', '뽀모도로'],
] as const

export type ClockType = typeof clockTypes[number][0]

export function ClockMenu({ speedButtons, mode, select }: {
  speedButtons: ReactNode
  mode: ClockType
  select: (type: ClockType) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)

  function show(index: number) {
    const element = scroller.current
    if (!element) return
    element.scrollTo({ left: element.clientWidth * index })
  }

  return (
    <div className="clock-menu">
      <div
        className="clock-menu-pages"
        role="group"
        aria-label="시계 메뉴"
        ref={scroller}
        onScroll={(event) => {
          const element = event.currentTarget
          setPage(element.scrollLeft >= element.clientWidth / 2 ? 1 : 0)
        }}
        tabIndex={0}
      >
        <div className="clock-menu-page" inert={page !== 0}>{speedButtons}</div>
        <div className="clock-menu-page" inert={page !== 1}>
          <div className="clock-type-buttons" role="group" aria-label="시계 유형">
            {clockTypes.map(([type, label]) => (
              <button type="button" key={type} aria-pressed={mode === type} onClick={() => select(type)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <button
        className="clock-menu-arrow"
        type="button"
        aria-label={page === 0 ? '시계 유형 보기' : '배속 보기'}
        title={page === 0 ? '시계 유형 보기' : '배속 보기'}
        onClick={() => show(page === 0 ? 1 : 0)}
      >
        <span aria-hidden="true">{page === 0 ? '›' : '‹'}</span>
      </button>
    </div>
  )
}
