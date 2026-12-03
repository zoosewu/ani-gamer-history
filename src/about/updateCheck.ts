import { HttpClient } from '@/sync/http'
import { normalizeVersion } from './version'

export const RELEASES_API = 'https://api.github.com/repos/zoosewu/ani-gamer-history/releases/latest'
// 自動檢查時，距離上次檢查不到這段時間就沿用上次的結果，避免頻繁打 GitHub API
export const AUTO_CHECK_INTERVAL = 60 * 60 * 1000

export interface UpdateCheckState {
  autoCheck: boolean
  lastCheckedAt: number | null
  latestVersion: string | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const parseUpdateCheckState = (value: unknown): UpdateCheckState => {
  if (!isRecord(value)) return { autoCheck: true, lastCheckedAt: null, latestVersion: null }
  return {
    autoCheck: value.autoCheck !== false,
    lastCheckedAt: typeof value.lastCheckedAt === 'number' ? value.lastCheckedAt : null,
    latestVersion: typeof value.latestVersion === 'string' ? value.latestVersion : null
  }
}

// 從 GitHub 的最新 Release 取得版本號（不含 v）
export const fetchLatestVersion = async (http: HttpClient): Promise<string> => {
  const response = await http({ method: 'GET', url: RELEASES_API, headers: { Accept: 'application/vnd.github+json' } })
  if (response.status !== 200) throw new Error(`GitHub 回應 ${response.status}`)
  const body: unknown = JSON.parse(response.text)
  if (!isRecord(body) || typeof body.tag_name !== 'string') throw new Error('GitHub 回應的格式不正確')
  return normalizeVersion(body.tag_name)
}
