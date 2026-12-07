import { AnimeSource } from '@/history/types'

// 拖曳中的項目。dragover 時瀏覽器不讓讀 dataTransfer 的內容，所以另外記在這裡
export type DragItem =
  | { kind: 'anime', bucket: string, title: string, source: AnimeSource, folderId: string }
  | { kind: 'folder', id: string }

let current: DragItem | null = null

export const startDrag = (event: React.DragEvent, item: DragItem, image: Element | null): void => {
  current = item
  event.dataTransfer.effectAllowed = 'move'
  // Firefox 沒有設定資料就不會開始拖曳
  event.dataTransfer.setData('text/plain', item.kind === 'anime' ? item.title : item.id)
  // 拖曳的是小圖示，影像改用整張卡片或整個資料夾，看得出拖的是什麼
  if (image !== null) event.dataTransfer.setDragImage(image, 24, 24)
}

export const endDrag = (): void => { current = null }

export const draggingItem = (): DragItem | null => current
