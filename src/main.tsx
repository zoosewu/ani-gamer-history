import { of, tap } from 'rxjs'
import home from './pages/home/HomeIndex'
import video from './pages/video/VideoIndex'
import gather from './pages/mygather/MyGatherIndex'
import anime1 from './pages/anime1/Anime1Index'
import agedm from './pages/agedm/AgedmIndex'
import playerRelay from './pages/agedm/playerRelay'
import { store } from '@/pages/redux/store'
import { setupHistoryPersistence } from '@/history/persistence'
import { setupSyncPersistence } from '@/sync/syncPersistence'
import { setupPreferencesPersistence } from '@/preferences/persistence'
import { setupSyncTriggers } from '@/sync/triggers'
import { setupMenu } from '@/sync/menu'
import _ from 'lodash'
_.noConflict() // necessary for import lodash
const host = window.location.hostname
if (host.endsWith('.wuzhoupai.com')) {
  // AGE動漫的播放器 iframe：只回報影片進度，不保存、不同步
  playerRelay()
} else {
  setupHistoryPersistence()
  setupSyncPersistence()
  setupPreferencesPersistence()
  setupSyncTriggers()
  setupMenu()
  console.log('Init ani-gamer-history', store.getState().animeHistory)
  if (host === 'anime1.me') {
    anime1()
  } else if (host === 'www.agedm.io') {
    agedm()
  } else {
    of(new URL(document.URL))
      .pipe(
        tap(gather), // Initialize MyGather page
        tap(video), // Initialize Video page
        tap(home) // Initialize Home page
      ).subscribe()
  }
}
