// 資料版本 2.1.0 的凍結測試資料（不要修改）。
// history：只有 2.1.0 的腳本可能寫出的紀錄（有 note / noteTime，還沒有資料夾）；
// upgraded：升級到 2.2.0 之後應有的內容——MINOR 只有新增欄位，所以內容相同。
// 刻意不使用 Anime 型別，之後型別改變時這份資料仍維持 2.1.0 的原樣。

const bahamut = {
  source: 'ani-gamer',
  id: '49874',
  title: '葬送的芙莉蓮',
  timestamp: 1789000000000,
  episode: '12',
  episodePicUrl: 'https://p2.bahamut.com.tw/B/2KU/episode.jpg',
  animePicUrl: 'https://p2.bahamut.com.tw/B/2KU/anime.jpg',
  videoWatchTime: 615.5,
  videoTotalTime: 1420.25
}

const anime1 = {
  source: 'anime1',
  id: '30152',
  title: 'LIAR GAME 詐欺遊戲',
  seriesId: '1898',
  timestamp: 1789500000000,
  episode: '24',
  episodePicUrl: '',
  animePicUrl: '',
  videoWatchTime: 300,
  videoTotalTime: 1440
}

const history = {
  tester: [
    { ...bahamut, isFavorite: true, favoriteTime: 1788000000000, note: '最後三集最精彩', noteTime: 1788500000000 },
    { ...bahamut, title: '間諜家家酒', id: '32000', timestamp: 1788400000000, removeTime: 1788400000001, note: '', noteTime: 1788400000002 }
  ],
  '@shared': [{ ...anime1, note: '看到第 24 集', noteTime: 1789500000001 }]
}

export const v21 = {
  version: '2.1.0',
  history,
  upgradedVersion: '2.2.0',
  upgraded: history
}
