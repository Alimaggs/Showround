// Starts the publishing server. The work is in app.js; this file reads the
// settings, refuses to start with unsafe ones, and listens.

import http from 'node:http'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { openStorage } from './storage.js'

const { config, problems } = loadConfig()
if (problems.length) {
  console.error('The publishing server cannot start:')
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

const storage = await openStorage(config.storage)
await storage.ready()

const server = http.createServer(createApp({ config, storage }))
// A tour's photos are uploaded one request each, so no single request needs
// long. These stop a stalled or deliberately slow connection being held open.
server.headersTimeout = 20_000
server.requestTimeout = 5 * 60_000
server.listen(config.port, () => {
  console.log(`Showround publishing server on port ${config.port}, storing tours in ${config.storage.kind === 's3' ? `bucket ${config.storage.bucket}` : config.storage.directory}`)
})

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)))
