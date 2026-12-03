import { describe, expect, it } from 'vitest'
import { formatRelativeTime } from './format'

describe('formatRelativeTime', () => {
  const now = new Date(2026, 11, 3, 20, 0)
  it('今天、昨天用相對日期，其餘顯示日期', () => {
    expect(formatRelativeTime(new Date(2026, 11, 3, 14, 31).getTime(), now)).toBe('今天 14:31')
    expect(formatRelativeTime(new Date(2026, 11, 2, 9, 5).getTime(), now)).toBe('昨天 09:05')
    expect(formatRelativeTime(new Date(2026, 10, 30, 23, 0).getTime(), now)).toBe('2026/11/30 23:00')
  })
  it('跨月的昨天', () => {
    expect(formatRelativeTime(new Date(2026, 10, 30, 8, 0).getTime(), new Date(2026, 11, 1, 1, 0))).toBe('昨天 08:00')
  })
})
