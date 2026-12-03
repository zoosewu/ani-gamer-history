// 版本號比對：GitHub Release 的 tag 可能有 v 開頭，比對前先去掉
export const normalizeVersion = (value: string): string => value.trim().replace(/^v/i, '')

const parts = (value: string): number[] | null => {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(normalizeVersion(value))
  return match === null ? null : match.slice(1).map(Number)
}

// latest 比 current 新才回傳 true；任一邊無法解析時視為沒有新版本
export const isNewerVersion = (latest: string, current: string): boolean => {
  const a = parts(latest)
  const b = parts(current)
  if (a === null || b === null) return false
  for (let index = 0; index < 3; index++) {
    if (a[index] !== b[index]) return a[index] > b[index]
  }
  return false
}
