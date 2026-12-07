import { Anime, Folder, FolderHistory } from './types'

// 預設資料夾不存資料：動畫沒有 folderId、是空字串，或指向不存在、已刪除的資料夾時都歸到這裡
export const DEFAULT_FOLDER_ID = ''
export const DEFAULT_FOLDER_NAME = '未分類'

// 合併規則（交換律、結合律、冪等），每個欄位各自取最新：
// - 名稱：取 (nameTime, name) 字典序較大者
// - 順序：取 (orderTime, order) 字典序較大者
// - 刪除：removeTime 取最大值，刪除後不會復活

const finite = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const text = (value: unknown): string => typeof value === 'string' ? value : ''

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// 固定屬性順序，讓 JSON.stringify 可以直接比較內容
export const normalizeFolder = (folder: Folder): Folder => {
  const normalized: Folder = {
    id: text(folder.id),
    name: text(folder.name),
    nameTime: finite(folder.nameTime),
    order: finite(folder.order),
    orderTime: finite(folder.orderTime),
    createTime: finite(folder.createTime)
  }
  if (folder.removeTime != null && Number.isFinite(folder.removeTime)) normalized.removeTime = folder.removeTime
  return normalized
}

const pickBy = <T>(a: T, b: T, time: (item: T) => number, value: (item: T) => string | number): T => {
  if (time(a) !== time(b)) return time(a) > time(b) ? a : b
  return value(a) >= value(b) ? a : b
}

export const mergeFolder = (left: Folder, right: Folder): Folder => {
  const a = normalizeFolder(left)
  const b = normalizeFolder(right)
  const name = pickBy(a, b, (item) => item.nameTime, (item) => item.name)
  const order = pickBy(a, b, (item) => item.orderTime, (item) => item.order)
  const removeTimes = [a.removeTime, b.removeTime].filter((time): time is number => time !== undefined)
  return normalizeFolder({
    id: a.id,
    name: name.name,
    nameTime: name.nameTime,
    order: order.order,
    orderTime: order.orderTime,
    createTime: Math.min(a.createTime, b.createTime),
    removeTime: removeTimes.length === 0 ? undefined : Math.max(...removeTimes)
  })
}

const mergeFolderList = (lists: Folder[][]): Folder[] => {
  const byId = new Map<string, Folder>()
  lists.flat().forEach((folder) => {
    if (text(folder.id) === DEFAULT_FOLDER_ID) return
    const existing = byId.get(folder.id)
    byId.set(folder.id, existing === undefined ? normalizeFolder(folder) : mergeFolder(existing, folder))
  })
  return [...byId.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export const mergeFolderHistory = (...histories: FolderHistory[]): FolderHistory => {
  const buckets = [...new Set(histories.flatMap((history) => Object.keys(history)))].sort()
  return Object.fromEntries(buckets
    .map((bucket) => [bucket, mergeFolderList(histories.map((history) => history[bucket] ?? []))] as const)
    .filter(([, list]) => list.length > 0))
}

export const normalizeFolderHistory = (history: FolderHistory): FolderHistory => mergeFolderHistory(history)

// 讀取雲端、匯入或本機的資料夾：格式不對的項目略過，不讓整份紀錄讀不到
export const readFolderHistory = (value: unknown): FolderHistory => {
  if (!isRecord(value)) return {}
  return normalizeFolderHistory(Object.fromEntries(Object.entries(value).map(([bucket, list]) => [
    bucket,
    Array.isArray(list)
      ? list.filter((item): item is Folder => isRecord(item) && typeof item.id === 'string' && item.id !== '' && typeof item.name === 'string')
      : []
  ])))
}

// 畫面上顯示的資料夾：排除已刪除的，依順序排列（順序相同時依 id，確保每台電腦一致）
export const listFolders = (list: Folder[]): Folder[] => list
  .filter((folder) => folder.removeTime === undefined)
  .sort((a, b) => a.order !== b.order ? a.order - b.order : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// 動畫實際所在的資料夾：指向不存在或已刪除的資料夾時歸到預設資料夾
export const folderOf = (anime: Anime, folders: Folder[]): string => {
  const id = anime.folderId ?? DEFAULT_FOLDER_ID
  return folders.some((folder) => folder.id === id && folder.removeTime === undefined) ? id : DEFAULT_FOLDER_ID
}

export const createFolder = (list: Folder[], id: string, name: string, time: number): Folder[] => {
  const visible = listFolders(list)
  const last = visible[visible.length - 1]
  return [...list, normalizeFolder({ id, name, nameTime: time, order: last === undefined ? 1 : Math.floor(last.order) + 1, orderTime: time, createTime: time })]
}

export const renameFolder = (list: Folder[], id: string, name: string, time: number): Folder[] =>
  list.map((folder) => folder.id === id ? { ...folder, name, nameTime: time } : folder)

export const removeFolder = (list: Folder[], id: string, time: number): Folder[] =>
  list.map((folder) => folder.id === id ? { ...folder, removeTime: time } : folder)

// 兩個順序之間至少要留這麼多空間，不夠時全部重新編號
const MIN_GAP = 1e-6

// 把資料夾移到 index（以「拿掉它之後」的清單計算）。只改它自己的順序；
// 前後兩個資料夾之間沒有空間時，所有資料夾重新編號成 1, 2, 3…
export const moveFolder = (list: Folder[], id: string, index: number, time: number): Folder[] => {
  const moving = list.find((folder) => folder.id === id && folder.removeTime === undefined)
  if (moving === undefined) return list
  const others = listFolders(list).filter((folder) => folder.id !== id)
  const at = Math.max(0, Math.min(index, others.length))
  const before = others[at - 1]
  const after = others[at]
  const lower = before?.order ?? (after === undefined ? 0 : after.order - 2)
  const upper = after?.order ?? lower + 2
  if (upper - lower > MIN_GAP * 2) {
    const order = (lower + upper) / 2
    return list.map((folder) => folder.id === id ? { ...folder, order, orderTime: time } : folder)
  }
  const ordered = [...others.slice(0, at), moving, ...others.slice(at)]
  return list.map((folder) => {
    const position = ordered.findIndex((item) => item.id === folder.id)
    return position === -1 ? folder : { ...folder, order: position + 1, orderTime: time }
  })
}
