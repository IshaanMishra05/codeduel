import {useAuthStore} from '../store'
import axios from 'axios'
import type { AuthResponse, Problem } from '../types'

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

const client = axios.create({
  timeout: 10000,
  baseURL: API_BASE_URL,
})

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const authAPI = {
  register: (username: string, email: string, password: string) =>
    client.post<AuthResponse>('/auth/register', { username, email, password }),
  login: (username: string, password: string) =>
    client.post<AuthResponse>('/auth/login', { username, password }),
}

export const problemsAPI = {
  getAll: () => client.get<Problem[]>('/problems'),
  getById: (id: string | number) => client.get<Problem>(`/problems/${id}`),
  create: (title: string, description: string, difficulty: string, language: string) =>
    client.post('/problems', { title, description, difficulty, language }),
  delete: (id: string | number) => client.delete(`/problems/${id}`),
}


client.interceptors.response.use(response => response, error => {
  if (error.response?.status === 401 && localStorage.getItem('token') && !error.config?.url?.startsWith('/auth/')) {
    useAuthStore.getState().logout()
  }
  return Promise.reject(error)
})
export default client
