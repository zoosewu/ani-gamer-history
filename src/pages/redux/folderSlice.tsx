import { createSlice, current } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'
import { FolderHistory } from '@/history/types'
import { createFolder, mergeFolderHistory, moveFolder, removeFolder, renameFolder } from '@/history/folders'
import { initialLocalHistory } from '@/history/localStore'

// 使用者建立的資料夾，分區方式和紀錄相同。時間都在 prepare 加上，reducer 保持純函式
interface BucketPayload { bucket: string, time: number }
type CreatePayload = BucketPayload & { id: string, name: string }
type RenamePayload = BucketPayload & { id: string, name: string }
// index 以「拿掉被移動的資料夾之後」的自訂資料夾清單計算，0 是預設資料夾正下方
type MovePayload = BucketPayload & { id: string, index: number }
export type RemoveFolderPayload = BucketPayload & { id: string }

function now<T> (payload: T): { payload: T & { time: number } } {
  return { payload: { ...payload, time: Date.now() } }
}

const newId = (): string => window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

const initialState: FolderHistory = initialLocalHistory.folders

export const folderSlice = createSlice({
  name: 'folders',
  initialState,
  reducers: {
    folderCreated: {
      reducer: (state, { payload }: PayloadAction<CreatePayload>) => {
        state[payload.bucket] = createFolder(state[payload.bucket] ?? [], payload.id, payload.name, payload.time)
      },
      prepare: (payload: { bucket: string, name: string }) => now({ ...payload, id: newId() })
    },
    folderRenamed: {
      reducer: (state, { payload }: PayloadAction<RenamePayload>) => {
        state[payload.bucket] = renameFolder(state[payload.bucket] ?? [], payload.id, payload.name, payload.time)
      },
      prepare: (payload: Omit<RenamePayload, 'time'>) => now(payload)
    },
    folderMoved: {
      reducer: (state, { payload }: PayloadAction<MovePayload>) => {
        state[payload.bucket] = moveFolder(state[payload.bucket] ?? [], payload.id, payload.index, payload.time)
      },
      prepare: (payload: Omit<MovePayload, 'time'>) => now(payload)
    },
    // 裡面的動畫由 animeHistorySlice 移回預設資料夾
    folderRemoved: {
      reducer: (state, { payload }: PayloadAction<RemoveFolderPayload>) => {
        state[payload.bucket] = removeFolder(state[payload.bucket] ?? [], payload.id, payload.time)
      },
      prepare: (payload: Omit<RemoveFolderPayload, 'time'>) => now(payload)
    },
    // 合併其他分頁、雲端或匯入的資料；內容沒變時維持原本的 state
    mergeFolders: (state, action: PayloadAction<FolderHistory>) => {
      const base = current(state)
      const merged = mergeFolderHistory(base, action.payload)
      if (JSON.stringify(merged) === JSON.stringify(mergeFolderHistory(base))) return
      return merged
    }
  }
})

export const { folderCreated, folderRenamed, folderMoved, folderRemoved, mergeFolders } = folderSlice.actions

export default folderSlice.reducer
