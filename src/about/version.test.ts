import { describe, expect, it } from 'vitest'
import { isNewerVersion, normalizeVersion } from './version'

describe('version', () => {
  it('去掉 tag 的 v 開頭', () => {
    expect(normalizeVersion('v0.11.0')).toBe('0.11.0')
    expect(normalizeVersion('0.11.0')).toBe('0.11.0')
  })

  it('逐位比較，不是字串比較', () => {
    expect(isNewerVersion('v0.10.0', '0.9.9')).toBe(true)
    expect(isNewerVersion('0.10.0', '0.10.0')).toBe(false)
    expect(isNewerVersion('0.9.0', '0.10.0')).toBe(false)
    expect(isNewerVersion('1.0.0', '0.99.99')).toBe(true)
  })

  it('無法解析時當成沒有新版本', () => {
    expect(isNewerVersion('latest', '0.10.0')).toBe(false)
  })
})
