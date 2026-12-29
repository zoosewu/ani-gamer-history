import { describe, expect, it } from 'vitest'
import { CacheStore, cachedProjects, parseProjects, platformLabels, refreshProjects } from './projects'

const project = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  name: id.toUpperCase(),
  tagline: { 'zh-TW': `${id} 中文`, en: `${id} en` },
  platforms: ['windows', 'macos'],
  links: { repo: `https://github.com/zoosewu/${id}` },
  thumbnail: { src: { 'zh-TW': `https://example.com/${id}-zh.jpg?v=1`, en: `https://example.com/${id}.jpg?v=1` }, width: 320, height: 200 },
  screenshots: [{ src: { 'zh-TW': `https://example.com/${id}-zh.png`, en: `https://example.com/${id}.png` } }],
  ...extra
})

describe('parseProjects', () => {
  it('保持 API 順序並排除本專案', () => {
    const projects = parseProjects({ projects: [project('b'), project('ani-gamer-history'), project('a')] })
    expect(projects?.map((item) => item.id)).toEqual(['b', 'a'])
  })

  it('取繁體中文的介紹，封面用 thumbnail 小圖', () => {
    const [first] = parseProjects({ projects: [project('a')] }) ?? []
    expect(first).toEqual({
      id: 'a',
      name: 'A',
      tagline: 'a 中文',
      platforms: ['windows', 'macos'],
      repo: 'https://github.com/zoosewu/a',
      cover: 'https://example.com/a-zh.jpg?v=1'
    })
  })

  it('缺少中文時退回英文；thumbnail 是 null 或沒有這個欄位時沒有封面，不改用原圖', () => {
    const [first, second] = parseProjects({ projects: [project('a', { tagline: { en: 'only en' }, thumbnail: null }), project('b', { thumbnail: undefined })] }) ?? []
    expect(first.tagline).toBe('only en')
    expect(first.cover).toBeNull()
    expect(second.cover).toBeNull()
  })

  it('略過格式不對的項目，整份格式不對回傳 null', () => {
    expect(parseProjects({ projects: [{ id: 'x' }, project('a')] })?.map((item) => item.id)).toEqual(['a'])
    expect(parseProjects({ nope: true })).toBeNull()
    expect(parseProjects(null)).toBeNull()
  })
})

describe('platformLabels', () => {
  it('轉成顯示名稱並略過未知平台', () => {
    expect(platformLabels(['windows', 'macos', 'toaster', 'browser'])).toBe('Windows · macOS · 瀏覽器')
  })
})

describe('快取：先顯示上次的資料', () => {
  const DAY = 24 * 3600e3
  const data = { projects: [project('a')] }
  const body = JSON.stringify(data)
  const memory = (initial: unknown = null): CacheStore & { value: unknown } => {
    const store = { value: initial, read: () => store.value, write: (cache: unknown) => { store.value = cache } }
    return store
  }
  const offline = async (): Promise<never> => { throw new Error('offline') }
  const noRequest = async (): Promise<never> => { throw new Error('不應該發請求') }

  it('有快取就馬上拿到，不管多舊；沒有快取或格式不對是 null', () => {
    expect(cachedProjects(memory({ at: 0, data }))?.map((item) => item.id)).toEqual(['a'])
    expect(cachedProjects(memory())).toBeNull()
    // 舊版存的是處理過的清單，不是原始 JSON
    expect(cachedProjects(memory({ fetchedAt: 0, projects: [{ id: 'old' }] }))).toBeNull()
  })

  it('快取存原始 JSON，顯示時才排除本專案', async () => {
    const store = memory()
    const raw = { projects: [project('ani-gamer-history'), project('a')], extra: 'kept' }
    const projects = await refreshProjects(async () => ({ status: 200, text: JSON.stringify(raw) }), store, 1000)
    expect(projects?.map((item) => item.id)).toEqual(['a'])
    expect(store.value).toEqual({ at: 1000, data: raw })
  })

  it('沒有快取時讀取', async () => {
    const store = memory()
    expect((await refreshProjects(async () => ({ status: 200, text: body }), store, 5))?.map((item) => item.id)).toEqual(['a'])
  })

  it('快取在一天內不發請求', async () => {
    expect(await refreshProjects(noRequest, memory({ at: 0, data }), DAY - 1)).toBeNull()
  })

  it('快取超過一天時重新讀取並覆蓋', async () => {
    const store = memory({ at: 0, data: { projects: [] } })
    expect((await refreshProjects(async () => ({ status: 200, text: body }), store, DAY + 1))?.map((item) => item.id)).toEqual(['a'])
    expect(store.value).toEqual({ at: DAY + 1, data })
  })

  it('讀取失敗、狀態碼不對或格式不對時回傳 null，快取不變', async () => {
    const cache = { at: 0, data }
    for (const http of [offline, async () => ({ status: 500, text: body }), async () => ({ status: 200, text: '{"bad":1}' }), async () => ({ status: 200, text: 'not json' })]) {
      const store = memory(cache)
      expect(await refreshProjects(http, store, 10 * DAY)).toBeNull()
      expect(store.value).toBe(cache)
    }
  })
})
