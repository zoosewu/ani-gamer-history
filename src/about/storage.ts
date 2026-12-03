import { GM_getValue, GM_setValue } from '$'
import { CacheStore } from './projects'
import { parseUpdateCheckState, UpdateCheckState } from './updateCheck'

const UPDATE_CHECK_KEY = 'updateCheck'
const PROJECTS_CACHE_KEY = 'apexProjects'

export const readUpdateCheckState = (): UpdateCheckState => parseUpdateCheckState(GM_getValue<unknown>(UPDATE_CHECK_KEY, null))
export const writeUpdateCheckState = (state: UpdateCheckState): void => GM_setValue(UPDATE_CHECK_KEY, state)

export const projectsCacheStore: CacheStore = {
  read: () => GM_getValue<unknown>(PROJECTS_CACHE_KEY, null),
  write: (cache) => GM_setValue(PROJECTS_CACHE_KEY, cache)
}
