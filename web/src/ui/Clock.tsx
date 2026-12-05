import { useEffect, useState } from 'react'
import { formatClock } from './time'

export function Clock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const refresh = () => setNow(new Date())
    const interval = window.setInterval(refresh, 250)
    document.addEventListener('visibilitychange', refresh)

    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const display = formatClock(now)
  const [hours, minutes, seconds] = display.time.split(':')

  return (
    <>
      <p className="clock-date">{display.date}</p>
      <time className="clock-time" dateTime={now.toISOString()} aria-label={display.time}>
        {hours}:{minutes}<span aria-hidden="true">:{seconds}</span>
      </time>
    </>
  )
}
