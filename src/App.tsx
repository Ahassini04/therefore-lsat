import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { resumeExam } from './actions'
import { ConfirmHost, FlashHost } from './components/Dialog'
import { Icon, Logo } from './components/Icon'
import { OverlayHost } from './components/OverlayHost'
import { Overlays } from './components/overlays'
import { TooltipLayer } from './components/TooltipLayer'
import { Practice } from './features/pages/Practice'
import { Privacy } from './features/pages/Privacy'
import { SettingsDialog } from './features/pages/SettingsDialog'
import { Stats } from './features/pages/Stats'
import { Tests } from './features/pages/Tests'
import { Today } from './features/pages/Today'
import { useStoreVersion, useSync } from './hooks'
import { Sync } from './lib/sync'
import { loadBank } from './lib/bank'
import { Daily } from './lib/daily'
import { dayKey } from './lib/util'

type Boot = { state: 'loading'; bytes: number } | { state: 'ready' } | { state: 'error'; message: string }

const TITLES: Record<string, string> = { '/': 'Today', '/practice': 'Practice', '/tests': 'Tests', '/stats': 'Stats', '/privacy': 'Privacy' }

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
    <div className="desk">
      <div className="binder">
        <div className="page">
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
                <b>Therefore</b> — original practice questions written in the style of the LSAT. Not affiliated with or endorsed by the Law School Admission
                Council. Official PrepTests are on <a href="https://www.lsac.org/lawhub">LawHub</a>. <Link to="/privacy">Privacy</Link>
              </p>
            </div>
          </footer>
        </div>
        <IndexTabs />
      </div>
      {boot.state === 'ready' && <OverlayHost />}
      <ConfirmHost />
      <FlashHost />
      <TooltipLayer />
    </div>
  )
}

const SECTIONS = [
  { to: '/', label: 'Today', sec: 'today' },
  { to: '/practice', label: 'Practice', sec: 'prac' },
  { to: '/tests', label: 'Tests', sec: 'test' },
  { to: '/stats', label: 'Stats', sec: 'stat' },
] as const

/** The coloured index tabs down the binder's edge; also sets the page's accent colour. */
function IndexTabs() {
  const { pathname } = useLocation()
  const cur = SECTIONS.find((s) => s.to === pathname) ?? SECTIONS[0]
  useEffect(() => {
    document.body.dataset.sec = cur.sec
  }, [cur.sec])
  return (
    <nav className="itabs" aria-label="Sections">
      {SECTIONS.map((s) => (
        <NavLink key={s.to} to={s.to} end className={'t-' + s.sec}>
          {s.label}
        </NavLink>
      ))}
    </nav>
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
          therefore
        </Link>
        <div className="meta">
          {streak > 0 && (
            <span className="streak">
              <b>{streak}</b> day streak
            </span>
          )}
          <Account onOpen={() => setSettings(true)} />
          <button className="icon" type="button" aria-label="Settings and backup" onClick={() => setSettings(true)}>
            <Icon name="gear" />
          </button>
        </div>
      </div>
      {settings && <SettingsDialog onClose={() => setSettings(false)} />}
    </header>
  )
}

/** Sign-in button, or the signed-in person with a sync light. Hidden when Supabase isn't configured. */
function Account({ onOpen }: { onOpen: () => void }) {
  const st = useSync()
  if (st.status === 'off') return null
  if (st.status === 'signed-out')
    return (
      <button className="signin" type="button" onClick={() => void Sync.signIn()}>
        <GoogleMark />
        Sign in
      </button>
    )
  const who = st.name ?? st.email ?? 'You'
  const label = st.status === 'error' ? 'Sync problem' : st.status === 'syncing' ? 'Saving…' : 'Saved'
  return (
    <button className={'who s-' + st.status} type="button" onClick={onOpen} data-tip={`${who} · ${label}`} aria-label={`Account: ${who}. ${label}`}>
      {st.avatar ? <img src={st.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="ini">{who.slice(0, 1).toUpperCase()}</span>}
      <i className="light" />
    </button>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
    </svg>
  )
}

function Pages() {
  const { pathname } = useLocation()
  const [day, setDay] = useState(dayKey)

  useEffect(() => {
    document.title = `${TITLES[pathname] ?? 'Today'} · Therefore`
    // a #section link scrolls itself (see Stats)
    if (!location.hash) window.scrollTo(0, 0)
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
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Today />} />
    </Routes>
  )
}
