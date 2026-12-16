import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { MongoClient } from 'mongodb'

test('accounts, sessions, task lifecycle, and tenant isolation', { timeout: 20_000 }, async t => {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise(resolve => probe.close(resolve))

  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017'
  const database = `daylist_test_${process.pid}_${Date.now()}`
  const mongo = new MongoClient(uri, { serverSelectionTimeoutMS: 3_000 })
  await mongo.connect()
  const server = spawn(process.execPath, ['server/src/index.ts'], {
    env: { ...process.env, API_PORT: String(port), MONGODB_URI: uri, MONGODB_DATABASE: database, COOKIE_SECURE: 'false' },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  const closed = once(server, 'close')
  t.after(async () => {
    server.kill()
    await closed
    try { await mongo.db(database).dropDatabase() } finally { await mongo.close() }
  })
  async function request(path, { method = 'GET', cookie, body, status = 200 } = {}) {
    const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Daylist-Request': '1', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    assert.equal(response.status, status, path)
    const session = response.headers.get('set-cookie')
    return { session, cookie: session?.split(';')[0], data: status === 204 ? undefined : await response.json() }
  }
  for (let attempt = 0; ; attempt++) {
    try { await request('/health'); break }
    catch (error) {
      if (attempt === 49 || server.exitCode !== null) throw error
      await delay(100)
    }
  }

  const password = 'initial-password'
  const alice = { name: 'Alice', email: 'alice@example.test', password }
  const bob = { name: 'Bob', email: 'bob@example.test', password }
  const a = await request('/register', { method: 'POST', body: alice, status: 201 })
  const b = await request('/register', { method: 'POST', body: bob, status: 201 })
  assert.match(a.session, /HttpOnly/i)
  assert.match(a.session, /SameSite=Strict/i)
  const cookie = a.cookie
  await request('/register', { method: 'POST', body: { ...alice, email: ' ALICE@example.test ' }, status: 409 })
  await request('/tasks', { status: 401 })
  const draft = { title: 'Private task', description: 'Only Alice can see this', priority: 'High', due: '2030-01-01T11:00:00.000Z' }
  const { data: task } = await request('/tasks', { method: 'POST', cookie, body: { ...draft, ownerId: 'spoofed' }, status: 201 })
  assert.equal(task.title, draft.title)
  assert.equal((await request('/tasks', { cookie })).data.length, 1)
  assert.deepEqual((await request('/tasks', { cookie: b.cookie })).data, [])
  const path = `/tasks/${task.id}`
  await request(path, { cookie: b.cookie, status: 404 })
  await request(path, { method: 'PUT', cookie: b.cookie, body: draft, status: 404 })
  await request(`${path}/status`, { method: 'PATCH', cookie: b.cookie, body: { done: true }, status: 404 })
  await request(path, { method: 'DELETE', cookie: b.cookie, status: 404 })
  assert.equal((await request(path, { cookie })).data.done, false)
  const changed = await request(path, { method: 'PUT', cookie, body: { ...draft, priority: 'Low' } })
  assert.equal(changed.data.priority, 'Low')
  for (const done of [true, false]) {
    const response = await request(`${path}/status`, { method: 'PATCH', cookie, body: { done } })
    assert.equal(response.data.done, done)
  }
  await request(path, { method: 'DELETE', cookie, status: 204 })
  await request(path, { cookie, status: 404 })

  const profile = { name: 'Alice Green', email: 'alice.green@example.test' }
  await request('/me', { method: 'PATCH', cookie, body: profile })
  assert.deepEqual((await request('/me', { cookie })).data, profile)
  const otherSession = await request('/login', { method: 'POST', body: { email: profile.email, password } })
  const newPassword = 'updated-password'
  const changedPassword = await request('/me/password', { method: 'PATCH', cookie, body: { currentPassword: password, newPassword }, status: 204 })
  await request('/me', { cookie: otherSession.cookie, status: 401 })
  await request('/me', { cookie, status: 401 })
  await request('/me', { cookie: changedPassword.cookie })
  await request('/login', { method: 'POST', body: { email: profile.email, password }, status: 401 })
  const next = await request('/login', { method: 'POST', body: { email: profile.email, password: newPassword } })
  await request('/logout', { method: 'POST', cookie: next.cookie, status: 204 })
  await request('/me', { cookie: next.cookie, status: 401 })
})
