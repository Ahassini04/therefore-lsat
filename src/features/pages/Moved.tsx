import { useState } from 'react'
import { Logo } from '../../components/Icon'
import { NEW_ORIGIN, moveWithProgress } from '../../lib/move'

/** Shown on the old address to anyone with progress saved there. */
export function Moved() {
  const [state, setState] = useState<'idle' | 'moving' | 'done' | 'failed' | 'blocked'>('idle')
  const host = NEW_ORIGIN.replace(/^https?:\/\//, '')
  const go = async () => {
    setState('moving')
    setState(await moveWithProgress())
  }
  return (
    <div className="desk">
      <div className="binder">
        <div className="paper">
          <main className="wrap page moved">
            <p className="brand">
              <Logo />
              lock in
            </p>
            <h1>We’ve moved.</h1>
            <p className="lede">
              Therefore is now <b>Lock In</b>, at <b>{host}</b>. Your answers, sprints and test scores are saved in this browser, so bring them with you.
            </p>
            {state === 'done' ? (
              <p className="lede">Done. Your progress is on the new site, and you can close this tab.</p>
            ) : (
              <div className="btns">
                <button className="btn pri" disabled={state === 'moving'} onClick={go}>
                  {state === 'moving' ? 'Moving your progress…' : 'Go to Lock In with my progress'}
                </button>
              </div>
            )}
            {(state === 'failed' || state === 'blocked') && (
              <p className="small">
                {state === 'blocked' ? 'Your browser blocked the new tab. Allow pop-ups for this site and try again, or' : 'That didn’t work. Instead,'} copy a backup
                code (Settings, then Copy backup code, on the old site) and restore it on <a href={NEW_ORIGIN}>{host}</a>.
              </p>
            )}
            <p className="small">If you sign in with Google, your progress is also saved to your account, and you can just sign in on the new site.</p>
          </main>
        </div>
      </div>
    </div>
  )
}
