import { useRef, useState } from 'react'
import { Anime } from '@/history/types'
import { animeUrl, sourceLabel, sourceOf } from '@/history/source'
import { useAppDispatch } from '../redux/hooks'
import { removeAnime, toggleFavorite } from '../redux/animeHistorySlice'
import { NoteDialog } from './NoteDialog'
import { endDrag, startDrag } from './dragState'

export interface AnimeCardPayload {
  // 紀錄所屬的 bucket：動畫瘋是使用者 id，anime1 是不綁使用者的 SHARED_BUCKET
  bucket: string
  anime: Anime
}

// folderId：在「分類」tab 顯示拖曳圖示，值是動畫目前所在的資料夾
export const AnimeCard = ({ bucket, anime, folderId }: AnimeCardPayload & { folderId?: string }): JSX.Element => {
  const dispatch = useAppDispatch()
  const [editingNote, setEditingNote] = useState(false)
  const { title, episodePicUrl, animePicUrl, episode, videoWatchTime, videoTotalTime, isFavorite, note } = anime
  const source = sourceOf(anime)
  const href = animeUrl(anime)
  const hasImage = animePicUrl !== '' || episodePicUrl !== ''
  const leftMinutes = Math.max(Math.floor((videoTotalTime - videoWatchTime) / 60), 0)
  const target = { userId: bucket, animeTitle: title, source }
  const cardRef = useRef<HTMLDivElement>(null)
  return (
    <div ref={cardRef} className={`continue-watch-card${folderId === undefined ? '' : ' agh-has-drag'}`} style={{ transition: '1s', paddingBottom: 'unset', height: 'unset', minWidth: '100px' }}>
      <a className='img-block' data-gtm-category='首頁' data-gtm-event='點擊繼續觀看卡片' tabIndex={0}>
        <div style={{ pointerEvents: 'none' }}>
          {hasImage
            ? (
              <>
                <div className='img-bg-blur-bg is-next' style={{ backgroundImage: `url('${episodePicUrl}')`, visibility: 'hidden' }} />
                <div className='img-bg-blur-bg' style={{ backgroundImage: `url('${animePicUrl}')` }} />
                <img className='card-img is-next lazyloaded' style={{ visibility: 'hidden' }} src={episodePicUrl} data-src={episodePicUrl} alt={title} />
                <img className='card-img lazyloaded' src={animePicUrl} data-src={animePicUrl} alt={title} />
              </>
              )
            // anime1 沒有封面圖，改用文字佔位
            : <div className='agh-placeholder'><span>{title}</span></div>}
          {source !== 'ani-gamer' && <span className='agh-source-badge'>{sourceLabel(source)}</span>}
          <a className='line-gradient' style={{ pointerEvents: 'auto' }} href={href} />
          {folderId !== undefined && (
            // 只有按住這個圖示才能拖曳，卡片其他地方維持原本的點擊行為
            <i
              className='agh-drag-handle material-icons-round'
              draggable
              title='拖曳到其他資料夾'
              aria-label={`拖曳 ${title} 到其他資料夾`}
              style={{ pointerEvents: 'auto' }}
              onDragStart={(event) => startDrag(event, { kind: 'anime', bucket, title, source, folderId }, cardRef.current)}
              onDragEnd={endDrag}
            >drag_indicator
            </i>
          )}
          <i
            className={`agh-note-btn material-icons-round${(note ?? '') === '' ? '' : ' has-note'}`}
            title={(note ?? '') === '' ? '新增備註' : note}
            role='button'
            aria-label={`${title} 的備註`}
            style={{ pointerEvents: 'auto' }}
            onClick={(event) => { event.stopPropagation(); setEditingNote(true) }}
          >edit_note
          </i>
          <i className='btn-delete material-icons-round' data-gtm-category='首頁' data-gtm-event='點擊移除繼續觀看卡片' style={{ pointerEvents: 'auto' }} onClick={() => dispatch(removeAnime(target))}>close</i>
          <div
            className={'btn-card-block btn-favorite btn-not-active' + (isFavorite ?? false ? ' btn-is-active' : '')}
            style={{
              width: '40px',
              height: '40px',
              position: 'absolute',
              top: '-4px',
              right: '32px',
              pointerEvents: 'auto',
              transition: '500ms',
              zIndex: 4
            }}
            onClick={() => dispatch(toggleFavorite(target))}
          />
        </div>
      </a>
      <a className='content-block' href={href} data-gtm-category='首頁' data-gtm-event='點擊繼續觀看卡片' tabIndex={0}>
        <div className='img-progress-block' style={{ pointerEvents: 'none' }}>
          <div className='info-row'>
            <div className='episode-block'>
              <img src='https://i2.bahamut.com.tw/anime/pic-tv.svg' alt='pic-tv' />
              <p className='episode-watched' data-episode={`第 ${episode} 集`}>第 {episode} 集</p>
            </div>
            {videoTotalTime > 0 && (
              <p className='time-left' data-time={`剩餘 ${leftMinutes} 分`}>剩餘 {leftMinutes} 分</p>
            )}
          </div>
          {videoTotalTime > 0 && videoWatchTime > 0 && (
            <div className='progress-bar'>
              <div className='progress' style={{ width: `${(videoWatchTime / videoTotalTime) * 100}%` }} data-progress={`${(videoWatchTime / videoTotalTime) * 100}`} />
            </div>
          )}
        </div>
        <div className='content' style={{ pointerEvents: 'none' }}>
          <p className='anime-name'>
            {title}
          </p>
        </div>
      </a>
      {editingNote && <NoteDialog bucket={bucket} anime={anime} onClosed={() => setEditingNote(false)} />}
    </div>
  )
}

// 兩個 tab 共用的排序：最愛在前，其餘依最後觀看時間由新到舊
export const sortEntries = (entries: AnimeCardPayload[]): AnimeCardPayload[] => {
  const byTime = (a: AnimeCardPayload, b: AnimeCardPayload): number => b.anime.timestamp - a.anime.timestamp
  return [
    ...entries.filter(({ anime }) => anime.isFavorite === true).sort(byTime),
    ...entries.filter(({ anime }) => anime.isFavorite !== true).sort(byTime)
  ]
}

export const cardKey = ({ bucket, anime }: AnimeCardPayload): string => `${bucket}/${sourceOf(anime)}/${anime.title}`

// 和站方「繼續觀看」相同的結構，沿用它的卡片樣式；folderOf 有值時卡片顯示拖曳圖示
export const CardGrid = ({ entries, id, folderOf }: { entries: AnimeCardPayload[], id?: string, folderOf?: (entry: AnimeCardPayload) => string }): JSX.Element => (
  <div id={id} className='continue-watch-list slick-initialized slick-slider'>
    <div aria-live='polite' className='slick-list draggable'>
      <div
        style={{
          opacity: '1',
          width: '100%',
          transform: 'translate3d(0px, 0px, 0px)',
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 1fr)',
          gap: '16px',
          transition: '1s'
        }}
        role='listbox'
      >
        {entries.map((entry) => <AnimeCard key={cardKey(entry)} bucket={entry.bucket} anime={entry.anime} folderId={folderOf?.(entry)} />)}
      </div>
    </div>
  </div>
)
