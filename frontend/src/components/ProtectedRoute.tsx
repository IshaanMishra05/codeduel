import { Fragment } from 'react'
import { Navigate } from 'react-router-dom'
import { refreshSession, useAuthStore } from '../store'

export function SessionStatus() {
  const status = useAuthStore(s => s.status)
  if (status === 'checking') return <p className="page" role="status">Checking session…</p>
  return (
    <div className="page">
      <p role="alert">Couldn’t verify your session. Your drafts are hidden.</p>
      <button className="secondary" onClick={() => void refreshSession()}>Retry connection</button>
    </div>
  )
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuthStore()
  if (status !== 'ready') return <SessionStatus />
  if (!user) return <Navigate to="/login" replace />
  return <Fragment key={user.id}>{children}</Fragment>
}
