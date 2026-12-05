import { expect, test } from 'vitest'
import { formatClock } from '../../src/ui/time'

test('formats local midnight in 24-hour time', () => {
  expect(formatClock(new Date(2026, 11, 5, 0, 4, 8))).toEqual({
    time: '00:04:08',
    date: '12월 5일 토요일',
  })
})
