import { describe, expect, it } from 'vitest'
import { Anime, AnimeHistory, FolderHistory, HistorySnapshot } from '@/history/types'
import { createSnapshot, mergeData, mergeHistory, parseSnapshot, SchemaTooNewError } from '@/history/merge'
import { mergeFolderHistory } from '@/history/folders'
import { ConflictError, HistoryAdapter } from './adapter'
import { createSingleFlight, pullFrom, pushTo, syncWith, SyncDeps } from './syncEngine'

const anime = (title: string, timestamp: number): Anime => ({
  id: '1', timestamp, title, episodePicUrl: '', animePicUrl: '', episode: '1', videoWatchTime: 0, videoTotalTime: 0
})

const createLocal = (initial: AnimeHistory, folders: FolderHistory = {}): SyncDeps & { history: AnimeHistory, folders: FolderHistory } => {
  const local = {
    history: mergeHistory(initial),
    folders: mergeFolderHistory(folders),
    getData: () => ({ history: local.history, folders: local.folders }),
    applyData: (data: { history: AnimeHistory, folders: FolderHistory }) => {
      const merged = mergeData({ history: local.history, folders: local.folders }, data)
      local.history = merged.history
      local.folders = merged.folders
    },
    now: () => 42
  }
  return local
}

const folder = (id: string, name: string, time: number): FolderHistory[string][number] =>
  ({ id, name, nameTime: time, order: 1, orderTime: time, createTime: time })

// 記憶體中的 adapter，可以模擬其他裝置在 load 與 save 之間寫入
const createMemoryAdapter = (initial: HistorySnapshot | null, beforeSave: Array<(stored: HistorySnapshot | null) => HistorySnapshot | null> = []): HistoryAdapter & { stored: HistorySnapshot | null, loads: number, saves: number } => {
  let loadedVersion = 0
  let version = 0
  const adapter = {
    stored: initial,
    loads: 0,
    saves: 0,
    load: async () => {
      adapter.loads++
      loadedVersion = version
      return adapter.stored
    },
    save: async (snapshot: HistorySnapshot) => {
      adapter.saves++
      const intercept = beforeSave.shift()
      if (intercept !== undefined) {
        adapter.stored = intercept(adapter.stored)
        version++
      }
      if (loadedVersion !== version) throw new ConflictError()
      adapter.stored = snapshot
      version++
    }
  }
  return adapter
}

describe('pullFrom / pushTo', () => {
  it('pullFrom 合併讀到的資料；沒有資料時回傳 false', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    expect(await pullFrom(createMemoryAdapter(null), local)).toBe(false)
    expect(await pullFrom(createMemoryAdapter(createSnapshot({ alice: [anime('B', 2)] })), local)).toBe(true)
    expect(local.history.alice.map((item) => item.title)).toEqual(['B', 'A'])
  })

  it('pushTo 寫出本機整份資料', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const adapter = createMemoryAdapter(null)
    await pushTo(adapter, local)
    expect(adapter.stored).toEqual(createSnapshot(local.history, 42, local.folders))
  })
})

describe('syncWith', () => {
  it('雲端資料由較新版本建立時丟出錯誤，不合併也不寫回', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const adapter = createMemoryAdapter(null)
    adapter.load = async () => {
      adapter.loads++
      return parseSnapshot({ app: 'ani-gamer-history', schemaVersion: 999, exportedAt: 1, history: { alice: [anime('B', 2)] } })
    }
    await expect(syncWith(adapter, local)).rejects.toThrow(SchemaTooNewError)
    expect(adapter.saves).toBe(0)
    expect(local.history).toEqual(mergeHistory({ alice: [anime('A', 1)] }))
  })

  it('遠端沒有資料時上傳本機資料', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const adapter = createMemoryAdapter(null)
    expect(await syncWith(adapter, local)).toEqual({ pushed: true })
    expect(adapter.stored?.history).toEqual(local.history)
  })

  it('雙方各有新資料時，本機與遠端都變成合併結果', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const adapter = createMemoryAdapter(createSnapshot({ alice: [anime('B', 2)] }))
    expect(await syncWith(adapter, local)).toEqual({ pushed: true })
    expect(local.history.alice.map((item) => item.title)).toEqual(['B', 'A'])
    expect(adapter.stored?.history).toEqual(local.history)
  })

  it('合併後與遠端相同時不寫入', async () => {
    const local = createLocal({})
    const adapter = createMemoryAdapter(createSnapshot({ alice: [anime('B', 2)] }))
    expect(await syncWith(adapter, local)).toEqual({ pushed: false })
    expect(adapter.saves).toBe(0)
    expect(local.history.alice).toHaveLength(1)
  })

  it('紀錄相同、只有資料夾不同時也會上傳，並合併雲端的資料夾', async () => {
    const history = { alice: [anime('A', 1)] }
    const local = createLocal(history, { alice: [folder('f1', '想重看', 5)] })
    const adapter = createMemoryAdapter(createSnapshot(history, 1, { alice: [folder('f2', '神作', 6)] }))
    expect(await syncWith(adapter, local)).toEqual({ pushed: true })
    expect(adapter.stored?.folders.alice.map((item) => item.name)).toEqual(['想重看', '神作'])
    expect(local.folders.alice.map((item) => item.name)).toEqual(['想重看', '神作'])
  })

  it('寫入衝突時重新讀取、合併後再寫入，不遺失其他裝置的資料', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const otherDeviceWrites = (stored: HistorySnapshot | null): HistorySnapshot => createSnapshot(mergeHistory(stored?.history ?? {}, { alice: [anime('C', 3)] }))
    const adapter = createMemoryAdapter(null, [otherDeviceWrites])
    expect(await syncWith(adapter, local)).toEqual({ pushed: true })
    expect(adapter.loads).toBe(2)
    expect(adapter.stored?.history.alice.map((item) => item.title)).toEqual(['C', 'A'])
  })

  it('持續衝突超過次數上限時拋出 ConflictError', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const touch = (stored: HistorySnapshot | null): HistorySnapshot | null => stored
    const adapter = createMemoryAdapter(null, [touch, touch, touch])
    await expect(syncWith(adapter, local)).rejects.toBeInstanceOf(ConflictError)
    expect(adapter.saves).toBe(3)
  })

  it('非衝突錯誤直接拋出，不重試', async () => {
    const local = createLocal({ alice: [anime('A', 1)] })
    const adapter: HistoryAdapter = { load: async () => null, save: async () => { throw new Error('boom') } }
    await expect(syncWith(adapter, local)).rejects.toThrow('boom')
  })
})

describe('createSingleFlight', () => {
  it('執行中的多次請求只會在結束後再跑一次', async () => {
    let runs = 0
    let release: () => void = () => {}
    const run = createSingleFlight(async () => {
      runs++
      if (runs === 1) await new Promise<void>((resolve) => { release = resolve })
    })
    const calls = [run(), run(), run()]
    release()
    await Promise.all(calls)
    expect(runs).toBe(2)
    await run()
    expect(runs).toBe(3)
  })

  it('錯誤會傳給等待中的呼叫者，之後可以再次執行', async () => {
    let fail = true
    const run = createSingleFlight(async () => {
      if (fail) throw new Error('offline')
    })
    await expect(run()).rejects.toThrow('offline')
    fail = false
    await expect(run()).resolves.toBeUndefined()
  })
})
