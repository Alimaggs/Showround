// Starts the publishing server. The work is in app.js; this file reads the
// settings, refuses to start with unsafe ones, and listens.

import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { openDatabase } from './db.js'
import { openMail } from './mail.js'
import { openStorage } from './storage.js'

const { config, problems } = loadConfig()
if (problems.length) {
  console.error('The publishing server cannot start:')
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

const storage = await openStorage(config.storage)
await storage.ready()

let development = null
if (!config.databaseUrl) {
  const here = path.dirname(fileURLToPath(import.meta.url))
  development = await (await import('./dev-database.js')).startDevDatabase(path.join(here, '.data', 'postgres'))
}
const db = await openDatabase(config.databaseUrl || development.url)
await db.ready()
const mail = openMail(config.mail)

const app = createApp({ config, storage, db, mail })
await app.ready()
await app.sweep()
// Every hour, and never holding the process open on its own.
setInterval(() => app.sweep().catch((error) => console.error(error)), 60 * 60 * 1000).unref()
const server = http.createServer(app)
// A tour's photos are uploaded one request each, so no single request needs
// long. These stop a stalled or deliberately slow connection being held open.
server.headersTimeout = 20_000
server.requestTimeout = 5 * 60_000
server.listen(config.port, () => {
  console.log(`Showround publishing server on port ${config.port}, storing tours in ${config.storage.kind === 's3' ? `bucket ${config.storage.bucket}` : config.storage.directory}`)
  console.log(`Accounts in ${development ? 'a development database' : 'the database'}, sign-in links ${mail.kind === 'mailgun' ? 'sent by Mailgun' : 'printed here'}, sign-up ${config.signupOpen ? 'open' : 'by invitation'}, subscriptions ${config.stripe.secretKey ? 'through Stripe' : 'off'}`)
})

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(async () => {
    await db.close().catch(() => {})
    await development?.stop().catch(() => {})
    process.exit(0)
  }))
}
