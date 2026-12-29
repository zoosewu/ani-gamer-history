import { useEffect, useState } from 'react'
import { version } from '../../../package.json'
import { cachedProjects, OtherProject, platformLabels, PORTFOLIO_URL, refreshProjects } from '@/about/projects'
import { projectsCacheStore, readUpdateCheckState, writeUpdateCheckState } from '@/about/storage'
import { AUTO_CHECK_INTERVAL, fetchLatestVersion, UpdateCheckState } from '@/about/updateCheck'
import { isNewerVersion } from '@/about/version'
import { SCRIPT_DOWNLOAD_URL } from '@/scriptMeta'
import { gmRequest } from '@/sync/gmRequest'
import { formatRelativeTime } from './format'
import './AboutPage.css'

// App 名稱與 apex-code API 的 name 一致；版面與用語依 zoo-release 的 docs/UI.md 第 2、3 節
const APP_NAME = 'Ani Gamer History'
const TAGLINE = '永久保存巴哈姆特動畫瘋的觀看紀錄'
const LICENSE = 'AGPL-3.0-only'
const REPO = 'https://github.com/zoosewu/ani-gamer-history'

type CheckPhase = 'idle' | 'checking' | 'failed'

const ExternalLink = ({ href, children }: { href: string, children: string }): JSX.Element => (
  <a className='agh-about-link' href={href} target='_blank' rel='noreferrer'>{children}</a>
)

const useUpdateCheck = (): { state: UpdateCheckState, phase: CheckPhase, check: () => Promise<void>, setAutoCheck: (value: boolean) => void } => {
  const [state, setState] = useState(readUpdateCheckState)
  const [phase, setPhase] = useState<CheckPhase>('idle')

  const save = (next: UpdateCheckState): void => {
    writeUpdateCheckState(next)
    setState(next)
  }

  const check = async (): Promise<void> => {
    setPhase('checking')
    try {
      const latestVersion = await fetchLatestVersion(gmRequest)
      save({ ...readUpdateCheckState(), lastCheckedAt: Date.now(), latestVersion })
      setPhase('idle')
    } catch {
      setPhase('failed')
    }
  }

  useEffect(() => {
    const { autoCheck, lastCheckedAt } = state
    if (autoCheck && (lastCheckedAt === null || Date.now() - lastCheckedAt > AUTO_CHECK_INTERVAL)) void check()
  }, [])

  return { state, phase, check, setAutoCheck: (autoCheck) => save({ ...state, autoCheck }) }
}

const UpdateStatus = ({ state, phase, onRetry }: { state: UpdateCheckState, phase: CheckPhase, onRetry: () => void }): JSX.Element => {
  if (phase === 'checking') return <p className='agh-about-status'>檢查中…</p>
  if (phase === 'failed') {
    return (
      <div className='agh-about-status'>
        <span>無法檢查更新</span>
        <button type='button' className='agh-button' onClick={onRetry}>重試</button>
      </div>
    )
  }
  const { latestVersion, lastCheckedAt } = state
  if (latestVersion !== null && isNewerVersion(latestVersion, version)) {
    return (
      <div className='agh-about-status'>
        <span>有新版本 v{latestVersion}</span>
        <a className='agh-button' href={`${REPO}/releases`} target='_blank' rel='noreferrer'>版本說明</a>
        {/* 打開發佈的 userscript，Tampermonkey 會跳出更新畫面 */}
        <a className='agh-button is-primary' href={SCRIPT_DOWNLOAD_URL} target='_blank' rel='noreferrer'>更新</a>
      </div>
    )
  }
  if (lastCheckedAt === null) return <p className='agh-about-status'>尚未檢查更新</p>
  return <p className='agh-about-status'>已是最新版（上次檢查：{formatRelativeTime(lastCheckedAt)}）</p>
}

const ProjectCard = ({ project }: { project: OtherProject }): JSX.Element => (
  <a className='agh-project' href={project.repo} target='_blank' rel='noreferrer'>
    {project.cover !== null && <img className='agh-project-cover' src={project.cover} alt='' width={320} height={200} loading='lazy' />}
    <span className='agh-project-name'>{project.name}</span>
    {project.tagline !== '' && <span className='agh-project-tagline'>{project.tagline}</span>}
    {project.platforms.length > 0 && <span className='agh-project-platforms'>{platformLabels(project.platforms)}</span>}
  </a>
)

// 先顯示上次的快取，需要時才在背景更新；沒有資料或沒有其他專案時整個區塊不顯示
const OtherProjects = (): JSX.Element | null => {
  const [projects, setProjects] = useState<OtherProject[]>(() => cachedProjects(projectsCacheStore) ?? [])
  useEffect(() => {
    let active = true
    void refreshProjects(gmRequest, projectsCacheStore).then((list) => { if (active && list !== null) setProjects(list) })
    return () => { active = false }
  }, [])
  if (projects.length === 0) return null
  return (
    <>
      <hr className='agh-about-divider' />
      <section className='agh-about-projects'>
        <div className='agh-about-projects-header'>
          <h4 className='agh-section-title'>作者的其他專案</h4>
          <ExternalLink href={PORTFOLIO_URL}>查看全部</ExternalLink>
        </div>
        <div className='agh-project-grid'>
          {projects.map((project) => <ProjectCard key={project.id} project={project} />)}
        </div>
      </section>
    </>
  )
}

export const AboutPage = (): JSX.Element => {
  const { state, phase, check, setAutoCheck } = useUpdateCheck()
  return (
    <div className='agh-page agh-about'>
      <div className='agh-about-head'>
        <span className='agh-about-name'>{APP_NAME}</span>
        <span className='agh-about-version'>v{version}</span>
        <button type='button' className='agh-button agh-about-check' disabled={phase === 'checking'} onClick={() => { void check() }}>檢查更新</button>
      </div>
      <p className='agh-about-tagline'>{TAGLINE}</p>
      <UpdateStatus state={state} phase={phase} onRetry={() => { void check() }} />
      <label className='agh-about-auto'>
        <input type='checkbox' checked={state.autoCheck} onChange={(event) => { setAutoCheck(event.target.checked) }} />
        <span>自動檢查更新</span>
      </label>
      <nav className='agh-about-links' aria-label='相關連結'>
        <ExternalLink href={`${REPO}/releases`}>版本說明</ExternalLink>
        <span aria-hidden='true'>·</span>
        <ExternalLink href={REPO}>原始碼</ExternalLink>
        <span aria-hidden='true'>·</span>
        <ExternalLink href={`${REPO}/issues`}>回報問題</ExternalLink>
        <span aria-hidden='true'>·</span>
        <ExternalLink href={`${REPO}/blob/master/LICENSE`}>{`授權 ${LICENSE}`}</ExternalLink>
      </nav>
      <OtherProjects />
    </div>
  )
}
