import { describe, expect, it } from 'vitest'
import { Anime, Folder, FolderHistory } from './types'
import { createFolder, DEFAULT_FOLDER_ID, folderOf, listFolders, mergeFolderHistory, moveFolder, readFolderHistory, removeFolder, renameFolder } from './folders'
import { mergeAnime, normalizeAnime } from './merge'

const folder = (id: string, overrides: Partial<Folder> = {}): Folder => ({
  id, name: id, nameTime: 1, order: 1, orderTime: 1, createTime: 1, ...overrides
})

const anime = (overrides: Partial<Anime> = {}): Anime => ({
  source: 'ani-gamer', id: '1', title: 'A', timestamp: 1, episode: '1', episodePicUrl: '', animePicUrl: '', videoWatchTime: 0, videoTotalTime: 0, ...overrides
})

const names = (list: Folder[]): string[] => listFolders(list).map((item) => item.name)

describe('mergeFolderHistory', () => {
  const a: FolderHistory = { u: [folder('x', { name: '新名稱', nameTime: 5 }), folder('y', { order: 3, orderTime: 2 })] }
  const b: FolderHistory = { u: [folder('x', { order: 9, orderTime: 7 }), folder('z')], v: [folder('w')] }
  const c: FolderHistory = { u: [folder('y', { removeTime: 4 })] }

  it('交換律、結合律、冪等', () => {
    expect(mergeFolderHistory(a, b)).toEqual(mergeFolderHistory(b, a))
    expect(mergeFolderHistory(mergeFolderHistory(a, b), c)).toEqual(mergeFolderHistory(a, mergeFolderHistory(b, c)))
    const merged = mergeFolderHistory(a, b, c)
    expect(mergeFolderHistory(merged, merged)).toEqual(merged)
  })

  it('名稱與順序各自取最新，兩台電腦分別改名與移動都會保留', () => {
    const [x] = mergeFolderHistory(a, b).u
    expect(x).toMatchObject({ name: '新名稱', nameTime: 5, order: 9, orderTime: 7 })
  })

  it('刪除後不會因為其他電腦的舊資料而復活', () => {
    const merged = mergeFolderHistory(c, { u: [folder('y', { name: '改名', nameTime: 99 })] })
    expect(names(merged.u)).toEqual([])
    expect(merged.u[0].removeTime).toBe(4)
  })

  it('時間相同時結果固定，不受合併順序影響', () => {
    const left = { u: [folder('x', { name: '甲' })] }
    const right = { u: [folder('x', { name: '乙' })] }
    expect(mergeFolderHistory(left, right)).toEqual(mergeFolderHistory(right, left))
  })
})

describe('readFolderHistory', () => {
  it('略過格式不對的項目與預設資料夾的 id，整份不對時視為沒有資料夾', () => {
    expect(readFolderHistory({ u: [folder('x'), { id: 1 }, folder(DEFAULT_FOLDER_ID), 'bad'], v: 'bad' })).toEqual({ u: [folder('x')] })
    expect(readFolderHistory(undefined)).toEqual({})
    expect(readFolderHistory([])).toEqual({})
  })
})

describe('資料夾操作', () => {
  it('新增的資料夾排在最後', () => {
    let list = createFolder([], 'a', 'A', 10)
    list = createFolder(list, 'b', 'B', 11)
    expect(names(list)).toEqual(['A', 'B'])
  })

  it('移動只改被移動的資料夾', () => {
    const list = ['a', 'b', 'c'].reduce<Folder[]>((acc, id, index) => createFolder(acc, id, id.toUpperCase(), index + 1), [])
    const moved = moveFolder(list, 'c', 0, 50)
    expect(names(moved)).toEqual(['C', 'A', 'B'])
    expect(moved.filter((item) => item.orderTime === 50).map((item) => item.id)).toEqual(['c'])
    expect(names(moveFolder(moved, 'c', 2, 51))).toEqual(['A', 'B', 'C'])
    expect(names(moveFolder(moved, 'a', 2, 52))).toEqual(['C', 'B', 'A'])
  })

  it('兩台電腦各自移動不同資料夾，合併後兩個移動都保留', () => {
    const list = ['a', 'b', 'c', 'd'].reduce<Folder[]>((acc, id, index) => createFolder(acc, id, id.toUpperCase(), index + 1), [])
    const left = moveFolder(list, 'd', 0, 10) // D A B C
    const right = moveFolder(list, 'a', 3, 11) // B C D A
    expect(names(mergeFolderHistory({ u: left }, { u: right }).u)).toEqual(['D', 'B', 'C', 'A'])
  })

  it('間距不夠時全部重新編號，順序仍然正確', () => {
    let list = ['a', 'b', 'c'].reduce<Folder[]>((acc, id, index) => createFolder(acc, id, id.toUpperCase(), index + 1), [])
    for (let round = 0; round < 80; round++) list = moveFolder(list, round % 2 === 0 ? 'c' : 'b', 1, 100 + round)
    expect(names(list)).toEqual(['A', 'B', 'C'])
    expect(listFolders(list).every((item, index, all) => index === 0 || item.order > all[index - 1].order)).toBe(true)
  })

  it('改名、刪除', () => {
    const list = createFolder([], 'a', 'A', 1)
    expect(names(renameFolder(list, 'a', '新', 2))).toEqual(['新'])
    expect(names(removeFolder(list, 'a', 3))).toEqual([])
  })
})

describe('folderOf', () => {
  const folders = [folder('x'), folder('gone', { removeTime: 2 })]
  it('指向不存在或已刪除的資料夾時歸到預設資料夾', () => {
    expect(folderOf(anime({ folderId: 'x' }), folders)).toBe('x')
    expect(folderOf(anime({ folderId: 'gone' }), folders)).toBe(DEFAULT_FOLDER_ID)
    expect(folderOf(anime({ folderId: 'unknown' }), folders)).toBe(DEFAULT_FOLDER_ID)
    expect(folderOf(anime(), folders)).toBe(DEFAULT_FOLDER_ID)
  })
})

describe('動畫的資料夾欄位', () => {
  it('取 (folderTime, folderId) 較大者，移回預設資料夾也會同步', () => {
    const moved = anime({ folderId: 'x', folderTime: 5 })
    const back = anime({ folderId: '', folderTime: 6 })
    expect(mergeAnime(moved, back)).toMatchObject({ folderId: '', folderTime: 6 })
    expect(mergeAnime(back, moved)).toEqual(mergeAnime(moved, back))
  })

  it('沒有時間的空字串不保留', () => {
    expect(normalizeAnime(anime({ folderId: '' }))).not.toHaveProperty('folderId')
  })
})
