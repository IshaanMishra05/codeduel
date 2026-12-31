import { create } from 'zustand'
import type { User } from '../types'
import client from '../services/client'

interface AuthStore {
  user: User | null
  status: 'checking' | 'ready' | 'unavailable'
  setUser: (user: User | null) => void
}

const sessionSignal = 'codeduel:session'
let revision = 0
let channel: BroadcastChannel | undefined

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  status: 'checking',
  setUser: (user) => {
    // A pending lookup must never restore the player from before login/logout.
    revision++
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
export async function refreshSession(lock = true) {
  const request = ++revision
  if (lock) useAuthStore.setState({ user: null, status: 'checking' })
  try {
    const { data, status } = await client.get<User>('/auth/session')
    if (request !== revision) return
    if (status === 204) useAuthStore.setState({ user: null, status: 'ready' })
    else if (Number.isSafeInteger(data?.id) && typeof data.username === 'string') {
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
    channel.onmessage = () => void refreshSession()
  } catch {
    // Storage events and focus checks still work without BroadcastChannel.
  }
  window.addEventListener('storage', ({ key }) => {
    if (key === sessionSignal || key === 'user' || key === 'token' || key === null) void refreshSession()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void refreshSession()
  })
  window.addEventListener('focus', () => {
    const { status } = useAuthStore.getState()
    if (status !== 'checking') void refreshSession(status === 'unavailable')
  })
  void refreshSession()
}
