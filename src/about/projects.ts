import { HttpClient } from '@/sync/http'

// 作者的其他專案：依 apex-code 的 API 讀取，不要把清單寫死在本專案
// https://github.com/zoosewu/apex-code/blob/main/docs/API.md
export const PROJECTS_API = 'https://zoosewu.github.io/apex-code/api/v1/projects.json'
export const PORTFOLIO_URL = 'https://zoosewu.github.io/apex-code/'
export const SELF_ID = 'ani-gamer-history'
// 快取超過一天才在背景重新讀取（API.md「快取：先顯示上次的資料」）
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
    // 封面用 320×200 的小圖，不用 screenshots 的原圖
    const cover = isRecord(project.thumbnail) ? localized(project.thumbnail.src) : ''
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

// 快取存 API 回傳的原始 JSON，顯示時才挑語言、排除本專案：更新腳本後不用重新讀取
export interface ProjectsCache {
  at: number
  data: unknown
}

export interface CacheStore {
  read: () => unknown
  write: (cache: ProjectsCache) => void
}

const readCache = (store: CacheStore): { at: number, projects: OtherProject[] } | null => {
  const value = store.read()
  if (!isRecord(value) || typeof value.at !== 'number') return null
  const projects = parseProjects(value.data)
  return projects === null ? null : { at: value.at, projects }
}

// 打開畫面時馬上顯示的內容：有快取就用，不管多舊；沒有快取時是 null
export const cachedProjects = (store: CacheStore): OtherProject[] | null => readCache(store)?.projects ?? null

// 沒有快取或快取超過一天時重新讀取。成功就寫入快取並回傳新清單；
// 不需要更新或讀取失敗都回傳 null，畫面維持原樣，不顯示錯誤
export const refreshProjects = async (http: HttpClient, store: CacheStore, now = Date.now()): Promise<OtherProject[] | null> => {
  const cache = readCache(store)
  if (cache !== null && now - cache.at < CACHE_TTL) return null
  try {
    const response = await http({ method: 'GET', url: PROJECTS_API })
    if (response.status !== 200) return null
    const data: unknown = JSON.parse(response.text)
    const projects = parseProjects(data)
    // 確認格式正確才覆蓋快取
    if (projects === null) return null
    store.write({ at: now, data })
    return projects
  } catch {
    return null
  }
}
