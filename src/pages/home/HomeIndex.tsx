import React, { useState } from 'react'
import ReactDOM from 'react-dom/client'
import { filter, map, of, Subscription } from 'rxjs'
import fp from 'lodash/fp'
import { Anime, SHARED_BUCKET } from '@/history/types'
import { HomeTab, isSourceVisible } from '@/preferences/preferences'
import { isRemoved } from '@/history/merge'
import { sourceOf } from '@/history/source'
import { store } from '../redux/store'
import { Provider } from 'react-redux'
import { useAppDispatch, useAppSelector } from '../redux/hooks'
import { homeTabSet } from '../redux/preferencesSlice'
import { openSettings } from '../settings/openSettings'
import { SyncIndicator } from '../settings/SyncIndicator'
import { UpdateScriptLink } from '../settings/UpdateScriptLink'
import { describeLock } from '../redux/storageSlice'
import { FolderView } from './FolderView'
import { CardGrid, sortEntries } from './AnimeCards'
import { requestCloudSync } from '@/sync/syncService'
import './HomeIndex.css'

export default (URL: URL): Subscription => of(URL)
  .pipe(
    map(fp.get('pathname')),
    filter(fp.eq('/'))
  )
  .subscribe((pathname) => {
    init(pathname)
  })

interface MainContainerPayload {
  // 沒有登入時為 null，這時只顯示不綁使用者的紀錄（anime1）
  userId: string | null
}

// 關鍵字比對標題與備註，忽略大小寫
const matchesKeyword = (anime: Anime, keyword: string): boolean =>
  keyword === '' || `${anime.title}\n${anime.note ?? ''}`.toLowerCase().includes(keyword)

const tabs: Array<{ id: HomeTab, label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'folders', label: '分類' }
]

const MainContainer = ({ userId }: MainContainerPayload): JSX.Element => {
  const dispatch = useAppDispatch()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const animeHistory = useAppSelector((state) => state.animeHistory)
  const preferences = useAppSelector((state) => state.preferences)
  const lockedBy = useAppSelector((state) => state.storage.lockedBy)
  const tab = preferences.homeTab
  const buckets = userId === null ? [SHARED_BUCKET] : [userId, SHARED_BUCKET]
  const entries = buckets.flatMap((bucket) => (animeHistory[bucket] ?? []).map((anime) => ({ bucket, anime })))
  // 使用者可以在設定裡隱藏某些網站的紀錄，再加上搜尋欄的關鍵字
  const keyword = search.trim().toLowerCase()
  const visible = entries.filter(({ anime }) =>
    !isRemoved(anime) && isSourceVisible(preferences, sourceOf(anime)) && matchesKeyword(anime, keyword))
  const sorted = sortEntries(visible)

  // 左右方向鍵切換 tab（WAI-ARIA tabs 的慣例）
  const onTabKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const next = tabs[(tabs.findIndex((item) => item.id === tab) + 1) % tabs.length]
    dispatch(homeTabSet(next.id))
    document.getElementById(`agh-tab-${next.id}`)?.focus()
  }

  return (
    <div id='watched-anime' className='continue-watch-area ani-gamer-history'>
      <div className='theme-title-block'>
        <div className='watch-more-block'>
          <h1 className='theme-title'>本機歷史紀錄</h1>
          <div className='agh-title-tools'>
            <input
              type='search'
              className='agh-search'
              value={search}
              aria-label='搜尋標題或備註'
              placeholder='搜尋標題或備註'
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type='button' className='agh-gear' title='同步設定' aria-label='同步設定' onClick={() => openSettings()}>
              <i className='material-icons-round'>settings</i>
            </button>
            <SyncIndicator />
          </div>
        </div>
      </div>
      {lockedBy !== null && <p className='agh-empty'>{describeLock(lockedBy)}<UpdateScriptLink /></p>}
      {lockedBy === null && (
        <>
          <div className='agh-tabs'>
            <div role='tablist' aria-label='顯示方式' onKeyDown={onTabKeyDown}>
              {tabs.map((item) => (
                <button
                  key={item.id}
                  id={`agh-tab-${item.id}`}
                  type='button'
                  role='tab'
                  className={`agh-tab${item.id === tab ? ' is-active' : ''}`}
                  aria-selected={item.id === tab}
                  aria-controls='agh-tab-panel'
                  tabIndex={item.id === tab ? 0 : -1}
                  onClick={() => dispatch(homeTabSet(item.id))}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {tab === 'folders' && !creating && (
              <button type='button' className='agh-tab-action' onClick={() => setCreating(true)}>
                <i className='material-icons-round' aria-hidden='true'>create_new_folder</i>新增資料夾
              </button>
            )}
          </div>
          <div id='agh-tab-panel' role='tabpanel' aria-labelledby={`agh-tab-${tab}`}>
            {tab === 'all' && (
              sorted.length === 0
                ? <p className='agh-empty'>{keyword === '' ? '尚無紀錄' : '找不到符合的紀錄'}</p>
                : <CardGrid id='continue-watch' entries={sorted} />
            )}
            {tab === 'folders' && (
              <FolderView
                bucket={userId ?? SHARED_BUCKET}
                entries={sorted}
                searching={keyword !== ''}
                creating={creating}
                onCreated={() => setCreating(false)}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}

const init = (pathname: string): Subscription => of(pathname).subscribe(() => {
  // 沒有登入也要顯示，因為 anime1 的紀錄不綁使用者
  // 與影片頁一致用 textContent，確保兩邊對到同一個 bucket
  const userId = document.getElementsByClassName('user-id')[0]?.textContent?.trim() ?? null
  const app = document.getElementById('blockContinueWatch') ?? document.getElementById('blockVideoInSeason')
  const container = document.createElement('div')
  app?.after(container)
  const root = ReactDOM.createRoot(container)
  root.render(
    <Provider store={store}>
      <MainContainer userId={userId} />
    </Provider>
  )
  // 要顯示列表時，先從雲端取得最新紀錄
  void requestCloudSync('display')
})
