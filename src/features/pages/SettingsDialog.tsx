import { useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { ask, toast } from '../../components/notify'
import { useStoreVersion, useSync } from '../../hooks'
import { Sync } from '../../lib/sync'
import { fmtTs } from '../../lib/util'
import { Settings, type Theme } from '../../lib/settings'
import { Store } from '../../lib/storage'
import { Seg } from './Practice'

type View = 'main' | 'show-code' | 'restore'

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  useStoreVersion()
  const st = Settings.get()
  const sync = useSync()
  const [view, setView] = useState<View>('main')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')

  const copy = async () => {
    const c = Store.backup()
    try {
      await navigator.clipboard.writeText(c)
      toast('Backup code copied. Paste it somewhere safe.')
    } catch {
      setCode(c)
      setView('show-code')
    }
  }
  const restore = () => {
    try {
      Store.restore(code.trim())
      onClose()
      toast('Progress restored.')
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      setMsg(m.startsWith('That') ? m : 'That code couldn’t be read. Make sure you copied all of it.')
    }
  }
  const erase = async () => {
    onClose()
    if (
      await ask(
        'Erase all progress?',
        Sync.get().status === 'signed-out' || Sync.get().status === 'off'
          ? 'This removes every answer, sprint and test result from this browser. It can’t be undone. Copy a backup code first if you might want it back.'
          : 'This removes every answer, sprint and test result from this browser and from your account. It can’t be undone.',
        'Erase everything',
        'Cancel',
        true,
      )
    ) {
      Store.wipe()
      toast('All progress erased.')
    }
  }

  const demo = async () => {
    onClose()
    if (await ask('Load demo progress?', 'This replaces everything in this browser with five weeks of made-up answers, sprints and tests.', 'Load demo', 'Cancel', true)) {
      const { loadDemo } = await import('../../lib/demo')
      loadDemo()
      toast('Demo progress loaded.')
    }
  }

  if (view === 'show-code')
    return (
      <Dialog onClose={onClose} label="Backup code">
        <h2>Backup code</h2>
        <p className="sub">Copy everything in the box and keep it somewhere safe.</p>
        <textarea rows={8} readOnly value={code} onFocus={(e) => e.target.select()} autoFocus />
        <div className="row">
          <button className="btn pri" data-close>
            Done
          </button>
        </div>
      </Dialog>
    )

  if (view === 'restore')
    return (
      <Dialog onClose={onClose} label="Restore progress">
        <h2>Restore progress</h2>
        <p className="sub">Paste a backup code. It is merged with what’s already here, so nothing is lost.</p>
        <textarea rows={8} placeholder="Paste the code here" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        {msg && <p className="small">{msg}</p>}
        <div className="row">
          <button className="btn" data-close>
            Cancel
          </button>
          <button className="btn pri" onClick={restore} disabled={!code.trim()}>
            Restore
          </button>
        </div>
      </Dialog>
    )

  return (
    <Dialog onClose={onClose} label="Settings">
      <h2>Settings</h2>
      {sync.status !== 'off' && (
        <div className="field">
          <span>Account</span>
          {sync.status === 'signed-out' ? (
            <>
              <p className="note">Sign in with Google to save every answer to your account and pick up where you left off on any device.</p>
              <div className="btns">
                <button className="btn pri" onClick={() => void Sync.signIn()}>
                  Sign in with Google
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="note">
                Signed in as <b>{sync.email ?? sync.name}</b>.{' '}
                {sync.status === 'error'
                  ? `Couldn’t reach the server (${sync.error}). Your answers are safe in this browser and will upload when it’s back.`
                  : sync.status === 'syncing'
                    ? 'Saving…'
                    : `Everything is saved to your account${sync.at ? `, last at ${fmtTs(sync.at)}` : ''}.`}
              </p>
              <div className="btns">
                <button className="btn" onClick={() => void Sync.now()}>
                  Sync now
                </button>
                <button className="btn" onClick={() => void Sync.signOut()}>
                  Sign out
                </button>
              </div>
            </>
          )}
        </div>
      )}
      <div className="field">
        <span>Question text size</span>
        <Seg label="Question text size" value={st.size} onChange={(size) => Settings.set({ size })} options={[[0, 'Small'], [1, 'Medium'], [2, 'Large'], [3, 'Extra large']]} />
      </div>
      <div className="field">
        <span>Appearance</span>
        <Seg<Theme> label="Appearance" value={st.theme} onChange={(theme) => Settings.set({ theme })} options={[['system', 'Match device'], ['light', 'Light'], ['dark', 'Dark']]} />
      </div>
      <label style={{ display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer' }}>
        <input type="checkbox" checked={st.showType} onChange={(e) => Settings.set({ showType: e.target.checked })} />
        Show the question type while practicing
      </label>
      <div className="field">
        <span>Your progress</span>
        <p className="note">{Store.label()}</p>
        <div className="btns">
          <button className="btn" onClick={copy}>
            Copy backup code
          </button>
          <button
            className="btn"
            onClick={() => {
              setCode('')
              setMsg('')
              setView('restore')
            }}
          >
            Restore from a code
          </button>
        </div>
      </div>
      <div className="field">
        <span>Start over</span>
        <div className="btns">
          <button className="btn danger" onClick={erase}>
            Erase all progress
          </button>
        </div>
      </div>
      {import.meta.env.DEV && (sync.status === 'off' || sync.status === 'signed-out') && (
        <div className="field">
          <span>Developer</span>
          <p className="note">Only on localhost. Fills this browser with sample progress so the Stats and Tests pages have data.</p>
          <div className="btns">
            <button className="btn" onClick={demo}>
              Load demo progress
            </button>
          </div>
        </div>
      )}
      <div className="row">
        <button className="btn pri" data-close>
          Done
        </button>
      </div>
    </Dialog>
  )
}
