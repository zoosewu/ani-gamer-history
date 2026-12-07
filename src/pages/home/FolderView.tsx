import React, { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_FOLDER_ID, DEFAULT_FOLDER_NAME, folderOf, listFolders } from '@/history/folders'
import { Folder } from '@/history/types'
import { useAppDispatch, useAppSelector } from '../redux/hooks'
import { animeFolderSet } from '../redux/animeHistorySlice'
import { folderCreated, folderMoved, folderRemoved, folderRenamed } from '../redux/folderSlice'
import { AnimeCardPayload, CardGrid } from './AnimeCards'
import { draggingItem, endDrag, startDrag } from './dragState'
import './FolderView.css'

const NAME_MAX_LENGTH = 40

// 新增與重新命名共用：Enter 或離開欄位時儲存，Esc 取消，空白名稱不接受
const NameInput = ({ initial, label, onSubmit, onCancel }: { initial: string, label: string, onSubmit: (name: string) => void, onCancel: () => void }): JSX.Element => {
  const [value, setValue] = useState(initial)
  const done = useRef(false)
  const finish = (save: boolean): void => {
    if (done.current) return
    done.current = true
    const name = value.trim()
    if (save && name !== '') onSubmit(name)
    else onCancel()
  }
  return (
    <input
      className='agh-folder-input'
      value={value}
      aria-label={label}
      placeholder='資料夾名稱'
      maxLength={NAME_MAX_LENGTH}
      autoFocus
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(true)
        if (event.key === 'Escape') finish(false)
      }}
      onBlur={() => finish(true)}
    />
  )
}

// 放開時的位置：動畫放進資料夾；資料夾放在目標的前面或後面
interface DropTarget {
  folderId: string
  position: 'into' | 'before' | 'after'
}

interface FolderSectionProps {
  folder: { id: string, name: string }
  entries: AnimeCardPayload[]
  allFolders: Folder[]
  bucket: string
  searching: boolean
  drop: DropTarget | null
  onDragOver: (event: React.DragEvent<HTMLElement>, folderId: string) => void
  onDrop: (folderId: string) => void
}

const FolderSection = ({ folder, entries, allFolders, bucket, searching, drop, onDragOver, onDrop }: FolderSectionProps): JSX.Element => {
  const dispatch = useAppDispatch()
  const [renaming, setRenaming] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const isDefault = folder.id === DEFAULT_FOLDER_ID
  const dropClass = drop === null ? '' : ` is-drop-${drop.position}`

  const remove = (): void => {
    if (!window.confirm(`刪除資料夾「${folder.name}」？\n裡面的動畫會移回「${DEFAULT_FOLDER_NAME}」。`)) return
    dispatch(folderRemoved({ bucket, id: folder.id }))
  }

  return (
    <section
      ref={sectionRef}
      className={`agh-folder${dropClass}`}
      aria-label={folder.name}
      data-folder-id={folder.id}
      onDragOver={(event) => onDragOver(event, folder.id)}
      onDrop={(event) => { event.preventDefault(); onDrop(folder.id) }}
    >
      <header className='agh-folder-header'>
        {!isDefault && (
          <i
            className='agh-folder-handle material-icons-round'
            draggable
            title='拖曳調整順序'
            aria-label={`拖曳 ${folder.name} 調整順序`}
            onDragStart={(event) => startDrag(event, { kind: 'folder', id: folder.id }, sectionRef.current)}
            onDragEnd={endDrag}
          >drag_indicator
          </i>
        )}
        {renaming
          ? (
            <NameInput
              initial={folder.name}
              label='資料夾名稱'
              onSubmit={(name) => { if (name !== folder.name) dispatch(folderRenamed({ bucket, id: folder.id, name })); setRenaming(false) }}
              onCancel={() => setRenaming(false)}
            />
            )
          : <h2 className='agh-folder-name'>{folder.name}</h2>}
        <span className='agh-folder-count'>{entries.length}</span>
        {!isDefault && !renaming && (
          <span className='agh-folder-actions'>
            <button type='button' className='agh-icon-button' title='重新命名' aria-label={`重新命名 ${folder.name}`} onClick={() => setRenaming(true)}>
              <i className='material-icons-round' aria-hidden='true'>edit</i>
            </button>
            <button type='button' className='agh-icon-button' title='刪除資料夾' aria-label={`刪除資料夾 ${folder.name}`} onClick={remove}>
              <i className='material-icons-round' aria-hidden='true'>delete</i>
            </button>
          </span>
        )}
      </header>
      {entries.length > 0
        ? <CardGrid entries={entries} folderOf={(entry) => folderOf(entry.anime, allFolders)} />
        : !searching && <div className='agh-folder-empty'>{isDefault ? '沒有未分類的動畫' : '把動畫拖曳到這裡'}</div>}
    </section>
  )
}

interface FolderViewProps {
  // 資料夾所在的分區：動畫瘋的使用者 id，沒有登入時是 SHARED_BUCKET
  bucket: string
  // 已經篩選、排序好的紀錄
  entries: AnimeCardPayload[]
  searching: boolean
  creating: boolean
  onCreated: () => void
}

export const FolderView = ({ bucket, entries, searching, creating, onCreated }: FolderViewProps): JSX.Element => {
  const dispatch = useAppDispatch()
  const allFolders = useAppSelector((state) => state.folders[bucket]) ?? []
  const folders = useMemo(() => listFolders(allFolders), [allFolders])
  const [drop, setDrop] = useState<DropTarget | null>(null)

  // 拖到畫面外或按 Esc 取消時，清掉放開位置的提示
  useEffect(() => {
    const clear = (): void => setDrop(null)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [])

  const groups = [{ id: DEFAULT_FOLDER_ID, name: DEFAULT_FOLDER_NAME }, ...folders].map((folder) => ({
    folder,
    entries: entries.filter((entry) => folderOf(entry.anime, allFolders) === folder.id)
  }))
  // 搜尋時只顯示有符合結果的資料夾
  const shown = searching ? groups.filter((group) => group.entries.length > 0) : groups

  const onDragOver = (event: React.DragEvent<HTMLElement>, folderId: string): void => {
    const item = draggingItem()
    if (item === null) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    let next: DropTarget
    if (item.kind === 'anime') {
      next = { folderId, position: 'into' }
    } else {
      // 預設資料夾固定在最上面：拖到它上面就是排到第一個
      const box = event.currentTarget.getBoundingClientRect()
      const upper = event.clientY < box.top + box.height / 2
      next = { folderId, position: folderId === DEFAULT_FOLDER_ID || !upper ? 'after' : 'before' }
    }
    if (next.folderId !== drop?.folderId || next.position !== drop.position) setDrop(next)
  }

  const onDrop = (folderId: string): void => {
    const item = draggingItem()
    const target = drop
    setDrop(null)
    endDrag()
    if (item === null) return
    if (item.kind === 'anime') {
      if (item.folderId === folderId) return
      dispatch(animeFolderSet({ userId: item.bucket, animeTitle: item.title, source: item.source, folderId }))
      return
    }
    if (item.id === folderId) return
    const others = folders.filter((folder) => folder.id !== item.id)
    const at = others.findIndex((folder) => folder.id === folderId)
    const index = folderId === DEFAULT_FOLDER_ID ? 0 : target?.position === 'before' ? at : at + 1
    dispatch(folderMoved({ bucket, id: item.id, index }))
  }

  return (
    <div className='agh-folders' onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null) }}>
      {shown.map(({ folder, entries }) => (
        <FolderSection
          key={folder.id === DEFAULT_FOLDER_ID ? '@default' : folder.id}
          folder={folder}
          entries={entries}
          allFolders={allFolders}
          bucket={bucket}
          searching={searching}
          drop={drop?.folderId === folder.id ? drop : null}
          onDragOver={onDragOver}
          onDrop={onDrop}
        />
      ))}
      {searching && shown.length === 0 && <p className='agh-empty'>找不到符合的紀錄</p>}
      {creating && (
        <section className='agh-folder'>
          <header className='agh-folder-header'>
            <NameInput
              initial=''
              label='新資料夾名稱'
              onSubmit={(name) => { dispatch(folderCreated({ bucket, name })); onCreated() }}
              onCancel={onCreated}
            />
          </header>
        </section>
      )}
    </div>
  )
}
