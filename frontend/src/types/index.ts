export interface User {
  id: number
  username: string
  eloRating: number
  matchesPlayed: number
  role: 'PLAYER' | 'ADMIN'
}

export interface AuthResponse {
  token: string | null
  user: User
}

export interface Problem {
  id: string | number
  title: string
  description: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | string
  timeLimit?: number
  language?: string
  createdBy?: string
}
