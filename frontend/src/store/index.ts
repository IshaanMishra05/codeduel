import { create } from 'zustand'
import type { User } from '../types'

interface AuthStore {
  user: User | null
  isLoading: boolean
  setUser: (user: User | null) => void
  setIsLoading: (loading: boolean) => void
  logout: () => void
}

function storedPlayer(): User | null {
  try {
    const player = JSON.parse(localStorage.getItem('user') ?? 'null')
    return player && typeof player.username === 'string' && player.id != null ? player : null
  } catch {
    return null
  }
}
// Earlier releases persisted a bearer token. Require one fresh sign-in on upgrade.
if (localStorage.getItem('token')) {
  localStorage.removeItem('user')
  localStorage.removeItem('token')
}
const restored = storedPlayer()

export const useAuthStore = create<AuthStore>((set) => ({
  user: restored,
  isLoading: false,
  setUser: (user) => {
    set({ user })
    if (user) localStorage.setItem('user', JSON.stringify(user))
    else localStorage.removeItem('user')
  },
  setIsLoading: (loading) => set({ isLoading: loading }),
  logout: () => {
    set({ user: null })
    localStorage.removeItem('user')
    localStorage.removeItem('token')
  },
}))
