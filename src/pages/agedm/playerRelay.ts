import { PROGRESS_MESSAGE, ProgressMessage } from './parse'

// AGE動漫的播放器是嵌在播放頁裡的跨網域 iframe，上層頁面讀不到影片進度。
// 同一份腳本在 iframe 裡每秒回報正在播放的影片進度，由上層頁面寫進紀錄；這裡不讀寫任何資料。
export const PARENT_ORIGIN = 'https://www.agedm.io'

export default (): void => {
  if (window.top === window) return
  setInterval(() => {
    const video = [...document.querySelectorAll('video')].find((item) => !item.paused)
    if (video === undefined) return
    const message: ProgressMessage = { type: PROGRESS_MESSAGE, currentTime: video.currentTime, duration: video.duration }
    window.parent.postMessage(message, PARENT_ORIGIN)
  }, 1000)
}
