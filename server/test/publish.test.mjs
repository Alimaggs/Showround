// Publishes tours to a server running on this machine, with a temporary
// folder for storage, and checks both what it accepts and what it refuses.
// Run with `npm test` in /server.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createApp } from '../app.js'
import { loadConfig } from '../config.js'
import { cleanJpeg } from '../jpeg.js'
import { openStorage } from '../storage.js'

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
const photo = fs.readFileSync(path.join(root, 'demo/media/bedroom.jpg'))
const card = fs.readFileSync(path.join(root, 'server/test/card.jpg'))
const KEY = 'test-key-that-is-long-enough-to-be-accepted'
const EDITOR = 'http://localhost:5173'

// The same photo with a block of Exif-style data and a comment added, the way
// a camera would write them.
function withMetadata(bytes) {
  const segment = (marker, text) => {
    const body = Buffer.from(text)
    const head = Buffer.from([0xff, marker, 0, 0])
    head.writeUInt16BE(body.length + 2, 2)
    return Buffer.concat([head, body])
  }
  return Buffer.concat([
    bytes.subarray(0, 2),
    segment(0xe1, 'Exif\0\0GPS 51.5007N 0.1246W serial 12345'),
    segment(0xfe, 'taken at the nursery'),
    bytes.subarray(2),
    Buffer.from('trailing bytes that are not picture'),
  ])
}

const tourOf = (overrides = {}) => ({
  version: 2,
  name: 'Test nursery',
  theme: { hotspot: { background: '#eeff66', ink: '#171b1c' }, info: { background: '#62c2cc', ink: '#171b1c' } },
  entrySceneId: 's-hall',
  scenes: [
    { id: 's-hall', kind: 'photo', name: 'Hall', fileName: 'hall.jpg', hotspots: [
      { id: 'h1', type: 'hotspot', label: 'Classroom', targetSceneId: 's-class', icon: 'blocks', yaw: 10, pitch: 0 },
      { id: 'i1', type: 'info', label: 'Welcome', description: 'Sign in here', icon: 'desk', yaw: 40, pitch: 2 },
    ] },
    { id: 's-class', kind: 'photo', name: 'Classroom', fileName: 'class.jpg', hideFromMenu: true, viewLimit: { yaw: 0, pitch: 0, range: 180 }, hotspots: [] },
  ],
  ...overrides,
})

let server
let base
let directory
let storage

before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'showround-test-'))
  const { config } = loadConfig({ PUBLISH_KEY: KEY, DATA_DIR: directory, ALLOWED_ORIGINS: EDITOR, MAX_SCENES: '5' })
  storage = await openStorage(config.storage)
  await storage.ready()
  server = http.createServer(createApp({ config, storage, log: { error() {} } }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve) => server.close(resolve))
  fs.rmSync(directory, { recursive: true, force: true })
})

const api = (pathname, { method = 'GET', body, key = KEY, headers = {} } = {}) => fetch(`${base}/api${pathname}`, {
  method,
  body,
  headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...headers },
})

async function publish(manifest, { tourId, photos } = {}) {
  const started = await api('/tours', { method: 'POST', body: JSON.stringify({ manifest, tourId }) })
  assert.equal(started.status, 201, await started.clone().text())
  const upload = await started.json()
  for (const [index, file] of upload.files.entries()) {
    const sent = await api(`/tours/${upload.tourId}/uploads/${upload.version}/${file.name}`, { method: 'PUT', body: photos?.[index] ?? photo })
    assert.equal(sent.status, 200, await sent.clone().text())
  }
  const finished = await api(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })
  assert.equal(finished.status, 200, await finished.clone().text())
  return finished.json()
}

test('a tour is published and served to visitors', async () => {
  const tour = await publish(tourOf(), { photos: [withMetadata(photo), photo] })
  assert.match(tour.url, /\/t\/[a-z2-7]{16}\/$/)
  assert.equal(tour.scenes, 2)

  const page = await fetch(tour.url)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-type'), /text\/html/)
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/)
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.match(await page.text(), /<script type="module" src="\.\/player\.js">/)

  for (const name of ['embed.html', 'styles.css', 'player.js', 'three.module.js', 'three.core.min.js']) {
    assert.equal((await fetch(tour.url + name)).status, 200, name)
  }

  const manifest = await (await fetch(`${tour.url}tour.json`)).json()
  assert.equal(manifest.name, 'Test nursery')
  assert.equal(manifest.scenes[1].hideFromMenu, true)
  assert.deepEqual(manifest.scenes[1].viewLimit, { yaw: 0, pitch: 0, range: 180 })
  assert.equal(manifest.scenes[0].hotspots[0].icon, 'blocks')

  const served = await fetch(new URL(manifest.scenes[0].src, tour.url))
  assert.equal(served.status, 200)
  assert.equal(served.headers.get('content-type'), 'image/jpeg')
  assert.match(served.headers.get('cache-control'), /immutable/)
  const bytes = Buffer.from(await served.arrayBuffer())
  assert.ok(!bytes.includes('GPS'), 'location data is removed')
  assert.ok(!bytes.includes('nursery'), 'comments are removed')
  assert.ok(!bytes.includes('trailing'), 'bytes after the picture are removed')
  assert.equal(bytes.length, photo.length, 'the picture itself is untouched')

  // Without its closing slash the address is corrected, not served.
  const bare = await fetch(tour.url.slice(0, -1), { redirect: 'manual' })
  assert.equal(bare.status, 308)
})

test('publishing again keeps the address and replaces the tour', async () => {
  const first = await publish(tourOf())
  const second = await publish(tourOf({ name: 'Renamed' }), { tourId: first.id })
  assert.equal(second.url, first.url)
  assert.equal(second.createdAt, first.createdAt)
  assert.equal((await (await fetch(`${second.url}tour.json`)).json()).name, 'Renamed')

  const third = await publish(tourOf({ name: 'Third' }), { tourId: first.id })
  const versions = await storage.folders(`tours/${first.id}/`)
  assert.deepEqual(versions.sort(), [second.version, third.version].sort(), 'only the live version and the one before it are kept')

  const list = await (await api('/tours')).json()
  assert.ok(list.tours.some((tour) => tour.id === first.id && tour.name === 'Third'))

  assert.equal((await api(`/tours/${first.id}`, { method: 'DELETE' })).status, 200)
  assert.equal((await fetch(first.url)).status, 404)
  assert.equal((await fetch(`${first.url}tour.json`)).status, 404)
})

test('the key is required, and guessing is slowed down', async () => {
  assert.equal((await api('/tours', { key: null })).status, 401)
  assert.equal((await api('/tours', { method: 'POST', key: 'wrong', body: JSON.stringify({ manifest: tourOf() }) })).status, 401)

  // A server of its own, because the lock it ends in holds for ten minutes.
  const { config } = loadConfig({ PUBLISH_KEY: KEY, DATA_DIR: directory })
  const other = http.createServer(createApp({ config, storage, log: { error() {} } }))
  await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve))
  const guess = (key) => fetch(`http://127.0.0.1:${other.address().port}/api/tours`, { headers: { Authorization: `Bearer ${key}` } })
  try {
    assert.equal((await guess(KEY)).status, 200)
    for (let attempt = 0; attempt < 10; attempt += 1) assert.equal((await guess(`guess-${attempt}`)).status, 401)
    assert.equal((await guess('one-more')).status, 429)
    assert.equal((await guess(KEY)).status, 429, 'the lock holds even for the right key, so it cannot be used to test guesses')
  } finally {
    await new Promise((resolve) => other.close(resolve))
  }
})

test('a server will not start with a weak key', () => {
  assert.ok(loadConfig({ PUBLISH_KEY: 'short' }).problems.length)
  assert.ok(loadConfig({ PUBLISH_KEY: KEY, NODE_ENV: 'production' }).problems.length, 'production needs the editor address and a bucket')
  assert.equal(loadConfig({ PUBLISH_KEY: KEY }).problems.length, 0)
})

test('what is published is rebuilt, not passed through', async () => {
  const hostile = tourOf({
    name: 'A\u0000B<script>alert(1)</script>',
    theme: { hotspot: { background: 'red;background:url(https://example.com/x)', ink: '"><script>' }, info: { background: '#123', ink: '#fff' } },
    entrySceneId: 'nowhere',
    somethingElse: { nested: true },
    scenes: [
      { id: 's-hall', kind: 'photo', name: 'Hall', src: 'https://example.com/evil.js', video: 'x', onload: 'alert(1)', hotspots: [
        { id: '"><img src=x onerror=alert(1)>', type: 'hotspot', label: 'Bad id', targetSceneId: 's-hall', yaw: 0, pitch: 0 },
        { id: 'ok', type: 'hotspot', label: 'Nowhere', targetSceneId: 'missing', yaw: 0, pitch: 0 },
        { id: 'keep', type: 'info', label: 'Kept', description: 'Line one\nLine two', icon: '__proto__', yaw: 'abc', pitch: 0 },
        { id: 'keep2', type: 'info', label: 'Kept', description: 'x', icon: 'constructor', yaw: 5, pitch: 500, extra: 1 },
      ] },
    ],
  })
  const tour = await publish(hostile)
  const manifest = await (await fetch(`${tour.url}tour.json`)).json()
  assert.equal(manifest.theme.hotspot.background, '#eeff66', 'a colour that is not a colour falls back to the default')
  assert.equal(manifest.theme.hotspot.ink, '#171b1c')
  assert.equal(manifest.theme.info.background, '#112233')
  assert.equal(manifest.entrySceneId, 's-hall')
  assert.equal(manifest.somethingElse, undefined)
  assert.ok(!manifest.name.includes('\u0000'))
  const [scene] = manifest.scenes
  assert.match(scene.src, /^\.\/media\/v[a-z0-9]+\/001\.jpg$/)
  assert.equal(scene.video, undefined)
  assert.equal(scene.onload, undefined)
  assert.deepEqual(scene.hotspots, [{ id: 'keep2', type: 'info', label: 'Kept', icon: 'info', time: 0, yaw: 5, pitch: 90, description: 'x' }])
})

test('tours that cannot be hosted are refused with a reason', async () => {
  const refuse = async (manifest, status, pattern) => {
    const response = await api('/tours', { method: 'POST', body: JSON.stringify({ manifest }) })
    assert.equal(response.status, status)
    assert.match((await response.json()).error, pattern)
  }
  await refuse(tourOf({ scenes: [{ id: 's1', kind: 'video', name: 'Walkthrough', hotspots: [] }] }), 400, /photos only.*Walkthrough/)
  await refuse(tourOf({ scenes: [] }), 400, /at least one scene/)
  await refuse(tourOf({ scenes: Array.from({ length: 6 }, (_, index) => ({ id: `s${index}`, kind: 'photo', name: 'x', hotspots: [] })) }), 400, /up to 5 scenes/)
  await refuse(tourOf({ scenes: [{ id: '../../etc', kind: 'photo', name: 'x', hotspots: [] }] }), 400, /cannot be published/)
  await refuse(null, 400, /not a Showround tour/)
  assert.equal((await api('/tours', { method: 'POST', body: '{not json' })).status, 400)
  assert.equal((await api('/tours', { method: 'POST', body: JSON.stringify({ manifest: tourOf(), tourId: 'aaaaaaaaaaaaaaaa' }) })).status, 404)
  assert.equal((await api('/tours', { method: 'POST', body: Buffer.alloc(600 * 1024, 32) })).status, 413)
})

test('only real photos that belong to the upload are taken', async () => {
  const upload = await (await api('/tours', { method: 'POST', body: JSON.stringify({ manifest: tourOf() }) })).json()
  const put = (name, body) => api(`/tours/${upload.tourId}/uploads/${upload.version}/${name}`, { method: 'PUT', body })

  assert.equal((await put('001.jpg', Buffer.from('<html><script>alert(1)</script></html>'.repeat(20)))).status, 415)
  assert.equal((await put('001.jpg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400)]))).status, 415)
  assert.equal((await put('001.jpg', photo.subarray(0, photo.length / 2 | 0).fill(0, 4000))).status, 415)
  assert.equal((await put('003.jpg', photo)).status, 404, 'a photo the tour does not have')
  assert.equal((await put('index.html', photo)).status, 404)
  assert.equal((await put('..%2F..%2Fmeta.json', photo)).status, 404)

  // Not every photo has arrived, so it cannot go live.
  assert.equal((await put('001.jpg', photo)).status, 200)
  const early = await api(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })
  assert.equal(early.status, 409)
  assert.equal((await fetch(`${base}/t/${upload.tourId}/`)).status, 404, 'nothing is served until it is complete')

  assert.equal((await put('002.jpg', photo)).status, 200)
  assert.equal((await api(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })).status, 200)
  assert.equal((await put('001.jpg', photo)).status, 404, 'a live version cannot be written to again')
  assert.equal((await api(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })).status, 404)
})

test('a tour can carry pictures of itself for links and shared previews', async () => {
  const started = await (await api('/tours', { method: 'POST', body: JSON.stringify({ manifest: tourOf({ name: 'Acorns <b>&</b> "Oaks"' }), cards: ['wide', 'tall', 'poster', '../x'] }) })).json()
  assert.deepEqual(started.cards.map((item) => item.name), ['card-wide.jpg', 'card-tall.jpg'])
  const at = `/tours/${started.tourId}/uploads/${started.version}`
  for (const file of started.files) assert.equal((await api(`${at}/${file.name}`, { method: 'PUT', body: photo })).status, 200)

  // A card that was not asked for, one that is not a picture, and one far
  // larger than a card needs to be are all turned away.
  assert.equal((await api(`${at}/card-square.jpg`, { method: 'PUT', body: card })).status, 404)
  assert.equal((await api(`${at}/card-wide.jpg`, { method: 'PUT', body: Buffer.from('<script>alert(1)</script>') })).status, 415)
  assert.equal((await api(`${at}/card-wide.jpg`, { method: 'PUT', body: photo })).status, 413)
  assert.equal((await api(`${at}/card-wide.jpg`, { method: 'PUT', body: withMetadata(card) })).status, 200)

  // The tall card never arrives. The tour is published without it.
  const tour = await (await api(`${at}/complete`, { method: 'POST' })).json()
  assert.deepEqual(tour.cards, { wide: `${tour.url}card-wide.jpg` })

  const served = await fetch(tour.cards.wide)
  assert.equal(served.status, 200)
  assert.equal(served.headers.get('content-type'), 'image/jpeg')
  const bytes = Buffer.from(await served.arrayBuffer())
  assert.ok(!bytes.includes('GPS 51.5007N'), 'location details are removed from a card too')
  assert.equal((await fetch(`${tour.url}card-tall.jpg`)).status, 404)
  assert.equal((await fetch(`${tour.url}card-poster.jpg`)).status, 404)

  const page = await (await fetch(tour.url)).text()
  assert.ok(page.includes(`<meta property="og:image" content="${tour.cards.wide}">`))
  assert.ok(page.includes('<meta property="og:title" content="Acorns &#60;b&#62;&#38;&#60;/b&#62; &#34;Oaks&#34;">'), 'the name cannot add markup to the page')
  assert.ok(!page.includes('<b>&</b>'))

  // Listed with the tour, and gone again when a later version has no cards.
  const listed = (await (await api('/tours')).json()).tours.find((item) => item.id === tour.id)
  assert.deepEqual(listed.cards, tour.cards)
  const again = await publish(tourOf(), { tourId: tour.id })
  assert.deepEqual(again.cards, {})
  assert.equal((await fetch(tour.cards.wide)).status, 404)
  assert.ok(!(await (await fetch(tour.url)).text()).includes('og:image'))
})

test('a tour with a strip has a live teaser, and the address cannot add markup to it', async () => {
  const started = await (await api('/tours', { method: 'POST', body: JSON.stringify({ manifest: tourOf({ name: 'Oaks & "Acorns"' }), cards: ['wide', 'strip'], teaser: 'loop' }) })).json()
  const at = `/tours/${started.tourId}/uploads/${started.version}`
  for (const file of started.files) assert.equal((await api(`${at}/${file.name}`, { method: 'PUT', body: photo })).status, 200)
  assert.equal((await api(`${at}/card-wide.jpg`, { method: 'PUT', body: card })).status, 200)
  // A strip may be as wide as a 360° photo, which a card may not.
  assert.equal((await api(`${at}/card-strip.jpg`, { method: 'PUT', body: photo })).status, 200)
  const tour = await (await api(`${at}/complete`, { method: 'POST' })).json()
  assert.equal(tour.teaser, 'loop')
  assert.equal(tour.teaserUrl, `${tour.url}teaser.html`)

  const hostile = new URLSearchParams({ label: '</span><script>alert(1)</script>', color: 'red;background:url(//evil)', style: '"><img src=x>' })
  const response = await fetch(`${tour.teaserUrl}?${hostile}`)
  assert.equal(response.status, 200)
  assert.ok(!response.headers.get('content-security-policy').includes('script-src'), 'with default-src none, no script can run')
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/)
  const page = await response.text()
  assert.ok(!page.includes('<script'))
  assert.ok(!page.includes('evil'))
  assert.ok(!page.includes('<img src=x'))
  assert.ok(page.includes('&#60;/span&#62;&#60;script&#62;alert(1)&#60;/script&#62;'))
  assert.ok(page.includes('Oaks &#38; &#34;Acorns&#34;'))
  assert.ok(page.includes('class="strip loop"'))
  assert.ok(page.includes('background: #f17022'), 'a colour that is not a colour falls back to the default')

  const plain = await (await fetch(`${tour.teaserUrl}?color=247b84&style=pill&name=0`)).text()
  assert.ok(plain.includes('background: #247b84'))
  assert.ok(!plain.includes('<strong>'))

  // No strip: a still picture. No pictures at all: no teaser.
  const still = await publish(tourOf(), { tourId: tour.id })
  assert.equal(still.teaserUrl, null)
  assert.equal((await fetch(tour.teaserUrl)).status, 404)
})

test('a photo larger than the limit is refused before it is stored', () => {
  assert.throws(() => cleanJpeg(photo, { maxPixels: 100 }), /pixels/)
  const cleaned = cleanJpeg(photo)
  assert.ok(cleaned.width > 100 && cleaned.height > 100)
})

test('visitors can only reach tour files', async () => {
  const tour = await publish(tourOf())
  const id = tour.id
  for (const pathname of [
    `/t/${id}/meta.json`, `/t/${id}/${tour.version}/pending.json`, `/t/${id}/media/${tour.version}/..%2Ftour.json`,
    `/t/${id}/..%2F..%2Fpackage.json`, `/t/${id}/.env`, '/t/', '/t/AAAAAAAAAAAAAAAA/', '/', '/t/%E0%A4%A/',
  ]) {
    const response = await fetch(base + pathname, { redirect: 'manual' })
    assert.equal(response.status, 404, pathname)
  }
  assert.equal((await fetch(`${base}/t/${id}/`, { method: 'POST' })).status, 404)
  assert.equal((await fetch(`${base}/healthz`)).status, 200)
})

test('only the editor may call the API from a browser', async () => {
  const stranger = await fetch(`${base}/api/tours`, { headers: { Origin: 'https://example.com', Authorization: `Bearer ${KEY}` } })
  assert.equal(stranger.status, 403)
  assert.equal(stranger.headers.get('access-control-allow-origin'), null)

  const preflight = await fetch(`${base}/api/tours`, { method: 'OPTIONS', headers: { Origin: EDITOR, 'Access-Control-Request-Method': 'POST' } })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), EDITOR)
})
