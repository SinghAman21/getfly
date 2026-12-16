import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import express, { type CookieOptions, type ErrorRequestHandler, type Request, type Response } from 'express'
import { MongoClient, MongoServerError, ObjectId } from 'mongodb'

const app = express()
const port = Number(process.env.API_PORT ?? 3001)
const client = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 3_000 })
const database = client.db(process.env.MONGODB_DATABASE ?? 'getfly_tasks')
type User = { name: string; email: string; passwordHash: string }
type Task = { ownerId: ObjectId; title: string; description: string; priority: string; due: Date; done: boolean }
type Session = { tokenHash: string; userId: ObjectId; expiresAt: Date }
const users = database.collection<User>('users')
const tasks = database.collection<Task>('tasks')
const sessions = database.collection<Session>('sessions')

const cookieName = 'daylist_session'
const cookie: CookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true', path: '/' }
const sessionAge = 7 * 24 * 60 * 60 * 1000
const scrypt = promisify(scryptCallback)

class RequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function passwordHash(password: string, salt = randomBytes(16).toString('hex')) {
  const key = await scrypt(password, salt, 64) as Buffer
  return `${salt}:${key.toString('hex')}`
}

async function verifies(password: string, stored: string) {
  return timingSafeEqual(Buffer.from(stored), Buffer.from(await passwordHash(password, stored.split(':')[0])))
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
const publicUser = ({ name, email }: User) => ({ name, email })
const publicTask = ({ _id, ownerId: _ownerId, ...task }: Task & { _id: ObjectId }) => ({ id: _id.toHexString(), ...task })
const tokenFrom = (request: Request) => request.headers.cookie?.match(/(?:^|;\s*)daylist_session=([a-f0-9]{64})(?=;|$)/)?.[1]

async function setSession(request: Request, response: Response, userId: ObjectId) {
  const previous = tokenFrom(request)
  if (previous) await sessions.deleteOne({ tokenHash: tokenHash(previous) })
  const token = randomBytes(32).toString('hex')
  await sessions.insertOne({ tokenHash: tokenHash(token), userId, expiresAt: new Date(Date.now() + sessionAge) })
  response.cookie(cookieName, token, { ...cookie, maxAge: sessionAge })
}

async function signInRequired(request: Request) {
  const token = tokenFrom(request)
  const session = token && await sessions.findOne({ tokenHash: tokenHash(token), expiresAt: { $gt: new Date() } })
  if (!session) throw new RequestError(401, 'Sign in to access your workspace.')
  return session.userId
}

function field(body: unknown, key: string) {
  if (body && typeof body === 'object' && key in body) return (body as Record<string, unknown>)[key]
}

function profileFields(body: unknown) {
  const name = String(field(body, 'name') ?? '').trim()
  const email = emailField(body)
  if (!name || name.length > 80 || typeof field(body, 'name') !== 'string') throw new RequestError(400, 'Enter a name of 1–80 characters.')
  return { name, email }
}

function emailField(body: unknown) {
  const value = field(body, 'email')
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError(400, 'Enter a valid email address.')
  return email
}

function passwordField(body: unknown, key: string) {
  const value = field(body, key)
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) throw new RequestError(400, 'Use a password of 8–128 characters.')
  return value
}

function taskFields(body: unknown) {
  const title = field(body, 'title')
  const description = field(body, 'description')
  const priority = field(body, 'priority')
  const dueValue = field(body, 'due')
  const due = new Date(typeof dueValue === 'string' ? dueValue : '')
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) throw new RequestError(400, 'Enter a task title of 1–120 characters.')
  if (typeof description !== 'string' || description.length > 1000) throw new RequestError(400, 'Use 1,000 characters or fewer for the description.')
  if (priority !== 'High' && priority !== 'Medium' && priority !== 'Low') throw new RequestError(400, 'Choose a priority.')
  if (Number.isNaN(due.getTime())) throw new RequestError(400, 'Choose a due date and time.')
  return { title: title.trim(), description: description.trim(), priority, due }
}

function taskFilter(id: string, ownerId: ObjectId) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new RequestError(404, 'That task could not be found.')
  return { _id: new ObjectId(id), ownerId }
}

app.disable('x-powered-by')
app.use('/api', (request, response, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) && request.get('X-Daylist-Request') !== '1') {
    next(new RequestError(403, 'Open Daylist and retry this action.'))
    return
  }
  response.set('Cache-Control', 'no-store')
  next()
})
app.use('/api', express.json({ limit: '16kb' }))

app.get('/api/health', async (_request, response) => {
  await database.command({ ping: 1 })
  response.json({ status: 'ok' })
})

app.post('/api/register', async (request, response) => {
  const profile = profileFields(request.body)
  const password = passwordField(request.body, 'password')
  const result = await users.insertOne({ ...profile, passwordHash: await passwordHash(password) })
  await setSession(request, response, result.insertedId)
  response.status(201).json(profile)
})

app.post('/api/login', async (request, response) => {
  const email = emailField(request.body)
  const password = passwordField(request.body, 'password')
  const user = await users.findOne({ email })
  const valid = await verifies(password, user?.passwordHash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`)
  if (!user || !valid) throw new RequestError(401, 'Email or password is incorrect. Check your details and try again.')
  await setSession(request, response, user._id)
  response.json(publicUser(user))
})

app.post('/api/logout', async (request, response) => {
  const token = tokenFrom(request)
  if (token) await sessions.deleteOne({ tokenHash: tokenHash(token) })
  response.clearCookie(cookieName, cookie).sendStatus(204)
})

app.get('/api/me', async (request, response) => {
  const user = await users.findOne({ _id: await signInRequired(request) })
  if (!user) throw new RequestError(401, 'Sign in to access your workspace.')
  response.json(publicUser(user))
})

app.patch('/api/me', async (request, response) => {
  const userId = await signInRequired(request)
  const profile = profileFields(request.body)
  await users.updateOne({ _id: userId }, { $set: profile })
  response.json(profile)
})

app.patch('/api/me/password', async (request, response) => {
  const userId = await signInRequired(request)
  const current = passwordField(request.body, 'currentPassword')
  const next = passwordField(request.body, 'newPassword')
  const user = await users.findOne({ _id: userId })
  if (!user || !await verifies(current, user.passwordHash)) throw new RequestError(400, 'Current password is incorrect. Check it and try again.')
  const result = await users.updateOne({ _id: userId, passwordHash: user.passwordHash }, { $set: { passwordHash: await passwordHash(next) } })
  if (!result.matchedCount) throw new RequestError(409, 'Your password changed. Sign in again and retry.')
  await sessions.deleteMany({ userId })
  await setSession(request, response, userId)
  response.sendStatus(204)
})

app.get('/api/tasks', async (request, response) => {
  const ownerId = await signInRequired(request)
  const owned = await tasks.find({ ownerId }).sort({ due: 1, _id: 1 }).toArray()
  response.json(owned.map(publicTask))
})

app.get('/api/tasks/:id', async (request, response) => {
  const task = await tasks.findOne(taskFilter(request.params.id, await signInRequired(request)))
  if (!task) throw new RequestError(404, 'That task could not be found.')
  response.json(publicTask(task))
})

app.post('/api/tasks', async (request, response) => {
  const ownerId = await signInRequired(request)
  const task = { ...taskFields(request.body), ownerId, done: false }
  const { insertedId } = await tasks.insertOne(task)
  response.status(201).json(publicTask({ ...task, _id: insertedId }))
})

app.put('/api/tasks/:id', async (request, response) => {
  const filter = taskFilter(request.params.id, await signInRequired(request))
  const task = await tasks.findOneAndUpdate(filter, { $set: taskFields(request.body) }, { returnDocument: 'after' })
  if (!task) throw new RequestError(404, 'That task could not be found.')
  response.json(publicTask(task))
})

app.patch('/api/tasks/:id/status', async (request, response) => {
  const filter = taskFilter(request.params.id, await signInRequired(request))
  const done = field(request.body, 'done')
  if (typeof done !== 'boolean') throw new RequestError(400, 'Choose whether the task is complete.')
  const task = await tasks.findOneAndUpdate(filter, { $set: { done } }, { returnDocument: 'after' })
  if (!task) throw new RequestError(404, 'That task could not be found.')
  response.json(publicTask(task))
})

app.delete('/api/tasks/:id', async (request, response) => {
  const result = await tasks.deleteOne(taskFilter(request.params.id, await signInRequired(request)))
  if (!result.deletedCount) throw new RequestError(404, 'That task could not be found.')
  response.sendStatus(204)
})

app.use('/api', (_request, response) => { response.status(404).json({ message: 'That endpoint could not be found.' }) })
app.use(express.static(fileURLToPath(new URL('../../client/dist/', import.meta.url))))

const errors: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof RequestError) { response.status(error.status).json({ message: error.message }); return }
  if (error instanceof MongoServerError && error.code === 11000) { response.status(409).json({ message: 'That email is already registered. Try signing in or use a different email.' }); return }
  if (error.status === 400 || error.status === 413) { response.status(error.status).json({ message: 'Check the request data and try again.' }); return }
  console.error(error)
  response.status(503).json({ message: 'The service is temporarily unavailable. Try again shortly.' })
}
app.use(errors)

try {
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    sessions.createIndex({ tokenHash: 1 }, { unique: true }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    sessions.createIndex({ userId: 1 }),
    tasks.createIndex({ ownerId: 1, due: 1, _id: 1 }),
  ])
} catch (error) {
  console.error('Could not initialize MongoDB. Check MONGODB_URI and start MongoDB.', error)
  await client.close()
  process.exit(1)
}

const server = app.listen(port, '127.0.0.1', () => console.log(`Daylist API listening on http://127.0.0.1:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => void client.close()))
}
