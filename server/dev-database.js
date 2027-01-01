// A Postgres for development, started alongside the server when no
// DATABASE_URL is given. Its data is kept in server/.data/postgres between
// runs. Never used in production, where DATABASE_URL is required.

import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)) })
})

// directory null: a throwaway database, for tests.
export async function startDevDatabase(directory = null) {
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  const databaseDir = directory || fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'showround-pg-'))
  const fresh = !fs.existsSync(path.join(databaseDir, 'PG_VERSION'))
  const port = await freePort()
  const server = new EmbeddedPostgres({ databaseDir, user: 'postgres', password: 'development', port, persistent: Boolean(directory), onLog() {}, onError() {} })
  if (fresh) await server.initialise()
  await server.start()
  return {
    url: `postgres://postgres:development@127.0.0.1:${port}/postgres`,
    async stop() {
      await server.stop()
      if (!directory) fs.rmSync(databaseDir, { recursive: true, force: true })
    },
  }
}
