import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api, ApiError } from './api'

const views = ['All tasks', 'Pending', 'Upcoming', 'Overdue', 'Completed'] as const
const priorities = ['High', 'Medium', 'Low'] as const
type View = typeof views[number]
type Priority = typeof priorities[number]
type User = { name: string; email: string }
type Task = { id: string; title: string; description: string; priority: Priority; due: string; done: boolean }
type Draft = Omit<Task, 'id' | 'done'>
const input = 'w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-pine focus:ring-2 focus:ring-mint'
const primary = 'rounded-lg bg-pine px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#21483b] disabled:opacity-55'
const secondary = 'rounded-lg border border-line bg-white px-3 py-2.5 text-sm font-semibold hover:bg-paper disabled:opacity-55'
const panel = 'rounded-2xl border border-line bg-white'
const label = 'grid min-w-0 gap-1.5 text-sm font-semibold'
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const priorityStyle: Record<Priority, string> = {
  High: 'bg-rose-50 text-rose-800',
  Medium: 'bg-amber-50 text-amber-900',
  Low: 'bg-stone-100 text-stone-700',
}

function matches(task: Task, view: View, now: number) {
  switch (view) {
    case 'Pending': return !task.done
    case 'Upcoming': return !task.done && +new Date(task.due) >= now
    case 'Overdue': return !task.done && +new Date(task.due) < now
    case 'Completed': return task.done
    default: return true
  }
}

function localDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}

function Notice({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{children}</p>
}

function Brand() {
  return <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
    <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-pine text-white">✓</span> Daylist
  </div>
}

function Auth({ onSignIn }: { onSignIn: (user: User) => void }) {
  const [register, setRegister] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSignIn(await api<User>(register ? '/register' : '/login', 'POST', Object.fromEntries(new FormData(event.currentTarget))))
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }

  return <main className="mx-auto grid min-h-screen max-w-5xl content-center gap-8 px-5 py-10 md:grid-cols-2 md:items-center md:gap-16">
    <section className="rounded-3xl bg-[#deebe0] p-7 sm:p-10 md:py-20">
      <Brand />
      <p className="mt-8 max-w-md font-display text-4xl leading-[1.08] tracking-tight text-pine sm:text-6xl">Make room for what matters.</p>
      <p className="mt-4 max-w-xs text-sm leading-6 text-muted">Plan your work, keep track of deadlines, and check off each task as you go.</p>
    </section>
    <section>
      <h1 className="font-display text-4xl tracking-tight">{register ? 'Create your account' : 'Welcome back'}</h1>
      <form key={String(register)} onSubmit={submit} className="mt-6 grid gap-4">
        {error && <Notice>{error}</Notice>}
        {register && <label className={label}>Name<input className={input} name="name" autoComplete="name" required maxLength={80} /></label>}
        <label className={label}>Email<input className={input} type="email" name="email" autoComplete="email" required maxLength={254} /></label>
        <label className={label}>Password<input className={input} type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={8} maxLength={128} />{register && <span className="font-normal text-muted">Use at least 8 characters.</span>}</label>
        <button className={primary} disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
      </form>
      <p className="mt-5 text-sm text-muted">{register ? 'Already have an account?' : 'New to Daylist?'} <button disabled={busy} className="font-semibold text-pine underline underline-offset-4" onClick={() => { setError(''); setRegister(!register) }}>{register ? 'Sign in' : 'Create an account'}</button></p>
    </section>
  </main>
}

function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); onClose() }} className={`${panel} fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,34rem)] overflow-auto p-5 shadow-xl backdrop:bg-ink/45 sm:p-7`}>
    <h2 id="dialog-title" className="mb-5 font-display text-3xl">{title}</h2>
    {children}
  </dialog>
}

function TaskForm({ task, busy, error, onSave, onClose }: { task: Task | null; busy: boolean; error: string; onSave: (draft: Draft) => void; onClose: () => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    onSave({ title: String(fields.get('title')), description: String(fields.get('description')), priority: fields.get('priority') as Priority, due: new Date(String(fields.get('due'))).toISOString() })
  }
  return <Dialog title={task ? 'Edit task' : 'New task'} onClose={onClose}>
    <form onSubmit={submit} className="grid gap-4">
      {error && <Notice>{error}</Notice>}
      <label className={label}>Title<input autoFocus className={input} name="title" required maxLength={120} defaultValue={task?.title} /></label>
      <label className={label}>Description <span className="text-xs font-normal text-muted">Optional</span><textarea className={input} name="description" rows={3} maxLength={1000} defaultValue={task?.description} /></label>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.5fr]">
        <label className={label}>Priority<select className={input} name="priority" defaultValue={task?.priority ?? 'Medium'}>{priorities.map(priority => <option key={priority}>{priority}</option>)}</select></label>
        <label className={label}>Due date and time<input className={input} name="due" type="datetime-local" required defaultValue={task ? localDateTime(new Date(task.due)) : ''} /></label>
      </div>
      <div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose} disabled={busy}>Cancel</button><button className={primary} disabled={busy}>{busy ? 'Saving…' : 'Save task'}</button></div>
    </form>
  </Dialog>
}

function ProfileForm({ title, action, children, save, onExpired, resetOnSave = false }: { title: string; action: string; children: ReactNode; save: (data: Record<string, FormDataEntryValue>) => Promise<string>; onExpired: () => void; resetOnSave?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setError('')
    setNotice('')
    try {
      setNotice(await save(Object.fromEntries(new FormData(form))))
      if (resetOnSave) form.reset()
    }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      else setError(message(error))
    } finally { setBusy(false) }
  }
  return <form className={`${panel} grid gap-4 p-5 sm:p-6`} onSubmit={submit}>
    <h2 className="text-lg font-bold">{title}</h2>
    {error && <Notice>{error}</Notice>}
    {notice && <p role="status" className="rounded-lg bg-mint p-3 text-sm text-pine">{notice}</p>}
    {children}
    <button className={`${primary} justify-self-start`} disabled={busy}>{busy ? 'Saving…' : action}</button>
  </form>
}

function Workspace({ user, setUser, onExpired }: { user: User; setUser: (user: User) => void; onExpired: () => void }) {
  const [profile, setProfile] = useState(false)
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [view, setView] = useState<View>('All tasks')
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState('')
  const [editor, setEditor] = useState<Task | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now)
  const search = query.trim().toLowerCase()
  const all = tasks ?? []
  const visible = all.filter(task => matches(task, view, now) &&
    (!priority || task.priority === priority) && `${task.title} ${task.description}`.toLowerCase().includes(search))
  const complete = all.filter(task => task.done).length

  async function load() {
    setLoadError('')
    try { setTasks(await api<Task[]>('/tasks')) }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      else setLoadError(message(error))
    }
  }

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  function clearFilters() { setView('All tasks'); setQuery(''); setPriority('') }

  async function perform(action: () => Promise<void>, success: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try { await action(); setNotice(success) }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      else setError(message(error))
    } finally { setBusy(false) }
  }

  function update(task: Task) {
    setTasks(previous => [...(previous ?? []).filter(item => item.id !== task.id), task].sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)))
  }

  function openEditor(task: Task | null) { setError(''); setEditor(task) }
  function closeDialog() { if (!busy) { setEditor(undefined); setDeleting(null); setError('') } }

  return <>
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <button onClick={() => setProfile(false)}><Brand /></button>
        <nav aria-label="Main navigation" className="flex items-center gap-1 text-sm">
          <button aria-current={!profile ? 'page' : undefined} className={`rounded-lg px-3 py-2 ${!profile ? 'bg-mint font-semibold text-pine' : 'hover:bg-paper'}`} onClick={() => setProfile(false)}>Tasks</button>
          <button aria-current={profile ? 'page' : undefined} className={`rounded-lg px-3 py-2 ${profile ? 'bg-mint font-semibold text-pine' : 'hover:bg-paper'}`} onClick={() => setProfile(true)}>Profile</button>
          <button className="px-3 py-2 text-muted hover:underline disabled:opacity-55" disabled={busy} onClick={() => void perform(async () => { await api('/logout', 'POST'); onExpired() }, '')}>Sign out</button>
        </nav>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {error && editor === undefined && !deleting && <div className="mb-4"><Notice>{error}</Notice></div>}
      {profile ? <section className="mx-auto grid max-w-xl gap-4">
        <h1 className="mb-3 font-display text-5xl tracking-tight">Profile</h1>
        <ProfileForm title="Personal details" action="Save profile" onExpired={onExpired} save={async data => { setUser(await api<User>('/me', 'PATCH', data)); return 'Profile saved.' }}>
          <label className={label}>Name<input className={input} name="name" required maxLength={80} defaultValue={user.name} autoComplete="name" /></label>
          <label className={label}>Email<input className={input} type="email" name="email" required maxLength={254} defaultValue={user.email} autoComplete="email" /></label>
        </ProfileForm>
        <ProfileForm title="Change password" action="Update password" resetOnSave onExpired={onExpired} save={async data => {
          await api('/me/password', 'PATCH', data)
          return 'Password updated. Other sessions have been signed out.'
        }}>
          <label className={label}>Current password<input className={input} name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} /></label>
          <label className={label}>New password<input className={input} name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /><span className="font-normal text-muted">Use at least 8 characters.</span></label>
        </ProfileForm>
      </section> : <>
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4 rounded-3xl bg-[#deebe0] p-6 sm:px-9 sm:py-8">
          <div>
            <p className="text-sm font-medium text-pine">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)}</p>
            <h1 className="mt-2 font-display text-5xl tracking-tight text-pine sm:text-6xl">My tasks</h1>
          </div>
          <button className={primary} disabled={tasks === null || busy} onClick={() => openEditor(null)}>+ New task</button>
        </div>
        {notice && <p role="status" className="mb-4 rounded-lg bg-mint p-3 text-sm text-pine">{notice}</p>}
        {loadError && <div className="mb-4 flex flex-wrap items-center gap-3"><Notice>{loadError}</Notice><button className={secondary} onClick={() => void load()}>Retry</button></div>}
        <div className="grid items-start gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
          <aside className={`${panel} p-4`}>
            <h2 className="mb-3 px-2 text-sm font-bold">Overview</h2>
            <nav aria-label="Task views" className="flex flex-wrap gap-1 md:grid">
              {views.map(item => <button key={item} aria-pressed={view === item} onClick={() => setView(item)} className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${view === item ? 'bg-mint font-semibold text-pine' : 'text-muted hover:bg-paper'}`}>
                <span>{item}</span>{tasks && <span className="tabular-nums">{all.filter(task => matches(task, item, now)).length}</span>}
              </button>)}
            </nav>
            {tasks && <div className="mt-4 border-t border-line px-2 pt-4">
              <label htmlFor="completion" className="text-sm text-muted">{complete} of {all.length} completed</label>
              <progress id="completion" className="task-progress mt-2 block h-2 w-full overflow-hidden rounded-full" value={complete} max={all.length || 1} />
            </div>}
          </aside>
          <section aria-labelledby="task-list-title" className={`${panel} min-w-0 p-5 sm:p-6`}>
            <h2 id="task-list-title" className="mb-4 text-xl font-bold">{view}</h2>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
              <input aria-label="Search tasks" className={input} type="search" placeholder="Search tasks…" value={query} onChange={event => setQuery(event.target.value)} />
              <select aria-label="Filter by priority" className={input} value={priority} onChange={event => setPriority(event.target.value)}>
                <option value="">Any priority</option>{priorities.map(item => <option key={item}>{item}</option>)}
              </select>
            </div>
            {tasks === null && !loadError && <p role="status" className="py-10 text-center text-sm text-muted">Loading your tasks…</p>}
            {tasks && visible.length === 0 && <div className="grid justify-items-center gap-3 py-12 text-center">
              <p className="font-semibold">{all.length ? 'No tasks match this view.' : 'Your task list is empty.'}</p>
              <button className={secondary} onClick={() => all.length ? clearFilters() : openEditor(null)}>{all.length ? 'Clear filters' : 'Add your first task'}</button>
            </div>}
            <ul className="mt-4 divide-y divide-line">
              {visible.map(task => <li key={task.id} className="flex items-start gap-3 py-4">
                <input type="checkbox" aria-label={`${task.done ? 'Reopen' : 'Complete'} ${task.title}`} checked={task.done} disabled={busy} className="mt-1 size-5 shrink-0 accent-pine" onChange={() => void perform(async () => update(await api<Task>(`/tasks/${task.id}/status`, 'PATCH', { done: !task.done })), task.done ? 'Task reopened.' : 'Task completed.')} />
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                  <div className="min-w-0">
                    <h3 className={`wrap-break-word font-semibold ${task.done ? 'text-muted line-through' : ''}`}>{task.title}</h3>
                    {task.description && <p className="mt-1 wrap-break-word text-sm text-muted">{task.description}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full px-2 py-1 font-semibold ${priorityStyle[task.priority]}`}>{task.priority}</span>
                      <time dateTime={task.due} className={matches(task, 'Overdue', now) ? 'font-semibold text-rose-800' : 'text-muted'}>{matches(task, 'Overdue', now) ? 'Overdue · ' : ''}{date.format(new Date(task.due))}</time>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-4 text-sm sm:mt-0">
                    <button className="py-1 font-semibold text-pine hover:underline" aria-label={`Edit ${task.title}`} disabled={busy} onClick={() => openEditor(task)}>Edit</button>
                    <button className="py-1 text-muted hover:text-rose-800 hover:underline" aria-label={`Delete ${task.title}`} disabled={busy} onClick={() => { setError(''); setDeleting(task) }}>Delete</button>
                  </div>
                </div>
              </li>)}
            </ul>
          </section>
        </div>
      </>}
    </main>
    {editor !== undefined && <TaskForm key={editor?.id ?? 'new'} task={editor} busy={busy} error={error} onClose={closeDialog} onSave={draft => void perform(async () => {
      update(await api<Task>(editor ? `/tasks/${editor.id}` : '/tasks', editor ? 'PUT' : 'POST', draft))
      if (!editor) clearFilters()
      setEditor(undefined)
    }, editor ? 'Task updated.' : 'Task created.')} />}
    {deleting && <Dialog title="Delete task?" onClose={closeDialog}>
      {error && <Notice>{error}</Notice>}
      <p className="wrap-break-word text-sm text-muted">“{deleting.title}” will be permanently deleted.</p>
      <div className="mt-5 flex justify-end gap-2">
        <button autoFocus disabled={busy} className={secondary} onClick={closeDialog}>Cancel</button>
        <button disabled={busy} className="rounded-lg bg-rose-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-900 disabled:opacity-55" onClick={() => void perform(async () => {
          await api(`/tasks/${deleting.id}`, 'DELETE')
          setTasks(previous => previous?.filter(task => task.id !== deleting.id) ?? [])
          setDeleting(null)
        }, 'Task deleted.')}>{busy ? 'Deleting…' : 'Delete task'}</button>
      </div>
    </Dialog>}
  </>
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [error, setError] = useState('')
  async function loadSession() {
    setError('')
    try { setUser(await api<User>('/me')) }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) setUser(null)
      else setError(message(error))
    }
  }
  useEffect(() => { void loadSession() }, [])
  if (user === undefined) return <main className="mx-auto grid max-w-md justify-items-start gap-4 px-5 py-16"><Brand />{error ? <><Notice>{error}</Notice><button className={secondary} onClick={() => void loadSession()}>Retry</button></> : <p role="status" className="text-muted">Opening Daylist…</p>}</main>
  return user ? <Workspace user={user} setUser={setUser} onExpired={() => setUser(null)} /> : <Auth onSignIn={setUser} />
}
