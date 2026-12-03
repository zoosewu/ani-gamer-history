import { HttpClient } from '@/sync/http'

// 作者的其他專案：依 apex-code 的 API 讀取，不要把清單寫死在本專案
// https://github.com/zoosewu/apex-code/blob/main/docs/API.md
export const PROJECTS_API = 'https://zoosewu.github.io/apex-code/api/v1/projects.json'
export const PORTFOLIO_URL = 'https://zoosewu.github.io/apex-code/'
export const SELF_ID = 'ani-gamer-history'
// API 建議用戶端快取約一天
const CACHE_TTL = 24 * 60 * 60 * 1000

export interface OtherProject {
  id: string
  name: string
  tagline: string
  platforms: string[]
  repo: string
  cover: string | null
}

const PLATFORM_LABELS: Record<string, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  browser: '瀏覽器',
  vscode: 'VS Code',
  docker: 'Docker'
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// 介面是繁體中文，多語系欄位取 zh-TW，沒有時退回 en
const localized = (value: unknown): string => {
  if (!isRecord(value)) return ''
  const text = value['zh-TW'] ?? value.en
  return typeof text === 'string' ? text : ''
}

// 未知的平台略過，不顯示原始值
export const platformLabels = (platforms: string[]): string =>
  platforms.flatMap((platform) => PLATFORM_LABELS[platform] ?? []).join(' · ')

// 保持 API 的順序、排除本專案；格式不對的項目略過，整份格式不對就回傳 null
export const parseProjects = (value: unknown): OtherProject[] | null => {
  if (!isRecord(value) || !Array.isArray(value.projects)) return null
  return value.projects.flatMap((project: unknown): OtherProject[] => {
    if (!isRecord(project) || typeof project.id !== 'string' || typeof project.name !== 'string') return []
    if (project.id === SELF_ID) return []
    const links = isRecord(project.links) ? project.links : {}
    if (typeof links.repo !== 'string') return []
    const screenshots = Array.isArray(project.screenshots) ? project.screenshots : []
    const cover = isRecord(screenshots[0]) ? localized(screenshots[0].src) : ''
    return [{
      id: project.id,
      name: project.name,
      tagline: localized(project.tagline),
      platforms: Array.isArray(project.platforms) ? project.platforms.filter((item): item is string => typeof item === 'string') : [],
      repo: links.repo,
      cover: cover === '' ? null : cover
    }]
  })
}

export interface ProjectsCache {
  fetchedAt: number
  projects: OtherProject[]
}

export interface CacheStore {
  read: () => unknown
  write: (cache: ProjectsCache) => void
}

const parseCache = (value: unknown): ProjectsCache | null => {
  if (!isRecord(value) || typeof value.fetchedAt !== 'number' || !Array.isArray(value.projects)) return null
  return value as unknown as ProjectsCache
}

// 讀取失敗時沿用上次快取；完全沒有資料時回傳空陣列，畫面就整個區塊不顯示
export const loadOtherProjects = async (http: HttpClient, store: CacheStore, now = Date.now()): Promise<OtherProject[]> => {
  const cache = parseCache(store.read())
  if (cache !== null && now - cache.fetchedAt < CACHE_TTL) return cache.projects
  try {
    const response = await http({ method: 'GET', url: PROJECTS_API })
    if (response.status !== 200) throw new Error(String(response.status))
    const projects = parseProjects(JSON.parse(response.text))
    if (projects === null) throw new Error('format')
    store.write({ fetchedAt: now, projects })
    return projects
  } catch {
    return cache?.projects ?? []
  }
}
