import { create } from 'zustand'
import type { User } from '../types'

interface AuthStore {
  user: User | null
  token: string | null
  isLoading: boolean
  setUser: (user: User | null) => void
  setToken: (token: string | null) => void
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
const restored = storedPlayer()

export const useAuthStore = create<AuthStore>((set) => ({
  user: restored,
  token: restored ? localStorage.getItem('token') : null,
  isLoading: false,
  setUser: (user) => {
    set({ user })
    if (user) localStorage.setItem('user', JSON.stringify(user))
    else localStorage.removeItem('user')
  },
  setToken: (token) => {
    set({ token })
    if (token) localStorage.setItem('token', token)
    else localStorage.removeItem('token')
  },
  setIsLoading: (loading) => set({ isLoading: loading }),
  logout: () => {
    set({ user: null, token: null })
    localStorage.removeItem('user')
    localStorage.removeItem('token')
  },
}))
