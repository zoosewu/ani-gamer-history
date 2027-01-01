import { describe, expect, it } from 'vitest'
import { Anime } from '@/history/types'
import { matchesEpisode, parseEpisodeLabel, parsePlayHref, parsePlayPath, parseSeriesTitle, readProgressMessage, toAnimeRecord } from './parse'

describe('網址', () => {
  it('播放頁：動畫id、線路、集數序號', () => {
    expect(parsePlayPath('/play/20270091/1/2')).toEqual({ seriesId: '20270091', line: '1', index: '2' })
    expect(parsePlayPath('/play/20270091/1')).toBeUndefined()
    expect(parsePlayPath('/detail/20270091')).toBeUndefined()
  })

  it('分集清單的連結可以是相對或完整網址', () => {
    expect(parsePlayHref('/play/20270091/3/2')).toEqual({ seriesId: '20270091', line: '3', index: '2' })
    expect(parsePlayHref('http://www.agedm.io/play/1/2/3')).toEqual({ seriesId: '1', line: '2', index: '3' })
    expect(parsePlayHref('javascript:;')).toBeUndefined()
  })
})

describe('文字', () => {
  it('集數去掉「第…集」，沒有集數的照原樣', () => {
    expect(parseEpisodeLabel('第02集')).toBe('02')
    expect(parseEpisodeLabel(' 第1集 ')).toBe('1')
    expect(parseEpisodeLabel('第13话')).toBe('13')
    expect(parseEpisodeLabel('PV')).toBe('PV')
  })

  it('系列名取 og:title 去掉網站名稱', () => {
    expect(parseSeriesTitle('迪士尼 扭曲仙境 SAVANACLAW篇 - AGE动漫')).toBe('迪士尼 扭曲仙境 SAVANACLAW篇')
    expect(parseSeriesTitle('只有名稱')).toBe('只有名稱')
  })
})

describe('紀錄', () => {
  const info = { seriesId: '20270091', line: '1', index: '2', title: '扭曲仙境', episode: '02', cover: 'https://example.com/cover.jpg' }

  it('組出 agedm 的紀錄，id 可以組回播放頁網址', () => {
    expect(toAnimeRecord(info, { currentTime: 30, duration: NaN }, 1000)).toEqual({
      source: 'agedm',
      id: '20270091/1/2',
      seriesId: '20270091',
      title: '扭曲仙境',
      timestamp: 1000,
      episode: '02',
      episodePicUrl: 'https://example.com/cover.jpg',
      animePicUrl: 'https://example.com/cover.jpg',
      videoWatchTime: 30,
      videoTotalTime: 0
    })
  })

  it('比對集數不分線路，不同動畫或不同集不算', () => {
    const record = { id: '20270091/1/2' } as unknown as Anime
    expect(matchesEpisode(record, { seriesId: '20270091', line: '3', index: '2' })).toBe(true)
    expect(matchesEpisode(record, { seriesId: '20270091', line: '1', index: '1' })).toBe(false)
    expect(matchesEpisode(record, { seriesId: '1', line: '1', index: '2' })).toBe(false)
  })
})

describe('播放器 iframe 的訊息', () => {
  it('只接受格式正確的進度', () => {
    expect(readProgressMessage({ type: 'agh-progress', currentTime: 1, duration: 2 })).toEqual({ type: 'agh-progress', currentTime: 1, duration: 2 })
    expect(readProgressMessage({ action: 'fullscreenWeb' })).toBeUndefined()
    expect(readProgressMessage({ type: 'agh-progress', currentTime: '1', duration: 2 })).toBeUndefined()
    expect(readProgressMessage('agh-progress')).toBeUndefined()
  })
})
