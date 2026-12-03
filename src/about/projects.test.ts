import { describe, expect, it } from 'vitest'
import { CacheStore, loadOtherProjects, parseProjects, platformLabels } from './projects'

const project = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  name: id.toUpperCase(),
  tagline: { 'zh-TW': `${id} 中文`, en: `${id} en` },
  platforms: ['windows', 'macos'],
  links: { repo: `https://github.com/zoosewu/${id}` },
  screenshots: [{ src: { 'zh-TW': `https://example.com/${id}-zh.png`, en: `https://example.com/${id}.png` } }],
  ...extra
})

describe('parseProjects', () => {
  it('保持 API 順序並排除本專案', () => {
    const projects = parseProjects({ projects: [project('b'), project('ani-gamer-history'), project('a')] })
    expect(projects?.map((item) => item.id)).toEqual(['b', 'a'])
  })

  it('取繁體中文的介紹與封面', () => {
    const [first] = parseProjects({ projects: [project('a')] }) ?? []
    expect(first).toEqual({
      id: 'a',
      name: 'A',
      tagline: 'a 中文',
      platforms: ['windows', 'macos'],
      repo: 'https://github.com/zoosewu/a',
      cover: 'https://example.com/a-zh.png'
    })
  })

  it('缺少中文時退回英文，沒有截圖時沒有封面', () => {
    const [first] = parseProjects({ projects: [project('a', { tagline: { en: 'only en' }, screenshots: [] })] }) ?? []
    expect(first.tagline).toBe('only en')
    expect(first.cover).toBeNull()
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

describe('loadOtherProjects', () => {
  const body = JSON.stringify({ projects: [project('a')] })
  const memory = (initial: unknown = null): CacheStore & { value: unknown } => {
    const store = { value: initial, read: () => store.value, write: (cache: unknown) => { store.value = cache } }
    return store
  }

  it('讀取成功時寫入快取', async () => {
    const store = memory()
    const projects = await loadOtherProjects(async () => ({ status: 200, text: body }), store, 1000)
    expect(projects.map((item) => item.id)).toEqual(['a'])
    expect(store.value).toEqual({ fetchedAt: 1000, projects })
  })

  it('一天內直接用快取，不發請求', async () => {
    const store = memory({ fetchedAt: 0, projects: [{ id: 'cached' }] })
    const projects = await loadOtherProjects(async () => { throw new Error('不應該發請求') }, store, 60_000)
    expect(projects).toEqual([{ id: 'cached' }])
  })

  it('讀取失敗時沿用過期的快取，沒有快取就回傳空陣列', async () => {
    const fail = async (): Promise<never> => { throw new Error('offline') }
    const stale = memory({ fetchedAt: 0, projects: [{ id: 'cached' }] })
    expect(await loadOtherProjects(fail, stale, 10 * 24 * 3600e3)).toEqual([{ id: 'cached' }])
    expect(await loadOtherProjects(async () => ({ status: 200, text: '{"bad":1}' }), memory())).toEqual([])
  })
})
