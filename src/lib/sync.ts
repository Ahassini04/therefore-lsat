/**
 * Cloud sync through Supabase. Optional: without VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
 * the site keeps working on localStorage alone and hides sign-in.
 *
 * Each progress document (see storage.ts) is one row in public.progress_docs, keyed by
 * (user_id, name). Documents merge per key (mergeDoc), so syncing is: pull every row and
 * merge it in, then for each document that changed here, merge with the row again and upsert.
 * Row-level security limits every user to their own rows (supabase/schema.sql).
 */
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { mergeDoc, Store, type Doc } from './storage'

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const TABLE = 'progress_docs'

export type SyncStatus = 'off' | 'signed-out' | 'syncing' | 'synced' | 'error'
export interface SyncState {
  status: SyncStatus
  email?: string
  name?: string
  avatar?: string
  at?: number
  error?: string
}

let state: SyncState = { status: URL && KEY ? 'signed-out' : 'off' }
const listeners = new Set<() => void>()
function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

let sb: SupabaseClient | null = null
let userId: string | null = null
const dirty = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let running: Promise<void> | null = null

const synced = (name: string) => !name.startsWith('~')

export const Sync = {
  enabled: !!(URL && KEY),
  get: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },

  init() {
    if (!URL || !KEY || sb) return
    sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
    sb.auth.onAuthStateChange((_event, session) => {
      // never await Supabase calls inside this callback; defer the work
      setTimeout(() => void onSession(session), 0)
    })
    Store.onWrite((name) => {
      if (!userId || !synced(name)) return
      dirty.add(name)
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), 1500)
    })
    Store.onWipe(() => {
      if (userId && sb) void sb.from(TABLE).delete().eq('user_id', userId)
    })
    const refresh = () => {
      if (!document.hidden && userId) void full()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pagehide', () => void flush())
  },

  async signIn() {
    if (!sb) return
    const redirectTo = location.origin + location.pathname
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
    if (error) set({ status: 'error', error: error.message })
  },

  async signOut() {
    if (!sb) return
    await flush()
    await sb.auth.signOut()
  },

  /** Pull and push now. */
  now: () => full(),
}

async function onSession(session: Session | null) {
  const id = session?.user.id ?? null
  if (!session || !id) {
    userId = null
    set({ status: 'signed-out', email: undefined, name: undefined, avatar: undefined })
    return
  }
  const meta = session.user.user_metadata as { full_name?: string; name?: string; avatar_url?: string; picture?: string }
  const first = id !== userId
  userId = id
  set({ email: session.user.email, name: meta.full_name ?? meta.name, avatar: meta.avatar_url ?? meta.picture })
  if (first) await full()
}

/** Pull every row, merge it in, then push everything this device has that the cloud lacks. */
function full(): Promise<void> {
  if (running) return running
  running = (async () => {
    if (!sb || !userId) return
    set({ status: 'syncing' })
    try {
      const { data, error } = await sb.from(TABLE).select('name, body').eq('user_id', userId)
      if (error) throw error
      const remote = new Map<string, Doc>()
      for (const r of data ?? []) {
        remote.set(r.name as string, r.body as Doc)
        Store.mergeIn(r.name as string, r.body as Doc)
      }
      const rows = []
      for (const [name, local] of Object.entries(Store.docs)) {
        if (!synced(name)) continue
        const [, cloudLacks] = mergeDoc(remote.get(name), local)
        if (cloudLacks) rows.push({ user_id: userId, name, body: local, updated_at: new Date().toISOString() })
      }
      if (rows.length) {
        const { error: e2 } = await sb.from(TABLE).upsert(rows, { onConflict: 'user_id,name' })
        if (e2) throw e2
      }
      dirty.clear()
      set({ status: 'synced', at: Date.now(), error: undefined })
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
    } finally {
      running = null
    }
  })()
  return running
}

/** Push documents changed here since the last sync, merging with the cloud copy first. */
async function flush() {
  if (!sb || !userId || !dirty.size) return
  if (running) await running
  const names = [...dirty]
  dirty.clear()
  set({ status: 'syncing' })
  try {
    const { data, error } = await sb.from(TABLE).select('name, body').eq('user_id', userId).in('name', names)
    if (error) throw error
    for (const r of data ?? []) Store.mergeIn(r.name as string, r.body as Doc)
    const rows = names.map((name) => ({ user_id: userId, name, body: Store.doc(name), updated_at: new Date().toISOString() }))
    const { error: e2 } = await sb.from(TABLE).upsert(rows, { onConflict: 'user_id,name' })
    if (e2) throw e2
    set({ status: 'synced', at: Date.now(), error: undefined })
  } catch (e) {
    for (const n of names) dirty.add(n)
    set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
  }
}
