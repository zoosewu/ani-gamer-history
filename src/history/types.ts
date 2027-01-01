export type AnimeSource = 'ani-gamer' | 'anime1' | 'agedm'

export interface Anime {
  id: string
  timestamp: number
  title: string
  episodePicUrl: string
  animePicUrl: string
  episode: string
  videoWatchTime: number
  videoTotalTime: number
  // 來源，舊資料沒有這個欄位時一律視為動畫瘋
  source?: AnimeSource
  // anime1、AGE動漫的系列 id，用來在列表、分集清單比對
  seriesId?: string
  removeTime?: number
  isFavorite?: boolean
  favoriteTime?: number
  // 使用者寫的備註（心得），和最愛一樣會同步
  note?: string
  // 備註的最後編輯時間，用來解決兩台電腦同時編輯的衝突
  noteTime?: number
  // 所在的資料夾；空字串代表預設資料夾「未分類」（移回時要保留時間才能同步出去）
  folderId?: string
  // 移到這個資料夾的時間，用來解決兩台電腦同時移動的衝突
  folderTime?: number
}

export interface AnimeHistory {
  [bucket: string]: Anime[]
}

// 動畫瘋以外的網站（anime1、AGE動漫）的紀錄放在這個 bucket，不綁定使用者，登入與否都看得到
export const SHARED_BUCKET = '@shared'

// 使用者建立的資料夾。預設資料夾「未分類」不存資料，只是畫面上的分區
export interface Folder {
  id: string
  name: string
  nameTime: number
  // 小數排序：移動時只改被移動的資料夾，兩台電腦各自調整不會互相覆蓋
  order: number
  orderTime: number
  createTime: number
  // 刪除後不會復活（id 不會重複使用）
  removeTime?: number
}

// 分區方式和 AnimeHistory 相同：動畫瘋是使用者 id，沒有登入時是 SHARED_BUCKET
export interface FolderHistory {
  [bucket: string]: Folder[]
}

// 同步、本機儲存、匯入匯出的完整資料
export interface HistoryData {
  history: AnimeHistory
  folders: FolderHistory
}

export const SNAPSHOT_APP = 'ani-gamer-history'
// 資料版本（語意化版號），和腳本版本無關；資料格式或合併規則一有變動就要調，規則見 docs/schema-version.md
export const DATA_VERSION = '2.2.0'

// 雲端檔案、匯出的 JSON、本機儲存都是這個格式
export interface HistorySnapshot {
  app: typeof SNAPSHOT_APP
  dataVersion: string
  // 給 0.9.0 以前的腳本看的整數版本，新腳本只看 dataVersion
  schemaVersion: number
  exportedAt: number
  history: AnimeHistory
  // 2.2.0 起；較舊的資料沒有這個欄位時視為沒有資料夾
  folders: FolderHistory
}
