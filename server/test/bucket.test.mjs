// Publishes a tour with the bucket store, against a stand-in for the bucket
// running on this machine. It speaks just enough of the S3 protocol for the
// operations storage.js uses, so this checks that the store asks for the
// right things. It cannot show that a real Sevalla bucket accepts them.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createApp } from '../app.js'
import { loadConfig } from '../config.js'
import { openStorage } from '../storage.js'

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
const photo = fs.readFileSync(path.join(root, 'demo/media/bedroom.jpg'))
const KEY = 'test-key-that-is-long-enough-to-be-accepted'
const objects = new Map()
const xml = (body) => `<?xml version="1.0" encoding="UTF-8"?>${body}`

const bucket = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://bucket')
  const key = decodeURIComponent(url.pathname.replace(/^\/tours-bucket\/?/, ''))
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  const reply = (status, content = '', headers = {}) => { response.writeHead(status, headers); response.end(request.method === 'HEAD' ? undefined : content) }

  if (!key && request.method === 'HEAD') return reply(200)
  if (!key && request.method === 'GET') {
    const prefix = url.searchParams.get('prefix') || ''
    const delimiter = url.searchParams.get('delimiter')
    const keys = [...objects.keys()].filter((name) => name.startsWith(prefix)).sort()
    const folders = new Set()
    const contents = []
    for (const name of keys) {
      const rest = name.slice(prefix.length)
      if (delimiter && rest.includes(delimiter)) folders.add(prefix + rest.slice(0, rest.indexOf(delimiter) + 1))
      else contents.push(name)
    }
    return reply(200, xml(`<ListBucketResult><IsTruncated>false</IsTruncated>${contents.map((name) => `<Contents><Key>${name}</Key></Contents>`).join('')}${[...folders].map((name) => `<CommonPrefixes><Prefix>${name}</Prefix></CommonPrefixes>`).join('')}</ListBucketResult>`), { 'Content-Type': 'application/xml' })
  }
  if (!key && request.method === 'POST' && url.searchParams.has('delete')) {
    for (const [, name] of body.toString().matchAll(/<Key>([^<]+)<\/Key>/g)) objects.delete(name)
    return reply(200, xml('<DeleteResult></DeleteResult>'), { 'Content-Type': 'application/xml' })
  }
  if (request.method === 'PUT') { objects.set(key, body); return reply(200) }
  const stored = objects.get(key)
  if (!stored) return reply(404, xml('<Error><Code>NoSuchKey</Code></Error>'), { 'Content-Type': 'application/xml' })
  return reply(200, stored, { 'Content-Length': stored.length })
})

let server
let base

before(async () => {
  await new Promise((resolve) => bucket.listen(0, '127.0.0.1', resolve))
  const { config, problems } = loadConfig({
    PUBLISH_KEY: KEY,
    S3_BUCKET: 'tours-bucket',
    S3_ENDPOINT: `http://127.0.0.1:${bucket.address().port}`,
    S3_ACCESS_KEY_ID: 'test',
    S3_SECRET_ACCESS_KEY: 'test',
    S3_FORCE_PATH_STYLE: '1',
  })
  assert.deepEqual(problems, [])
  const storage = await openStorage(config.storage)
  await storage.ready()
  server = http.createServer(createApp({ config, storage, log: { error() {} } }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  server.closeAllConnections()
  bucket.closeAllConnections()
  await Promise.all([new Promise((resolve) => server.close(resolve)), new Promise((resolve) => bucket.close(resolve))])
})

const api = (pathname, options = {}) => fetch(`${base}/api${pathname}`, { ...options, headers: { Authorization: `Bearer ${KEY}` } })

test('a tour is published to, served from and deleted from a bucket', async () => {
  const manifest = { name: 'Bucket tour', scenes: [{ id: 's1', kind: 'photo', name: 'One', hotspots: [] }, { id: 's2', kind: 'photo', name: 'Two', hotspots: [] }] }
  const publish = async (tourId) => {
    const upload = await (await api('/tours', { method: 'POST', body: JSON.stringify({ manifest, tourId }) })).json()
    for (const file of upload.files) assert.equal((await api(`/tours/${upload.tourId}/uploads/${upload.version}/${file.name}`, { method: 'PUT', body: photo })).status, 200)
    const done = await api(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })
    assert.equal(done.status, 200, await done.clone().text())
    return done.json()
  }

  const tour = await publish()
  const published = await (await fetch(`${tour.url}tour.json`)).json()
  assert.equal(published.name, 'Bucket tour')
  const served = await fetch(new URL(published.scenes[1].src, tour.url))
  assert.equal(served.status, 200)
  assert.equal(Buffer.from(await served.arrayBuffer()).length, photo.length)
  assert.equal((await fetch(`${tour.url}media/${tour.version}/009.jpg`)).status, 404)

  const list = await (await api('/tours')).json()
  assert.deepEqual(list.tours.map((item) => item.id), [tour.id])

  // Two more versions: the oldest is cleared out of the bucket.
  await publish(tour.id)
  const third = await publish(tour.id)
  const versions = new Set([...objects.keys()].map((key) => key.split('/')[2]).filter((part) => part.startsWith('v')))
  assert.equal(versions.size, 2)
  assert.ok(versions.has(third.version))

  assert.equal((await api(`/tours/${tour.id}`, { method: 'DELETE' })).status, 200)
  assert.equal(objects.size, 0, 'nothing of the tour is left in the bucket')
  assert.equal((await fetch(tour.url)).status, 404)
})
