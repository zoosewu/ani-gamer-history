import { Anime } from '@/history/types'

// 播放頁：/play/{動畫id}/{線路}/{集數序號}，例如 /play/20270091/1/2
export interface PlayPath {
  seriesId: string
  line: string
  index: string
}

export const parsePlayPath = (path: string): PlayPath | undefined => {
  const match = /^\/play\/(\d+)\/(\d+)\/(\d+)\/?$/.exec(path)
  return match === null ? undefined : { seriesId: match[1], line: match[2], index: match[3] }
}

// 分集清單的連結也是同樣的格式（可能是相對或完整網址）
export const parsePlayHref = (href: string): PlayPath | undefined => {
  try {
    return parsePlayPath(new URL(href, 'https://www.agedm.io').pathname)
  } catch {
    return undefined
  }
}

// 「第02集」→「02」；「PV」「OVA」這類沒有集數的照原樣
export const parseEpisodeLabel = (label: string): string => {
  const text = label.trim()
  return /^第\s*(.+?)\s*[集话話]$/.exec(text)?.[1] ?? text
}

// og:title 是「系列名 - AGE动漫」
export const parseSeriesTitle = (ogTitle: string): string => ogTitle.replace(/\s*-\s*AGE动漫\s*$/, '').trim()

export interface AgedmInfo extends PlayPath {
  title: string
  episode: string
  cover: string
}

export const toAnimeRecord = (info: AgedmInfo, progress: { currentTime: number, duration: number }, now = Date.now()): Anime => ({
  source: 'agedm',
  id: `${info.seriesId}/${info.line}/${info.index}`,
  seriesId: info.seriesId,
  title: info.title,
  timestamp: now,
  episode: info.episode,
  episodePicUrl: info.cover,
  animePicUrl: info.cover,
  videoWatchTime: Number.isFinite(progress.currentTime) ? progress.currentTime : 0,
  videoTotalTime: Number.isFinite(progress.duration) ? progress.duration : 0
})

// 紀錄看到的那一集：同一部、同一個集數序號，不分線路（各線路的集數序號相同）
export const matchesEpisode = (record: Anime, path: PlayPath): boolean => {
  const recorded = parsePlayPath(`/play/${record.id}`)
  return recorded !== undefined && recorded.seriesId === path.seriesId && recorded.index === path.index
}

// 播放器 iframe 送給上層頁面的進度
export const PROGRESS_MESSAGE = 'agh-progress'

export interface ProgressMessage {
  type: typeof PROGRESS_MESSAGE
  currentTime: number
  duration: number
}

export const readProgressMessage = (data: unknown): ProgressMessage | undefined => {
  if (typeof data !== 'object' || data === null) return undefined
  const { type, currentTime, duration } = data as Record<string, unknown>
  if (type !== PROGRESS_MESSAGE || typeof currentTime !== 'number' || typeof duration !== 'number') return undefined
  return { type, currentTime, duration }
}
