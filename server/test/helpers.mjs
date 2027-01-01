// A whole publishing server for a test file: a throwaway Postgres, storage in
// a temporary folder (or whatever the settings name), and a mailbox that
// catches sign-in emails in place of sending them.

import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createApp } from '../app.js'
import { loadConfig } from '../config.js'
import { openDatabase } from '../db.js'
import { startDevDatabase } from '../dev-database.js'
import { openStorage } from '../storage.js'

export const OWNER = 'owner@example.com'
export const EDITOR = 'http://localhost:5173'

export async function startServer(env = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'showround-test-'))
  const postgres = await startDevDatabase()
  const { config, problems } = loadConfig({ OWNER_EMAIL: OWNER, ALLOWED_ORIGINS: EDITOR, DATA_DIR: directory, ...env })
  if (problems.length) throw new Error(problems.join('; '))
  // Every test comes from one address, so the hourly limit on asking for
  // links is lifted here. One test puts it back to check it.
  const usualLinkRequests = config.limits.linkRequests
  config.limits.linkRequests = 10000

  const db = await openDatabase(postgres.url)
  await db.ready()
  const storage = await openStorage(config.storage)
  await storage.ready()
  const mailbox = []
  const mail = { kind: 'test', async send(message) { mailbox.push(message) } }

  const listen = async (settings = config) => {
    const app = createApp({ config: settings, storage, db, mail, log: { error() {}, log() {} } })
    await app.ready()
    sweep = app.sweep
    const server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    return server
  }
  let sweep
  const server = await listen()
  const base = `http://127.0.0.1:${server.address().port}`

  const call = (pathname, { method = 'GET', body, session, headers = {} } = {}) => fetch(`${base}/api${pathname}`, {
    method,
    body: body && typeof body === 'object' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body,
    headers: { ...(session ? { Authorization: `Bearer ${session}` } : {}), ...headers },
  })

  // The token out of the newest sign-in email to an address.
  const linkFor = (email) => {
    const message = mailbox.findLast((item) => item.to === email)
    return message ? /#signin=([A-Za-z0-9_-]+)/.exec(message.text)[1] : null
  }

  // Signs in the way a person does: ask for a link, open it.
  async function signIn(email) {
    const asked = await call('/auth/request', { method: 'POST', body: { email } })
    if (asked.status !== 200) throw new Error(`asking for a link: ${asked.status}`)
    const token = linkFor(email)
    if (!token) throw new Error(`no sign-in email was sent to ${email}`)
    const answer = await call('/auth/signin', { method: 'POST', body: { token } })
    if (answer.status !== 200) throw new Error(`signing in: ${answer.status}`)
    return (await answer.json()).session
  }

  return {
    base, config, db, storage, mailbox, call, linkFor, signIn, listen, directory, sweep: (now) => sweep(now), usualLinkRequests, databaseUrl: postgres.url,
    async stop() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      await db.close()
      await postgres.stop()
      fs.rmSync(directory, { recursive: true, force: true })
    },
  }
}
