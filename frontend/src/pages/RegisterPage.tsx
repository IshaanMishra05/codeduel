import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuthStore } from '../store'
import { authAPI } from '../services/api'
import toast from 'react-hot-toast'
import { UserPlus } from 'lucide-react'

export function RegisterPage() {
  const navigate = useNavigate()
  const { setUser, setIsLoading } = useAuthStore()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!username.trim() || !email.trim() || !password.trim()) {
      toast.error('Please fill in all fields')
      return
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match')
      return
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }

    setLoading(true)
    setIsLoading(true)
    try {
      const res = await authAPI.register(username, email, password)
      setUser(res.data.user)
      toast.success(`Welcome to CodeDuel, ${res.data.user.username}!`)
      navigate('/duel')
    } catch (error: any) {
      toast.error(error.response?.status === 429 ? 'Too many sign-up attempts. Try again in a minute.' : error.response?.status === 409 ? 'Username or email already registered' : 'Registration failed. Check the fields and try again.')
    } finally {
      setLoading(false)
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-black flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-slate-800 rounded-lg shadow-2xl p-8">
          <div className="flex items-center justify-center mb-8">
            <UserPlus className="text-blue-400 mr-2" size={28} />
            <h1 className="text-3xl font-bold text-white">CodeDuel</h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="
----------------username
--------------" className="block text-sm font-medium text-gray-300 mb-2">
                Username
              </label>
              <input id="
----------------username
--------------"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                autoComplete="username" maxLength={48} pattern="[A-Za-z0-9_.\-]+" title="Use letters, numbers, underscores, dots or hyphens" placeholder="Choose a username"
              />
            </div>

            <div>
              <label htmlFor="
----------------email
--------------" className="block text-sm font-medium text-gray-300 mb-2">
                Email
              </label>
              <input id="
----------------email
--------------"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                placeholder="Enter your email"
              />
            </div>

            <div>
              <label htmlFor="
----------------password
--------------" className="block text-sm font-medium text-gray-300 mb-2">
                Password
              </label>
              <input id="
----------------password
--------------"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                placeholder="At least 6 characters"
              />
            </div>

            <div>
              <label htmlFor="
----------------confirm-password
--------------" className="block text-sm font-medium text-gray-300 mb-2">
                Confirm Password
              </label>
              <input id="
----------------confirm-password
--------------"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                placeholder="Confirm your password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-2 px-4 rounded-lg transition duration-200"
            >
              {loading ? 'Creating account...' : 'Sign Up'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-gray-400">
              Already have an account?{' '}
              <Link to="/login" className="text-blue-400 hover:text-blue-300">
                Log in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
