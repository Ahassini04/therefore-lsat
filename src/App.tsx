import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { resumeExam } from './actions'
import { ConfirmHost, FlashHost } from './components/Dialog'
import { Icon, Logo } from './components/Icon'
import { OverlayHost } from './components/OverlayHost'
import { Overlays } from './components/overlays'
import { TooltipLayer } from './components/TooltipLayer'
import { Practice } from './features/pages/Practice'
import { SettingsDialog } from './features/pages/SettingsDialog'
import { Stats } from './features/pages/Stats'
import { Tests } from './features/pages/Tests'
import { Today } from './features/pages/Today'
import { useStoreVersion } from './hooks'
import { loadBank } from './lib/bank'
import { Daily } from './lib/daily'
import { dayKey } from './lib/util'

type Boot = { state: 'loading'; bytes: number } | { state: 'ready' } | { state: 'error'; message: string }

const TITLES: Record<string, string> = { '/': 'Today', '/practice': 'Practice', '/tests': 'Tests', '/stats': 'Stats' }

export function App() {
  const [boot, setBoot] = useState<Boot>({ state: 'loading', bytes: 0 })

  useEffect(() => {
    let live = true
    loadBank((bytes) => live && setBoot({ state: 'loading', bytes }))
      .then(() => {
        if (!live) return
        Daily.settle()
        setBoot({ state: 'ready' })
        // pick up a test or a sprint that was running when the page closed
        if (!resumeExam()) {
          const rec = Daily.get()
          if (rec && !rec.done && Daily.left(rec) > 0) Overlays.open({ kind: 'sprint', day: dayKey(), ids: rec.qs, start: rec.s, a: rec.a })
        }
      })
      .catch((e: unknown) => live && setBoot({ state: 'error', message: e instanceof Error ? e.message : String(e) }))
    return () => {
      live = false
    }
  }, [])

  return (
    <>
      <Header ready={boot.state === 'ready'} />
      <main>
        {boot.state === 'ready' ? (
          <Pages />
        ) : boot.state === 'error' ? (
          <div className="wrap boot">
            <p className="boot-t">The question bank didn’t load.</p>
            <p className="boot-s">{boot.message}. Check your connection, then reload the page.</p>
          </div>
        ) : (
          <div className="wrap boot">
            <p className="boot-t">Loading the question bank…</p>
            <div className="meter">
              <i style={{ width: `${Math.min(96, 4 + boot.bytes / 9000)}%` }} />
            </div>
            <p className="boot-s">{boot.bytes ? `${Math.round(boot.bytes / 1024)} KB received` : ''}</p>
          </div>
        )}
      </main>
      <footer className="foot">
        <div className="wrap">
          <p>
            <b>Therefore</b> — original practice questions written in the style of the LSAT. Not affiliated with or endorsed by the Law School Admission Council.
            Official PrepTests are on <a href="https://www.lsac.org/lawhub">LawHub</a>.
          </p>
        </div>
      </footer>
      {boot.state === 'ready' && <OverlayHost />}
      <ConfirmHost />
      <FlashHost />
      <TooltipLayer />
    </>
  )
}

function Header({ ready }: { ready: boolean }) {
  useStoreVersion()
  const [settings, setSettings] = useState(false)
  const streak = ready ? Daily.streak() : 0
  return (
    <header className="top">
      <div className="wrap bar">
        <Link className="brand" to="/">
          <Logo />
          Therefore
        </Link>
        <nav className="tabs" aria-label="Sections">
          <NavLink to="/" end>
            Today
          </NavLink>
          <NavLink to="/practice">Practice</NavLink>
          <NavLink to="/tests">Tests</NavLink>
          <NavLink to="/stats">Stats</NavLink>
        </nav>
        <div className="meta">
          {streak > 0 && (
            <span className="streak">
              <b>{streak}</b>-day streak
            </span>
          )}
          <button className="icon" type="button" aria-label="Settings and backup" onClick={() => setSettings(true)}>
            <Icon name="gear" />
          </button>
        </div>
      </div>
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
    </header>
  )
}

function Pages() {
  const { pathname } = useLocation()
  const [day, setDay] = useState(dayKey)

  useEffect(() => {
    document.title = `${TITLES[pathname] ?? 'Today'} · Therefore`
    window.scrollTo(0, 0)
  }, [pathname])

  // close out sprints whose clock ran out, and roll over at midnight
  useEffect(() => {
    const check = () => {
      Daily.settle()
      setDay(dayKey())
    }
    const t = setInterval(check, 1000)
    const vis = () => !document.hidden && check()
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])

  return (
    <Routes key={day}>
      <Route path="/" element={<Today />} />
      <Route path="/practice" element={<Practice />} />
      <Route path="/tests" element={<Tests />} />
      <Route path="/stats" element={<Stats />} />
      <Route path="*" element={<Today />} />
    </Routes>
  )
}
