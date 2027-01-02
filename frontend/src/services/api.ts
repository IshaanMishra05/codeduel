import { refreshSession, useAuthStore } from '../store'
import client from './client'
import type { AuthResponse, Problem } from '../types'

export const authAPI = {
  signOut: async () => {
    await client.post('/auth/logout')
    useAuthStore.getState().setUser(null)
  },
  register: (username: string, email: string, password: string) =>
    client.post<AuthResponse>('/auth/register', { username, email, password }),
  login: (username: string, password: string) =>
    client.post<AuthResponse>('/auth/login', { username, password }),
}

export const problemsAPI = {
  getAll: () => client.get<Problem[]>('/problems'),
  getById: (id: string | number) => client.get<Problem>(`/problems/${id}`),
  create: (title: string, description: string, difficulty: string, language: string) =>
    client.post<Problem>('/problems', { title, description, difficulty, language }),
  delete: (id: string | number) => client.delete(`/problems/${id}`),
}

// Bind private requests to the player who initiated them, before any async work.
client.interceptors.request.use(config => {
  const { user } = useAuthStore.getState()
  const path = config.url ?? ''
  const privateArena = path === '/arena' || (path.startsWith('/arena/') && path !== '/arena/languages')
  if (user && (privateArena || path.startsWith('/admin/') ||
      (config.method !== 'get' && !['/auth/login', '/auth/register'].includes(path)))) {
    config.headers.set('X-CodeDuel-Player', String(user.id))
  }
  return config
}, undefined, { synchronous: true })

client.interceptors.response.use(response => response, error => {
  const expected = error.config?.headers?.get('X-CodeDuel-Player')
  if (expected && expected === String(useAuthStore.getState().user?.id) &&
      [401, 412].includes(error.response?.status)) {
    void refreshSession()
  }
  return Promise.reject(error)
})
export default client
