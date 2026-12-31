import { create } from 'zustand'
import type { User } from '../types'
import client from '../services/client'

interface AuthStore {
  user: User | null
  status: 'checking' | 'ready' | 'unavailable' | 'expired'
  setUser: (user: User | null) => void
}

const sessionSignal = 'codeduel:session'
let revision = 0
let channel: BroadcastChannel | undefined
// Keep only the fact of a prior login while drafts are locked, even across a retry.
let hadSession = false

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  status: 'checking',
  setUser: (user) => {
    // A pending lookup must never restore the player from before login/logout.
    revision++
    hadSession = !!user
    set({ user, status: 'ready' })
    try {
      if (channel) channel.postMessage('changed')
      else localStorage.setItem(sessionSignal, crypto.randomUUID())
    } catch {
      // Focus checks still work when neither notification mechanism is available.
    }
  },
}))

// Cross-tab messages are invalidations only. Never open a draft based on a cached ID.
export async function refreshSession(mode: 'verify' | 'background' | 'changed' = 'verify') {
  const request = ++revision
  const lock = mode !== 'background'
  // A deliberate sign-out in another tab should return practice to guest mode.
  if (mode === 'changed') hadSession = false
  if (lock) useAuthStore.setState({ user: null, status: 'checking' })
  try {
    const { data, status } = await client.get<User>('/auth/session')
    if (request !== revision) return
    if (status === 204) {
      const expired = hadSession
      hadSession = false
      useAuthStore.setState({ user: null, status: expired ? 'expired' : 'ready' })
    } else if (Number.isSafeInteger(data?.id) && typeof data.username === 'string') {
      hadSession = true
      useAuthStore.setState({ user: data, status: 'ready' })
    } else {
      useAuthStore.setState({ user: null, status: 'unavailable' })
    }
  } catch {
    if (request === revision && lock) useAuthStore.setState({ status: 'unavailable' })
  }
}

export function startSessionSync() {
  try {
    // Remove legacy identity caches. Only the server can identify the current player.
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  } catch {
    // Accessing window.localStorage itself can throw.
  }
  try {
    channel = new BroadcastChannel(sessionSignal)
    channel.onmessage = () => void refreshSession('changed')
  } catch {
    // Storage events and focus checks still work without BroadcastChannel.
  }
  window.addEventListener('storage', ({ key }) => {
    if (key === sessionSignal) void refreshSession('changed')
    else if (key === 'user' || key === 'token' || key === null) void refreshSession()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void refreshSession()
  })
  window.addEventListener('focus', () => {
    const { status } = useAuthStore.getState()
    if (status === 'ready') void refreshSession('background')
    if (status === 'unavailable') void refreshSession()
  })
  // Practice can stay open without making any authenticated requests.
  window.setInterval(() => {
    if (!document.hidden && useAuthStore.getState().user) void refreshSession('background')
  }, 60_000)
  void refreshSession()
}
