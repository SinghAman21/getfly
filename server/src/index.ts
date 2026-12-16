import express from 'express'
import { MongoClient } from 'mongodb'

const app = express()
const port = Number(process.env.API_PORT ?? 3001)
const client = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', {
  serverSelectionTimeoutMS: 2_000,
})
const database = client.db(process.env.MONGODB_DATABASE ?? 'getfly_tasks')

app.get('/api/health', async (_request, response) => {
  try {
    await database.command({ ping: 1 })
    response.json({ status: 'ok', database: 'connected' })
  } catch {
    response.status(503).json({ status: 'unavailable', database: 'disconnected' })
  }
})

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`API listening on http://127.0.0.1:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void client.close())
  })
}
