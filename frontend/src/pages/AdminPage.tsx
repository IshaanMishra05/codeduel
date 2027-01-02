import { isAxiosError } from 'axios'
import { JudgeCases } from '../components/JudgeCases'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, LogOut, PlusCircle, ShieldCheck, Trash2 } from 'lucide-react'
import { authAPI, problemsAPI } from '../services/api'
import { useAuthStore } from '../store'
import type { Problem } from '../types'

type FormState = {
  title: string
  description: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  language: 'JAVA' | 'PYTHON' | 'CPP' | 'ANY'
}

type FieldErrors = Partial<Record<keyof FormState, string>>

const initialFormState: FormState = {
  title: '',
  description: '',
  difficulty: 'EASY',
  language: 'JAVA',
}

const difficultyOptions: Array<FormState['difficulty']> = ['EASY', 'MEDIUM', 'HARD']
const languageOptions: Array<FormState['language']> = ['JAVA', 'PYTHON', 'CPP', 'ANY']

function DeleteProblem({ problem, onRemove }: { problem: Problem; onRemove: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (busy || !window.confirm(`Delete “${problem.title}” and its hidden tests? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    try {
      const response = await problemsAPI.delete(problem.id)
      if (response.status !== 204) throw new Error()
      onRemove()
      toast.success('Problem deleted')
    } catch (cause) {
      const response = isAxiosError(cause) ? cause.response : undefined
      if (response?.status === 409 && response.data?.code === 'PROBLEM_IN_USE') {
        setError(response.data.message)
      } else if (response?.status === 404 && response.data?.code === 'PROBLEM_NOT_FOUND') {
        onRemove()
        toast(`“${problem.title}” no longer exists. Removed the outdated entry.`)
      } else {
        setError(response?.status === 403 ? 'Administrator access is required.' :
          'Deletion could not be confirmed. Refresh the catalogue before trying again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="md:max-w-xs">
      <button
        type="button"
        disabled={busy}
        aria-label={`Delete ${problem.title}`}
        aria-describedby={error ? `delete-error-${problem.id}` : undefined}
        onClick={remove}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[var(--coral)] text-[var(--coral)] font-medium"
      >
        <Trash2 size={16} aria-hidden="true" />
        {busy ? 'Deleting…' : 'Delete'}
      </button>
      {error && <p role="alert" id={`delete-error-${problem.id}`} className="mt-2 text-sm">{error}</p>}
    </div>
  )
}

export function AdminPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const [form, setForm] = useState<FormState>(initialFormState)
  const [problems, setProblems] = useState<Problem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  const loadProblems = async () => {
    setLoading(true)
    setLoadFailed(false)
    try {
      const res = await problemsAPI.getAll()
      if (!Array.isArray(res.data)) throw new Error()
      setProblems(res.data)
    } catch {
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user?.role === 'ADMIN') void loadProblems()
  }, [user?.role])
  useEffect(() => {
    if (!submitting) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [submitting])
  if (user?.role !== 'ADMIN') {
    return <Navigate to="/" replace />
  }

  const titleLength = Array.from(form.title.trim()).length
  const fieldProps = (field: keyof FormState) => ({
    id: 'problem-' + field,
    'aria-invalid': !!errors[field],
    'aria-describedby': errors[field] ? 'error-' + field : undefined,
  })
  const feedback = (field: keyof FormState) => errors[field] && (
    <p id={'error-' + field} role="alert" className="mt-2 text-sm">{errors[field]}</p>
  )

  const updateField = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    setErrors((prev) => ({ ...prev, [field]: undefined }))
    setSubmitError('')
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (submitting || loading) return
    setSubmitting(true)
    setErrors({})
    setSubmitError('')
    try {
      const { data } = await problemsAPI.create(form.title.trim(), form.description.trim(), form.difficulty, form.language)
      if (!data?.id) throw new Error()
      toast.success('Problem created successfully')
      setForm(initialFormState)
      if (loadFailed) await loadProblems()
      else setProblems((prev) => [data, ...prev])
    } catch (cause) {
      const response = isAxiosError(cause) ? cause.response : undefined
      if (response?.status === 400) {
        const fields = response.data?.fields
        if (response.data?.code === 'INVALID_PROBLEM' && fields && Object.keys(fields).length)
          setErrors(fields)
        else setSubmitError('Check the problem details and try again.')
      } else {
        setSubmitError(response?.status === 403 ? 'Administrator access is required.' :
          'Creation could not be confirmed. Check the catalogue before submitting again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-black text-white">
      <header className="bg-slate-900 border-b border-slate-700 px-6 py-4 flex flex-col gap-4 md:flex-row md:justify-between md:items-center">
        <div className="flex items-center gap-3">
          <ShieldCheck className="text-indigo-400" size={28} />
          <div>
            <h1 className="text-2xl font-bold">Admin Dashboard</h1>
            <p className="text-sm text-gray-400">{user?.username}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white transition"
          >
            <ArrowLeft size={18} />
            Home
          </button>
          <button
            type="button"
            onClick={async () => {
              try { await authAPI.signOut(); navigate('/login') }
              catch { toast.error('Sign out failed. Please retry.') }
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 md:px-8">
        <section className="bg-slate-800 border border-slate-700 rounded-xl p-6 mb-8 shadow-lg">
          <div className="flex items-center gap-2 mb-6">
            <PlusCircle className="text-blue-400" size={22} />
            <h2 className="text-xl font-bold text-white">Add Problem</h2>
          </div>

          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="problem-title" className="text-sm font-medium text-gray-300">Title</label>
                  <span className="font-mono text-xs" style={{ color: titleLength > 255 ? 'var(--coral)' : 'var(--muted)' }}>
                    {titleLength} / 255
                  </span>
                </div>
                <input
                  {...fieldProps('title')}
                  disabled={submitting}
                  value={form.title}
                  onChange={(event) => updateField('title', event.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
                  placeholder="Problem title"
                  required
                />
                {feedback('title')}
              </div>

              <div>
                <label htmlFor="problem-difficulty" className="block text-sm font-medium text-gray-300 mb-2">Difficulty</label>
                <select
                  {...fieldProps('difficulty')}
                  disabled={submitting}
                  value={form.difficulty}
                  onChange={(event) => updateField('difficulty', event.target.value as FormState['difficulty'])}
                  className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
                  required
                >
                  {difficultyOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                {feedback('difficulty')}
              </div>

              <div>
                <label htmlFor="problem-language" className="block text-sm font-medium text-gray-300 mb-2">Language</label>
                <select
                  {...fieldProps('language')}
                  disabled={submitting}
                  value={form.language}
                  onChange={(event) => updateField('language', event.target.value as FormState['language'])}
                  className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
                  required
                >
                  {languageOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                {feedback('language')}
              </div>

            </div>

            <div>
              <label htmlFor="problem-description" className="block text-sm font-medium text-gray-300 mb-2">Description</label>
              <textarea
                {...fieldProps('description')}
                disabled={submitting}
                value={form.description}
                onChange={(event) => updateField('description', event.target.value)}
                className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500 min-h-[120px]"
                placeholder="Describe the problem and expected behavior"
                required
              />
              {feedback('description')}
            </div>

            {submitError && <p role="alert">{submitError}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || loading}
                className="primary"
              >
                {submitting ? 'Creating...' : 'Create Problem'}
              </button>
            </div>
          </form>
        </section>

        <section className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-lg">
          <h2 className="text-xl font-bold text-white mb-4">Existing Problems</h2>

          {loading ? (
            <p role="status">Loading problems…</p>
          ) : loadFailed ? (
            <p role="alert">
              Couldn’t load the catalogue.
              <button className="judge-refresh" onClick={loadProblems}>Retry catalogue</button>
            </p>
          ) : problems.length === 0 ? (
            <div className="py-8 text-center text-gray-400">No problems found.</div>
          ) : (
            <div className="space-y-4">
              {problems.map((problem) => (
                <article
                  key={String(problem.id)}
                  aria-labelledby={`problem-name-${problem.id}`}
                  className="bg-slate-700 border border-slate-600 rounded-lg p-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h3 id={`problem-name-${problem.id}`} className="min-w-0 break-words text-lg font-semibold text-white">{problem.title}</h3>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          problem.difficulty === 'EASY'
                            ? 'bg-green-900 text-green-200'
                            : problem.difficulty === 'MEDIUM'
                              ? 'bg-yellow-900 text-yellow-200'
                              : 'bg-red-900 text-red-200'
                        }`}
                      >
                        {problem.difficulty}
                      </span>
                    </div>
                  </div>

                  <JudgeCases id={problem.id} />
                  <DeleteProblem problem={problem} onRemove={() =>
                    setProblems((prev) => prev.filter((p) => p.id !== problem.id))
                  } />
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
