import { Anime, AnimeHistory, AnimeSource, DATA_VERSION, FolderHistory, HistoryData, HistorySnapshot, SNAPSHOT_APP } from './types'
import { mergeFolderHistory, normalizeFolderHistory, readFolderHistory } from './folders'
import { animeKey, DEFAULT_SOURCE, sourceOf } from './source'
import { upgradeHistory } from './migrations'
import { DataVersion, formatDataVersion, fromSchemaVersion, isNewerThanSupported, legacySchemaVersion, parseDataVersion } from './dataVersion'

// 合併規則（交換律、結合律、冪等）：
// - 觀看進度：取 timestamp 較大者
// - 最愛：取 (favoriteTime, isFavorite) 字典序較大者
// - 刪除：removeTime 取最大值；刪除後再次觀看（timestamp 較新）即視為恢復
// - 備註：取 (noteTime, note) 字典序較大者
// - 資料夾：取 (folderTime, folderId) 字典序較大者；資料夾本身的規則見 folders.ts

export const isRemoved = (anime: Anime): boolean =>
  anime.removeTime != null && anime.removeTime >= anime.timestamp

const finite = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const text = (value: unknown): string => typeof value === 'string' ? value : ''

// 固定屬性順序並去除無意義欄位，讓 JSON.stringify 可以直接比較內容
export const normalizeAnime = (anime: Anime): Anime => {
  // 不認得的來源（未來版本新增的網站）保留原名，不能改成動畫瘋，否則同步回去就會變成另一筆紀錄
  const rawSource: unknown = anime.source
  const source = (typeof rawSource === 'string' && rawSource !== '' ? rawSource : DEFAULT_SOURCE) as AnimeSource
  const normalized: Anime = {
    source,
    id: text(anime.id),
    title: text(anime.title),
    timestamp: finite(anime.timestamp),
    episode: text(anime.episode),
    episodePicUrl: text(anime.episodePicUrl),
    animePicUrl: text(anime.animePicUrl),
    videoWatchTime: finite(anime.videoWatchTime),
    videoTotalTime: finite(anime.videoTotalTime)
  }
  if (text(anime.seriesId) !== '') normalized.seriesId = text(anime.seriesId)
  const favoriteTime = finite(anime.favoriteTime)
  if (favoriteTime > 0) {
    normalized.isFavorite = anime.isFavorite === true
    normalized.favoriteTime = favoriteTime
  } else if (anime.isFavorite === true) {
    normalized.isFavorite = true
  }
  const noteTime = finite(anime.noteTime)
  if (noteTime > 0) {
    // 空字串代表刪除備註，要保留下來才能同步刪除
    normalized.note = text(anime.note)
    normalized.noteTime = noteTime
  } else if (text(anime.note) !== '') {
    normalized.note = text(anime.note)
  }
  const folderTime = finite(anime.folderTime)
  if (folderTime > 0) {
    // 空字串代表移回預設資料夾，要保留下來才能同步
    normalized.folderId = text(anime.folderId)
    normalized.folderTime = folderTime
  } else if (text(anime.folderId) !== '') {
    normalized.folderId = text(anime.folderId)
  }
  if (anime.removeTime != null && Number.isFinite(anime.removeTime)) {
    normalized.removeTime = anime.removeTime
  }
  return normalized
}

const progressKey = (anime: Anime): string =>
  JSON.stringify([anime.id, anime.episode, anime.episodePicUrl, anime.animePicUrl, anime.videoWatchTime, anime.videoTotalTime])

const pickProgress = (a: Anime, b: Anime): Anime => {
  if (a.timestamp !== b.timestamp) return a.timestamp > b.timestamp ? a : b
  return progressKey(a) >= progressKey(b) ? a : b
}

const pickFavorite = (a: Anime, b: Anime): Anime => {
  const aTime = a.favoriteTime ?? 0
  const bTime = b.favoriteTime ?? 0
  if (aTime !== bTime) return aTime > bTime ? a : b
  return a.isFavorite === true ? a : b
}

// 和最愛一樣取 (noteTime, note) 字典序較大者，確保交換律與結合律
const pickNote = (a: Anime, b: Anime): Anime => {
  const aTime = a.noteTime ?? 0
  const bTime = b.noteTime ?? 0
  if (aTime !== bTime) return aTime > bTime ? a : b
  return text(a.note) >= text(b.note) ? a : b
}

const pickFolder = (a: Anime, b: Anime): Anime => {
  const aTime = a.folderTime ?? 0
  const bTime = b.folderTime ?? 0
  if (aTime !== bTime) return aTime > bTime ? a : b
  return text(a.folderId) >= text(b.folderId) ? a : b
}

const maxRemoveTime = (a: Anime, b: Anime): number | undefined => {
  if (a.removeTime == null) return b.removeTime
  if (b.removeTime == null) return a.removeTime
  return Math.max(a.removeTime, b.removeTime)
}

export const mergeAnime = (left: Anime, right: Anime): Anime => {
  const a = normalizeAnime(left)
  const b = normalizeAnime(right)
  const progress = pickProgress(a, b)
  const favorite = pickFavorite(a, b)
  const note = pickNote(a, b)
  const folder = pickFolder(a, b)
  return normalizeAnime({
    ...progress,
    // 另一邊可能是較舊、還沒有 seriesId 的紀錄
    seriesId: progress.seriesId ?? a.seriesId ?? b.seriesId,
    isFavorite: favorite.isFavorite,
    favoriteTime: favorite.favoriteTime,
    note: note.note,
    noteTime: note.noteTime,
    folderId: folder.folderId,
    folderTime: folder.folderTime,
    removeTime: maxRemoveTime(a, b)
  })
}

const compareAnime = (a: Anime, b: Anime): number => {
  if (a.timestamp !== b.timestamp) return b.timestamp - a.timestamp
  if (a.title !== b.title) return a.title < b.title ? -1 : 1
  if (sourceOf(a) === sourceOf(b)) return 0
  return sourceOf(a) < sourceOf(b) ? -1 : 1
}

const mergeList = (lists: Anime[][]): Anime[] => {
  const byKey = new Map<string, Anime>()
  lists.flat().forEach((anime) => {
    if (anime.title === '') return // 抓不到標題的紀錄無法辨識，直接捨棄
    const key = animeKey(anime)
    const existing = byKey.get(key)
    byKey.set(key, existing === undefined ? normalizeAnime(anime) : mergeAnime(existing, anime))
  })
  return [...byKey.values()].sort(compareAnime)
}

export const mergeHistory = (...histories: AnimeHistory[]): AnimeHistory => {
  const userIds = [...new Set(histories.flatMap((history) => Object.keys(history)))].sort()
  return Object.fromEntries(userIds.map((userId) => [
    userId,
    mergeList(histories.map((history) => history[userId] ?? []))
  ]))
}

export const normalizeHistory = (history: AnimeHistory): AnimeHistory => mergeHistory(history)

export const isSameHistory = (a: AnimeHistory, b: AnimeHistory): boolean =>
  JSON.stringify(normalizeHistory(a)) === JSON.stringify(normalizeHistory(b))

export const mergeData = (...data: HistoryData[]): HistoryData => ({
  history: mergeHistory(...data.map((item) => item.history)),
  folders: mergeFolderHistory(...data.map((item) => item.folders))
})

export const isSameData = (a: HistoryData, b: HistoryData): boolean =>
  isSameHistory(a.history, b.history) &&
  JSON.stringify(normalizeFolderHistory(a.folders)) === JSON.stringify(normalizeFolderHistory(b.folders))

// folders 放在最後一個參數，相容性測試對已發佈版本的呼叫方式（history, exportedAt）不變
export const createSnapshot = (history: AnimeHistory, exportedAt = Date.now(), folders: FolderHistory = {}): HistorySnapshot => ({
  app: SNAPSHOT_APP,
  dataVersion: DATA_VERSION,
  schemaVersion: legacySchemaVersion(),
  exportedAt,
  history: normalizeHistory(history),
  folders: normalizeFolderHistory(folders)
})

export const createDataSnapshot = (data: HistoryData, exportedAt = Date.now()): HistorySnapshot =>
  createSnapshot(data.history, exportedAt, data.folders)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// 只檢查結構，不正規化：升級轉換要看到原始的欄位
const readAnime = (value: unknown, where: string): Anime => {
  if (!isRecord(value)) throw new Error(`${where} 不是物件`)
  if (typeof value.title !== 'string') throw new Error(`${where} 缺少 title`)
  if (typeof value.timestamp !== 'number' || !Number.isFinite(value.timestamp)) throw new Error(`${where} 缺少 timestamp`)
  return value as unknown as Anime
}

const readHistory = (value: unknown): AnimeHistory => {
  if (!isRecord(value)) throw new Error('history 格式錯誤')
  return Object.fromEntries(Object.entries(value).map(([userId, list]) => {
    if (!Array.isArray(list)) throw new Error(`使用者 ${userId} 的紀錄不是陣列`)
    return [userId, list.map((anime, index) => readAnime(anime, `使用者 ${userId} 第 ${index + 1} 筆`))]
  }))
}

// 資料由較新版本的腳本建立：不能合併，否則看不懂的部分會被丟掉或改錯後寫回去
export class SchemaTooNewError extends Error {
  readonly version: string

  constructor (version: string) {
    super(`這份資料由較新版本的腳本建立（資料版本 ${version}），請先更新腳本`)
    this.name = 'SchemaTooNewError'
    this.version = version
  }
}

// 沒有包裝的 AnimeHistory 是雲端同步之前的格式
const LEGACY_RAW_VERSION: DataVersion = { major: 1, minor: 0, patch: 0 }

// 讀出 snapshot 的資料版本：有 dataVersion 用它，0.9.0 以前的資料只有整數 schemaVersion
const readDataVersion = (snapshot: Record<string, unknown>): DataVersion => {
  if (snapshot.dataVersion !== undefined) {
    const version = parseDataVersion(snapshot.dataVersion)
    if (version === null) throw new Error(`不支援的資料版本：${String(snapshot.dataVersion)}`)
    return version
  }
  const { schemaVersion } = snapshot
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    throw new Error(`不支援的資料版本：${String(schemaVersion)}`)
  }
  return fromSchemaVersion(schemaVersion)
}

// MAJOR.MINOR 比目前新就拒絕，比目前舊就升級轉換；規則見 docs/schema-version.md
const checkDataVersion = (version: DataVersion): void => {
  if (isNewerThanSupported(version)) throw new SchemaTooNewError(formatDataVersion(version))
}

// 雲端檔案與 JSON 匯入：檢查版本與結構，有問題就丟錯
export const parseHistoryAt = (version: DataVersion, value: unknown): AnimeHistory => {
  checkDataVersion(version)
  return normalizeHistory(upgradeHistory(version.major, readHistory(value)) as AnimeHistory)
}

// 本機儲存：只檢查版本，內容沿用正規化時的寬鬆處理，避免一筆壞資料讓整份紀錄讀不到
export const loadHistoryAt = (version: DataVersion, value: unknown): AnimeHistory => {
  checkDataVersion(version)
  return normalizeHistory(upgradeHistory(version.major, value as AnimeHistory) as AnimeHistory)
}

const isSnapshot = (value: unknown): value is Record<string, unknown> => isRecord(value) && value.app === SNAPSHOT_APP

// 雲端檔案與 JSON 匯入。接受 HistorySnapshot，也接受雲端同步之前直接存放的 AnimeHistory
// 資料夾是 2.2.0 才有的欄位，較舊的資料沒有它；格式不對的項目略過
export const parseSnapshot = (value: unknown): HistorySnapshot => isSnapshot(value)
  ? createSnapshot(parseHistoryAt(readDataVersion(value), value.history), finite(value.exportedAt), readFolderHistory(value.folders))
  : createSnapshot(parseHistoryAt(LEGACY_RAW_VERSION, value), 0)

// 本機儲存的 snapshot：版本檢查與雲端相同，內容寬鬆處理
export const loadSnapshotData = (value: unknown): HistoryData => isSnapshot(value)
  ? { history: loadHistoryAt(readDataVersion(value), value.history), folders: readFolderHistory(value.folders) }
  : { history: loadHistoryAt(LEGACY_RAW_VERSION, value), folders: {} }

export const loadSnapshotHistory = (value: unknown): AnimeHistory => loadSnapshotData(value).history
