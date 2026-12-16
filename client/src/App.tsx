import { useState, type FormEvent } from 'react'

const views = ['All tasks', 'Pending', 'Upcoming', 'Overdue', 'Completed'] as const
const priorities = ['High', 'Medium', 'Low'] as const
type View = typeof views[number]
type Priority = typeof priorities[number]
type Task = { id: string; title: string; description: string; priority: Priority; due: string; done: boolean }

const input = 'w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100'
const primary = 'rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900'
const secondary = 'rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100'
const panel = 'rounded-2xl border border-stone-200 bg-white p-5 sm:p-6'
const priorityStyle: Record<Priority, string> = {
  High: 'bg-rose-50 text-rose-800',
  Medium: 'bg-amber-50 text-amber-900',
  Low: 'bg-stone-100 text-stone-700',
}

function localDateTime(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function exampleTasks(): Task[] {
  const later = (hours: number) => localDateTime(new Date(Date.now() + hours * 3_600_000))
  return [
    { id: 'review', title: 'Review project brief', description: 'Pull out the requirements and open questions.', priority: 'High', due: later(-24), done: false },
    { id: 'sketch', title: 'Sketch the task dashboard', description: 'Map the task list, filters, and empty states.', priority: 'Medium', due: later(24), done: false },
    { id: 'setup', title: 'Set up the workspace', description: 'Create the client and server folders.', priority: 'Low', due: later(-48), done: true },
  ]
}

function matchesView(task: Task, view: View, now: number) {
  switch (view) {
    case 'Pending': return !task.done
    case 'Upcoming': return !task.done && +new Date(task.due) >= now
    case 'Overdue': return !task.done && +new Date(task.due) < now
    case 'Completed': return task.done
    default: return true
  }
}

function TaskForm({ task, onSave, onClose }: { task: Task | null; onSave: (task: Task) => void; onClose: () => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title')).trim()
    if (!title) return
    onSave({
      id: task?.id ?? crypto.randomUUID(),
      done: task?.done ?? false,
      title,
      description: String(fields.get('description')).trim(),
      priority: fields.get('priority') as Priority,
      due: String(fields.get('due')),
    })
  }

  return <form onSubmit={submit} className={`${panel} grid gap-4`}>
    <h2 className="text-xl font-semibold">{task ? 'Edit task' : 'New task'}</h2>
    <label className="grid gap-1 text-sm font-medium">Title<input className={input} name="title" required maxLength={120} defaultValue={task?.title} /></label>
    <label className="grid gap-1 text-sm font-medium">Description<textarea className={input} name="description" rows={3} defaultValue={task?.description} /></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-medium">Priority<select className={input} name="priority" defaultValue={task?.priority ?? 'Medium'}>{priorities.map(priority => <option key={priority}>{priority}</option>)}</select></label>
      <label className="grid min-w-0 gap-1 text-sm font-medium">Due date and time<input className={input} name="due" type="datetime-local" required defaultValue={task?.due} /></label>
    </div>
    <div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose}>Cancel</button><button className={primary}>Save task</button></div>
  </form>
}

function AccountScreen({ screen, onChange }: { screen: 'sign-in' | 'register' | 'profile'; onChange: (screen: 'tasks' | 'sign-in' | 'register') => void }) {
  const profile = screen === 'profile'
  const register = screen === 'register'
  const title = profile ? 'Profile' : register ? 'Create account' : 'Sign in'
  return <section className="mx-auto grid max-w-xl gap-4">
    <div><h1 className="text-4xl font-semibold tracking-tight">{title}</h1><p className="mt-2 text-sm text-stone-600">Account preview. Authentication is coming in the next implementation step.</p></div>
    <div className={`${panel} grid gap-4`}>
      <fieldset disabled className="grid gap-4 opacity-75">
        {(profile || register) && <label className="grid gap-1 text-sm font-medium">Name<input className={input} type="text" /></label>}
        <label className="grid gap-1 text-sm font-medium">Email<input className={input} type="email" /></label>
        {!profile && <label className="grid gap-1 text-sm font-medium">Password<input className={input} type="password" /></label>}
        <button type="button" className={primary}>{profile ? 'Save profile' : title}</button>
      </fieldset>
      {!profile && <button className={secondary} onClick={() => onChange(register ? 'sign-in' : 'register')}>{register ? 'Back to sign in' : 'Create an account'}</button>}
    </div>
    {profile && <div className={`${panel} grid gap-4`}>
      <h2 className="text-lg font-semibold">Change password</h2>
      <fieldset disabled className="grid gap-4 opacity-75">
        <label className="grid gap-1 text-sm font-medium">Current password<input className={input} type="password" /></label>
        <label className="grid gap-1 text-sm font-medium">New password<input className={input} type="password" /></label>
        <button type="button" className={primary}>Update password</button>
      </fieldset>
      <button className={secondary} onClick={() => onChange('sign-in')}>Preview sign-in screen</button>
    </div>}
  </section>
}

export default function App() {
  const [screen, setScreen] = useState<'tasks' | 'profile' | 'sign-in' | 'register'>('tasks')
  const [tasks, setTasks] = useState(exampleTasks)
  const [view, setView] = useState<View>('All tasks')
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState('')
  const [editor, setEditor] = useState<Task | null | undefined>(undefined)
  const now = Date.now()
  const search = query.trim().toLowerCase()
  const visible = tasks.filter(task => matchesView(task, view, now) &&
    (!priority || task.priority === priority) &&
    `${task.title} ${task.description}`.toLowerCase().includes(search))
  const complete = tasks.filter(task => task.done).length

  function saveTask(task: Task) {
    setTasks(previous => editor
      ? previous.map(item => item.id === task.id ? task : item)
      : [task, ...previous])
    if (editor === null) {
      setView('All tasks')
      setQuery('')
      setPriority('')
    }
    setEditor(undefined)
  }

  return <div className="min-h-screen bg-[#f7f7f2] text-stone-900">
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <button onClick={() => setScreen('tasks')} className="flex items-center gap-2 text-xl font-bold tracking-tight"><span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-teal-800 text-white">✓</span>Daylist</button>
        <nav aria-label="Main navigation" className="flex items-center gap-1 text-sm">
          <button className={screen === 'tasks' ? secondary : 'px-3 py-2 hover:underline'} onClick={() => setScreen('tasks')}>Tasks</button>
          <button className={screen === 'profile' ? secondary : 'px-3 py-2 hover:underline'} onClick={() => setScreen('profile')}>Profile</button>
          <button className={screen === 'sign-in' || screen === 'register' ? secondary : 'px-3 py-2 hover:underline'} onClick={() => setScreen('sign-in')}>Sign in</button>
        </nav>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {screen !== 'tasks' ? <AccountScreen key={screen} screen={screen} onChange={setScreen} /> : <>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">My tasks</h1><p className="mt-2 text-sm text-stone-600">Sample tasks · Changes reset on refresh</p></div>
          <button className={primary} onClick={() => setEditor(null)}>+ New task</button>
        </div>
        <div className="grid items-start gap-5 md:grid-cols-[14rem_minmax(0,1fr)]">
          <aside className={panel}>
            <h2 className="mb-3 text-sm font-semibold">Overview</h2>
            <nav aria-label="Task views" className="grid gap-1">
              {views.map(item => <button key={item} aria-pressed={view === item} onClick={() => setView(item)} className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${view === item ? 'bg-teal-50 font-semibold text-teal-900' : 'text-stone-600 hover:bg-stone-100'}`}>
                <span>{item}</span><span>{tasks.filter(task => matchesView(task, item, now)).length}</span>
              </button>)}
            </nav>
            <div className="mt-5 border-t border-stone-100 pt-4">
              <label htmlFor="completion" className="text-sm text-stone-600">{complete} of {tasks.length} completed</label>
              <progress id="completion" className="mt-2 block h-2 w-full accent-teal-800" value={complete} max={tasks.length || 1} />
            </div>
          </aside>
          <div className="grid min-w-0 gap-4">
            {editor !== undefined && <TaskForm key={editor?.id ?? 'new'} task={editor} onSave={saveTask} onClose={() => setEditor(undefined)} />}
            <section aria-labelledby="task-list-title" className={panel}>
              <h2 id="task-list-title" className="mb-4 text-xl font-semibold">{view}</h2>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <input aria-label="Search tasks" className={input} type="search" placeholder="Search tasks…" value={query} onChange={event => setQuery(event.target.value)} />
                <select aria-label="Filter by priority" className={input} value={priority} onChange={event => setPriority(event.target.value)}>
                  <option value="">Any priority</option>{priorities.map(item => <option key={item}>{item}</option>)}
                </select>
              </div>
              {visible.length === 0 && <p className="py-12 text-center text-sm text-stone-600">No tasks match this view.</p>}
              <ul className="mt-4 divide-y divide-stone-100">
                {visible.map(task => <li key={task.id} className="flex items-start gap-3 py-4">
                  <input type="checkbox" aria-label={`${task.done ? 'Reopen' : 'Complete'} ${task.title}`} checked={task.done} className="mt-1 size-4 shrink-0 accent-teal-800" onChange={() => setTasks(previous => previous.map(item => item.id === task.id ? { ...item, done: !item.done } : item))} />
                  <div className="min-w-0 flex-1">
                    <h3 className={`break-words font-semibold ${task.done ? 'text-stone-500 line-through' : ''}`}>{task.title}</h3>
                    {task.description && <p className="mt-1 break-words text-sm text-stone-600">{task.description}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full px-2 py-1 font-medium ${priorityStyle[task.priority]}`}>{task.priority}</span>
                      <time dateTime={task.due} className="text-stone-600">{new Date(task.due).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
                    </div>
                    <div className="mt-2 flex gap-3 text-sm">
                      <button className="font-medium text-teal-800 hover:underline" onClick={() => setEditor(task)}>Edit</button>
                      <button className="text-stone-600 hover:text-rose-800 hover:underline" onClick={() => {
                        if (editor?.id === task.id) setEditor(undefined)
                        setTasks(previous => previous.filter(item => item.id !== task.id))
                      }}>Delete</button>
                    </div>
                  </div>
                </li>)}
              </ul>
            </section>
          </div>
        </div>
      </>}
    </main>
  </div>
}
