import { Anime, SHARED_BUCKET } from '@/history/types'
import { isRemoved } from '@/history/merge'
import { sourceOf } from '@/history/source'
import { describeProgress } from '@/history/time'
import { isMarkerVisible } from '@/preferences/preferences'
import { store } from '../redux/store'
import { recordWatch } from '../redux/animeHistorySlice'
import { AgedmInfo, matchesEpisode, parseEpisodeLabel, parsePlayHref, parsePlayPath, parseSeriesTitle, readProgressMessage, toAnimeRecord } from './parse'
import '@/pages/marker.css'
import './AgedmIndex.css'

// 腳本插入的元素都帶這個屬性，方便整批移除
const OWN = 'data-agh'
const SIGNATURE = 'data-agh-bookmark'
const EPISODE_LINK = 'a.video_detail_spisode_link'

export default (): void => {
  trackPlayback()
  render()
  store.subscribe(render)
}

const meta = (property: string): string =>
  document.querySelector(`meta[property="${property}"]`)?.getAttribute('content')?.trim() ?? ''

// 播放頁的動畫資訊：集數取分集清單上目前這一集的文字
const readPlayInfo = (): AgedmInfo | undefined => {
  const path = parsePlayPath(window.location.pathname)
  if (path === undefined) return undefined
  const title = parseSeriesTitle(meta('og:title'))
  if (title === '') return undefined
  const current = [...document.querySelectorAll<HTMLAnchorElement>(EPISODE_LINK)].find((link) => {
    const target = parsePlayHref(link.getAttribute('href') ?? '')
    return target !== undefined && target.line === path.line && target.index === path.index
  })
  const label = current?.textContent ?? ''
  return { ...path, title, episode: label.trim() === '' ? path.index : parseEpisodeLabel(label), cover: meta('og:image') }
}

// 影片在跨網域的播放器 iframe 裡，由同一份腳本在 iframe 內回報進度（見 playerRelay.ts）
const trackPlayback = (): void => {
  const info = readPlayInfo()
  if (info === undefined) return
  let started = false
  window.addEventListener('message', (event) => {
    const frame = document.querySelector<HTMLIFrameElement>('#iframeForVideo')
    if (frame === null || event.source !== frame.contentWindow) return
    const progress = readProgressMessage(event.data)
    if (progress === undefined) return
    store.dispatch(recordWatch({ userId: SHARED_BUCKET, anime: toAnimeRecord(info, progress), isStart: !started }))
    started = true
  })
}

// 要畫書籤的紀錄；設定關閉標記時回傳空陣列，已畫上的書籤會在下次重畫時移除
const agedmRecords = (): Anime[] => {
  const { animeHistory, preferences } = store.getState()
  if (!isMarkerVisible(preferences, 'agedm')) return []
  return (animeHistory[SHARED_BUCKET] ?? []).filter((anime) => sourceOf(anime) === 'agedm' && !isRemoved(anime))
}

// 詳細頁、播放頁的分集清單：上次看到的那一集掛上書籤（每條線路都標）
const render = (): void => {
  const records = agedmRecords()
  document.querySelectorAll<HTMLAnchorElement>(EPISODE_LINK).forEach((link) => {
    const item = link.parentElement
    const path = parsePlayHref(link.getAttribute('href') ?? '')
    if (item === null || path === undefined) return
    const record = records.find((anime) => matchesEpisode(anime, path))
    const signature = record === undefined ? '' : `${record.episode}|${describeProgress(record)}`
    // 內容沒變就不動 DOM：播放中每秒都會觸發一次
    if ((item.getAttribute(SIGNATURE) ?? '') === signature) return
    item.setAttribute(SIGNATURE, signature)

    item.querySelectorAll(`[${OWN}]`).forEach((node) => node.remove())
    item.classList.toggle('agh-episode-bookmarked', record !== undefined)
    if (record === undefined) return
    const bookmark = document.createElement('span')
    bookmark.className = 'agh-bookmark'
    bookmark.setAttribute(OWN, '')
    bookmark.title = `本機紀錄・第 ${record.episode} 集・看到 ${describeProgress(record)}`
    item.append(bookmark)
  })
}
