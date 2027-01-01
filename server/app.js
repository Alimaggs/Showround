// The publishing server: takes a tour from the editor and serves it to
// visitors. Publishing needs an account (see accounts.js), and a person can
// see, replace and delete only their own tours. Everything under /t/ is
// public to anyone with the link.
//
//   /api/...   for the editor, signed in        (see the routes in handleApi)
//   /t/<id>/   a published tour, for visitors
//
// A tour is stored as
//
//   tours/<id>/meta.json                 which version is live, and its details
//   tours/<id>/<version>/tour.json       the manifest, rebuilt by manifest.js
//   tours/<id>/<version>/media/001.jpg   photos, checked and cleaned by jpeg.js
//   tours/<id>/<version>/card-wide.jpg   optional pictures of the tour, for a
//                                        link on a website and for previews
//                                        when the link is shared
//   tours/<id>/<version>/pending.json    what an unfinished upload still expects
//
// Publishing again uploads a whole new version beside the live one and then
// switches meta.json to it, so visitors never see a half-updated tour.
//
// The player's own files (page, script, styles) are never uploaded. They come
// from src/export-player.js in this repository, so an uploader cannot put a
// page or script of their own on the tours address.

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pipeline } from 'node:stream/promises'
import { embedHtml, playerHtml, playerScript, playerStyles, withPlainBranding } from '../src/export-player.js'
import { pinIcons } from '../src/pin-icons.js'
import { createAccounts, GIVEN_PLANS, planOf, PLANS } from './accounts.js'
import { createBilling, planList } from './billing.js'
import { cleanJpeg } from './jpeg.js'
import { publishedManifest, Refused } from './manifest.js'
import { TEASER_MODES, TEASER_POLICY, teaserHtml, teaserOptions } from './teaser.js'

const TOUR_ID = /^[a-z2-7]{16}$/
const VERSION = /^v[a-z0-9]{10,24}$/
const PHOTO = /^[0-9]{3}\.jpg$/
// "strip" is the long picture the live teaser pans across (see teaser.js).
const CARD = /^card-(wide|square|tall|strip)\.jpg$/
const CARD_SHAPES = ['wide', 'square', 'tall', 'strip']
// A card is a small picture for a web page, not a 360° photo.
const CARD_LIMITS = { bytes: 2 * 1024 * 1024, pixels: 2400, stripPixels: 4096 }
const DAY = 24 * 60 * 60 * 1000

const OFFLINE_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tour not available</title><style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#f4f6f4;color:#171b1c;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}p{color:#5f6b66;margin:6px 0 0}</style></head><body><div><strong>This tour is not available at the moment.</strong><p>Please check back later.</p></div></body></html>'

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

// Sixteen letters and digits from 80 random bits: a tour's address cannot be
// guessed or counted through. Lower case, with nothing that reads as another.
function newTourId() {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567'
  return [...crypto.randomBytes(16)].map((byte) => alphabet[byte % 32]).join('')
}

const newVersion = () => `v${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`

function playerFiles() {
  const require = createRequire(import.meta.url)
  const three = path.dirname(require.resolve('three'))
  const iconPaths = Object.fromEntries(Object.entries(pinIcons).map(([name, icon]) => [name, icon.path]))
  const script = 'text/javascript; charset=utf-8'
  return {
    'index.html': { type: 'text/html; charset=utf-8', body: playerHtml, plain: withPlainBranding(playerHtml) },
    'embed.html': { type: 'text/html; charset=utf-8', body: embedHtml, plain: withPlainBranding(embedHtml) },
    'styles.css': { type: 'text/css; charset=utf-8', body: playerStyles, cache: true },
    'player.js': { type: script, body: playerScript.replace('__PIN_ICONS__', JSON.stringify(iconPaths)), cache: true },
    'three.module.js': { type: script, body: fs.readFileSync(path.join(three, 'three.module.min.js')), cache: true },
    'three.core.min.js': { type: script, body: fs.readFileSync(path.join(three, 'three.core.min.js')), cache: true },
  }
}

// What a tour page is allowed to load and run. Scripts only from the tour's
// own address, so markup that somehow reached the page still could not run.
const TOUR_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://showround.app",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

export function createApp({ config, storage, db, mail, log = console }) {
  const files = playerFiles()
  const accounts = createAccounts({ db, mail, config, log })
  const liveCache = new Map()
  const toursHost = config.toursOrigin ? new URL(config.toursOrigin).host.toLowerCase() : ''

  const metaKey = (id) => `tours/${id}/meta.json`
  const readJson = async (key) => {
    const object = await storage.get(key)
    if (!object) return null
    try { return JSON.parse((await object.bytes()).toString('utf8')) } catch { return null }
  }
  const writeJson = (key, value) => storage.put(key, Buffer.from(JSON.stringify(value)), 'application/json')

  // Which version of a tour is live. Asked for on every photo a visitor
  // loads, so the answer is remembered for a few seconds.
  async function liveTour(id) {
    const cached = liveCache.get(id)
    if (cached && cached.until > Date.now()) return cached.meta
    let meta = await readJson(metaKey(id))
    // A tour whose owner's plan has ended is kept but not shown.
    if (meta && await db.tourOffline(id)) meta = { offline: true }
    liveCache.set(id, { meta, until: Date.now() + 5000 })
    if (liveCache.size > 5000) liveCache.delete(liveCache.keys().next().value)
    return meta
  }

  async function removeToursOf(userId) {
    for (const id of await db.toursOf(userId)) {
      await storage.removeAll(`tours/${id}/`)
      await db.removeTour(id)
      liveCache.delete(id)
    }
  }
  const billing = createBilling({ db, mail, config, removeToursOf, log })

  function addressOf(request) {
    const forwarded = config.trustProxy ? String(request.headers['x-forwarded-for'] || '').split(',')[0].trim() : ''
    return forwarded || request.socket.remoteAddress || 'unknown'
  }

  function originOf(request) {
    const proto = config.trustProxy ? String(request.headers['x-forwarded-proto'] || '').split(',')[0].trim() : ''
    return `${proto === 'https' || proto === 'http' ? proto : 'http'}://${request.headers.host}`
  }

  const tourUrls = (request, id, meta) => {
    const base = `${config.toursOrigin || originOf(request)}/t/${id}/`
    const cards = Object.fromEntries(cardsOf(meta).map((shape) => [shape, `${base}card-${shape}.jpg`]))
    // A teaser needs something to show: the strip, or the wide card as a still.
    const teaserUrl = cards.strip || cards.wide ? `${base}teaser.html` : null
    return { url: base, embedUrl: `${base}embed.html`, cards, teaserUrl }
  }

  // Stored values are checked again on the way out, so a meta.json that was
  // tampered with in the bucket still could not name anything else.
  const cardsOf = (meta) => (Array.isArray(meta?.cards) ? CARD_SHAPES.filter((shape) => meta.cards.includes(shape)) : [])

  function send(response, status, body, headers = {}) {
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '')
    response.writeHead(status, {
      'Content-Length': bytes.length,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...(config.production ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
      ...headers,
    })
    response.end(response.req.method === 'HEAD' ? undefined : bytes)
  }

  const sendJson = (response, status, value, headers = {}) => send(response, status, JSON.stringify(value), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
    ...headers,
  })

  // Reads a request body, giving up as soon as it passes the limit so that an
  // oversized upload is never held in memory.
  async function bodyOf(request, limit) {
    if (Number(request.headers['content-length']) > limit) throw new Refused('That is larger than a hosted tour allows.', 413)
    const chunks = []
    let size = 0
    for await (const chunk of request) {
      size += chunk.length
      if (size > limit) throw new Refused('That is larger than a hosted tour allows.', 413)
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }

  // ---- the editor's side ---------------------------------------------------

  // What the editor is told about the person signed in.
  async function accountOf(user) {
    const plan = planOf(user)
    return {
      email: user.email,
      plan: user.plan,
      planLabel: plan.label,
      owner: user.plan === 'owner',
      tours: await db.countTours(user.id),
      maxTours: Number.isFinite(plan.tours) ? plan.tours : null,
      maxScenes: Math.min(plan.scenes ?? Infinity, config.limits.scenes),
      plainBranding: plan.plainBranding,
      trialEndsAt: user.plan === 'trial' ? user.trialEndsAt : null,
      billing: billing.stateOf(user),
    }
  }

  // Tours published before there were accounts have no owner on record. They
  // are the owner's.
  async function owns(user, id) {
    const ownerId = await db.tourOwner(id)
    return ownerId ? ownerId === user.id : user.plan === 'owner'
  }

  async function jsonOf(request, limit = 4096) {
    try { return JSON.parse((await bodyOf(request, limit)).toString('utf8')) } catch (error) {
      if (error.refused) throw error
      throw new Refused('That request could not be read.')
    }
  }

  async function startUpload(request, response, user) {
    const plan = planOf(user)
    if (user.plan === 'trial' && user.trialEndsAt && new Date(user.trialEndsAt) < new Date()) {
      throw new Refused('Your free trial has ended, so this tour was not published.', 402)
    }
    if (user.lapsedAt) throw new Refused('Your plan has ended, so this tour was not published. Subscribe to publish and to bring your tours back online.', 402)

    let input
    try { input = JSON.parse((await bodyOf(request, config.limits.manifestBytes)).toString('utf8')) } catch (error) {
      if (error.refused) throw error
      throw new Refused('That is not a Showround tour.')
    }

    // Publishing over a tour that is already live keeps its address.
    let id = input?.tourId
    if (id != null) {
      // The same answer for a tour that is someone else's as for one that
      // does not exist.
      if (typeof id !== 'string' || !TOUR_ID.test(id) || !(await readJson(metaKey(id))) || !(await owns(user, id))) throw new Refused('The tour to replace could not be found. It may have been deleted.', 404)
    } else {
      if (await db.countTours(user.id) >= plan.tours) throw new Refused(tourLimitMessage(plan), 403)
      id = newTourId()
    }

    const version = newVersion()
    const limits = { ...config.limits, scenes: Math.min(plan.scenes ?? Infinity, config.limits.scenes) }
    const { manifest, files: expected } = publishedManifest(input?.manifest, limits, `./media/${version}/`)
    // Branding follows the plan: the plain credit line in place of the logo
    // on the plans that include it, the logo on the rest. Only the owner
    // chooses tour by tour.
    if (user.plan !== 'owner') {
      if (plan.plainBranding) manifest.branding = 'minimal'
      else delete manifest.branding
    }
    // Cards are optional: a tour is published whether or not they arrive.
    const cards = Array.isArray(input?.cards) ? CARD_SHAPES.filter((shape) => input.cards.includes(shape)) : []
    const teaser = TEASER_MODES.includes(input?.teaser) ? input.teaser : null
    await writeJson(`tours/${id}/${version}/pending.json`, { manifest, files: expected, cards, teaser, userId: user.id, createdAt: Date.now() })
    sendJson(response, 201, {
      tourId: id,
      version,
      files: expected,
      cards: cards.map((shape) => ({ shape, name: `card-${shape}.jpg` })),
      maxPhotoBytes: config.limits.photoBytes,
      maxCardBytes: CARD_LIMITS.bytes,
    })
  }

  const tourLimitMessage = (plan) => `Your plan hosts ${plan.tours === 1 ? 'one tour' : `${plan.tours} tours`}. Publish an update to one you have, or delete one first.`

  // Only the person who started an upload can add to it or finish it.
  async function pendingUpload(id, version, user) {
    const pending = TOUR_ID.test(id) && VERSION.test(version) ? await readJson(`tours/${id}/${version}/pending.json`) : null
    const live = pending ? await readJson(metaKey(id)) : null
    if (!pending || pending.userId !== user.id || live?.version === version) throw new Refused('That upload is not open. Start publishing again.', 404)
    return pending
  }

  async function receivePhoto(request, response, id, version, name, user) {
    const pending = await pendingUpload(id, version, user)
    const card = CARD.exec(name)
    if (card) {
      if (!pending.cards?.includes(card[1])) throw new Refused('That picture is not part of this tour.', 404)
      const picture = cleanJpeg(await bodyOf(request, CARD_LIMITS.bytes), { maxPixels: card[1] === 'strip' ? CARD_LIMITS.stripPixels : CARD_LIMITS.pixels })
      await storage.put(`tours/${id}/${version}/${name}`, picture.bytes, 'image/jpeg')
      return sendJson(response, 200, { name, bytes: picture.bytes.length })
    }
    if (!PHOTO.test(name) || !pending.files.some((file) => file.name === name)) throw new Refused('That photo is not part of this tour.', 404)
    const photo = cleanJpeg(await bodyOf(request, config.limits.photoBytes), { maxPixels: config.limits.photoPixels })
    await storage.put(`tours/${id}/${version}/media/${name}`, photo.bytes, 'image/jpeg')
    sendJson(response, 200, { name, bytes: photo.bytes.length })
  }

  async function finishUpload(request, response, id, version, user) {
    const pending = await pendingUpload(id, version, user)
    let bytes = 0
    for (const file of pending.files) {
      const size = await storage.size(`tours/${id}/${version}/media/${file.name}`)
      if (size == null) throw new Refused('Some photos did not arrive. Try publishing again.', 409)
      bytes += size
    }

    const cards = []
    for (const shape of pending.cards || []) {
      const size = await storage.size(`tours/${id}/${version}/card-${shape}.jpg`)
      if (size != null) { cards.push(shape); bytes += size }
    }

    const previous = await readJson(metaKey(id))
    // Checked again here, since two new tours could have been started together.
    if (!previous && await db.countTours(user.id) >= planOf(user).tours) throw new Refused(tourLimitMessage(planOf(user)), 403)
    const now = new Date().toISOString()
    const meta = {
      id,
      name: pending.manifest.name,
      version,
      scenes: pending.manifest.scenes.length,
      bytes,
      branding: pending.manifest.branding === 'minimal' ? 'minimal' : 'full',
      cards,
      teaser: cards.includes('strip') && TEASER_MODES.includes(pending.teaser) ? pending.teaser : null,
      createdAt: previous?.createdAt || now,
      updatedAt: now,
    }
    await writeJson(`tours/${id}/${version}/tour.json`, pending.manifest)
    await writeJson(metaKey(id), meta)
    if (!previous) await db.addTour(id, user.id)
    liveCache.delete(id)

    // The version that was live stays for now: a visitor part way round the
    // old tour is still loading its photos. Anything older goes.
    for (const folder of await storage.folders(`tours/${id}/`)) {
      if (folder !== version && folder !== previous?.version) await storage.removeAll(`tours/${id}/${folder}/`)
    }
    sendJson(response, 200, { ...meta, ...tourUrls(request, id, meta) })
  }

  async function listTours(request, response, user) {
    const tours = []
    // The owner's list is read from the bucket, which also finds tours from
    // before there were accounts and clears up abandoned uploads. Everyone
    // else's comes from the record of what is theirs.
    const ids = user.plan === 'owner' ? await storage.folders('tours/') : await db.toursOf(user.id)
    for (const id of ids) {
      if (!TOUR_ID.test(id)) continue
      const meta = await readJson(metaKey(id))
      if (meta) {
        if (await owns(user, id)) tours.push({ ...meta, ...tourUrls(request, id, meta) })
        continue
      }
      if (user.plan !== 'owner') continue
      // Never published: an upload that was started and abandoned. Cleared
      // once it is a day old, so that one still in progress is left alone.
      const versions = await storage.folders(`tours/${id}/`)
      const started = await Promise.all(versions.map((version) => readJson(`tours/${id}/${version}/pending.json`)))
      if (started.every((pending) => !pending || Date.now() - pending.createdAt > DAY)) await storage.removeAll(`tours/${id}/`)
    }
    tours.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    sendJson(response, 200, { tours })
  }

  // One person's tours, for the owner. The owner's own list also holds the
  // tours from before there were accounts.
  async function toursOfAccount(request, response, accountId) {
    const account = typeof accountId === 'string' && /^[0-9a-f-]{36}$/.test(accountId) ? await db.userById(accountId) : null
    if (!account) throw new Refused('That account could not be found.', 404)
    const ids = account.plan === 'owner' ? await storage.folders('tours/') : await db.toursOf(account.id)
    const tours = []
    for (const id of ids) {
      if (!TOUR_ID.test(id)) continue
      const meta = await readJson(metaKey(id))
      if (meta && await owns(account, id)) tours.push({ ...meta, ...tourUrls(request, id, meta) })
    }
    tours.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    sendJson(response, 200, { tours })
  }

  // Deletes anyone's tour, for the owner.
  async function deleteAnyTour(response, id) {
    if (typeof id !== 'string' || !TOUR_ID.test(id) || !(await readJson(metaKey(id)))) throw new Refused('That tour could not be found.', 404)
    await storage.removeAll(`tours/${id}/`)
    await db.removeTour(id)
    liveCache.delete(id)
    sendJson(response, 200, { deleted: id })
  }

  async function deleteTour(response, id, user) {
    if (!TOUR_ID.test(id) || !(await readJson(metaKey(id))) || !(await owns(user, id))) throw new Refused('That tour could not be found.', 404)
    await storage.removeAll(`tours/${id}/`)
    await db.removeTour(id)
    liveCache.delete(id)
    sendJson(response, 200, { deleted: id })
  }

  async function handleApi(request, response, parts) {
    // Browsers ask permission before sending the key from another address.
    const origin = request.headers.origin
    const cors = {}
    if (origin) {
      if (!config.allowedOrigins.includes(origin.replace(/\/+$/, ''))) throw new Refused('This address is not allowed to publish here.', 403)
      Object.assign(cors, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
        'Access-Control-Allow-Headers': 'authorization, content-type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      })
    }
    for (const [name, value] of Object.entries(cors)) response.setHeader(name, value)
    if (request.method === 'OPTIONS') return send(response, 204, '')

    const [resource, id, uploads, version, last] = parts
    const method = request.method

    // Signing in, which is all that can be done without an account.
    if (resource === 'auth' && parts.length === 2 && method === 'POST') {
      if (id === 'request') {
        const input = await jsonOf(request)
        await accounts.requestLink(input?.email, addressOf(request), input?.page)
        // The same words whether or not that address has an account.
        return sendJson(response, 200, { sent: true })
      }
      if (id === 'signin') {
        const { session, user } = await accounts.signIn((await jsonOf(request))?.token, addressOf(request))
        return sendJson(response, 200, { session, account: await accountOf(user) })
      }
      if (id === 'signout') {
        await accounts.signOut(request)
        return sendJson(response, 200, { signedOut: true })
      }
    }

    // What the plans are. The same for everyone, so no sign-in is needed.
    if (resource === 'plans' && parts.length === 1 && method === 'GET') return sendJson(response, 200, { plans: planList(), billing: billing.enabled, signupOpen: config.signupOpen })

    const user = await accounts.userFor(request)
    if (resource === 'billing' && parts.length === 2 && method === 'POST') {
      if (id === 'checkout') return sendJson(response, 200, await billing.checkout(user, (await jsonOf(request))?.plan))
      if (id === 'portal') return sendJson(response, 200, await billing.portal(user))
    }
    if (resource === 'account' && parts.length === 1 && method === 'GET') return sendJson(response, 200, { account: await accountOf(user) })
    if (resource === 'tours' && parts.length === 1 && method === 'GET') return listTours(request, response, user)
    if (resource === 'tours' && parts.length === 1 && method === 'POST') return startUpload(request, response, user)
    if (resource === 'tours' && parts.length === 2 && method === 'DELETE') return deleteTour(response, id, user)
    if (resource === 'tours' && uploads === 'uploads' && parts.length === 5) {
      if (last === 'complete' && method === 'POST') return finishUpload(request, response, id, version, user)
      if (method === 'PUT') return receivePhoto(request, response, id, version, last, user)
    }

    // Other people's accounts, for the owner alone. Anyone else is told the
    // same as for an address that does not exist.
    if (resource === 'admin' && user.plan === 'owner' && id === 'users') {
      const plans = GIVEN_PLANS.map((key) => ({ key, label: PLANS[key].label, tours: PLANS[key].tours }))
      if (parts.length === 2 && method === 'GET') return sendJson(response, 200, { users: await db.listUsers(), plans })
      if (parts.length === 2 && method === 'POST') {
        const input = await jsonOf(request)
        return sendJson(response, 201, await accounts.invite(input?.email, input?.plan, input?.sendEmail === true))
      }
      if (parts.length === 4 && version === 'tours' && method === 'GET') return toursOfAccount(request, response, uploads)
      if (parts.length === 3 && method === 'PATCH') {
        const input = await jsonOf(request)
        return sendJson(response, 200, { user: await accounts.change(uploads, { plan: input?.plan, disabled: input?.disabled }) })
      }
    }
    if (resource === 'admin' && user.plan === 'owner' && id === 'tours' && parts.length === 3 && method === 'DELETE') return deleteAnyTour(response, uploads)
    throw new Refused('Not found.', 404)
  }

  // ---- the visitor's side --------------------------------------------------

  async function handleTour(request, response, parts, folder, query) {
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new Refused('Not found.', 404)
    const [id, ...rest] = parts
    const meta = TOUR_ID.test(id || '') ? await liveTour(id) : null
    if (!meta) throw new Refused('This tour is not available.', 404)
    if (meta.offline) {
      // Said plainly to someone who opened the link or a page it is embedded
      // in. Nothing about why, which is between the owner and Showround.
      if (parts.length > 2 || /\.(jpg|json|js|css)$/.test(parts.at(-1) || '')) throw new Refused('This tour is not available.', 404)
      return send(response, 404, OFFLINE_PAGE, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' })
    }

    // /t/<id> without its closing slash would resolve the player's files
    // against the wrong folder.
    if (!rest.length && !folder) return send(response, 308, '', { Location: `/t/${id}/` })
    const name = rest.join('/') || 'index.html'
    const headers = {
      'Content-Security-Policy': TOUR_POLICY,
      // Reachable by its link, but not offered to search engines.
      'X-Robots-Tag': 'noindex, nofollow',
    }

    if (name === 'teaser.html') {
      const urls = tourUrls(request, id, meta)
      if (!urls.teaserUrl) throw new Refused('Not found.', 404)
      const moving = urls.cards.strip && TEASER_MODES.includes(meta.teaser)
      const versioned = (address) => `${address}?v=${meta.version}`
      const page = teaserHtml({
        name: String(meta.name || 'Virtual tour').slice(0, 120),
        url: urls.url,
        strip: moving ? versioned(urls.cards.strip) : null,
        mode: meta.teaser,
        still: urls.cards.wide ? versioned(urls.cards.wide) : urls.cards.strip && versioned(urls.cards.strip),
        options: teaserOptions(query),
      })
      return send(response, 200, page, { ...headers, 'Content-Security-Policy': TEASER_POLICY, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
    }

    const file = Object.hasOwn(files, name) ? files[name] : null
    if (file) {
      let body = meta.branding === 'minimal' && file.plain ? file.plain : file.body
      // What a chat app or social network shows when the tour's link is
      // shared: its name and, when the tour has one, its picture.
      if (name === 'index.html') {
        const urls = tourUrls(request, id, meta)
        const title = escapeHtml(String(meta.name || 'Virtual tour').slice(0, 120))
        const tags = [
          `<meta property="og:type" content="website">`,
          `<meta property="og:title" content="${title}">`,
          `<meta property="og:description" content="Look around in 360°.">`,
          `<meta property="og:url" content="${escapeHtml(urls.url)}">`,
          ...(urls.cards.wide ? [
            `<meta property="og:image" content="${escapeHtml(urls.cards.wide)}">`,
            `<meta property="og:image:width" content="1200">`,
            `<meta property="og:image:height" content="630">`,
            `<meta name="twitter:card" content="summary_large_image">`,
          ] : []),
        ]
        body = body.replace('</head>', `  ${tags.join('\n  ')}\n</head>`)
      }
      return send(response, 200, body, { ...headers, 'Content-Type': file.type, 'Cache-Control': file.cache ? 'public, max-age=300' : 'no-cache' })
    }

    if (name === 'tour.json') {
      const object = await storage.get(`tours/${id}/${meta.version}/tour.json`)
      if (!object) throw new Refused('This tour is not available.', 404)
      return send(response, 200, await object.bytes(), { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' })
    }

    // A card keeps one address for as long as the tour is live, so a website
    // that shows it picks up the new picture when the tour is published again.
    const card = rest.length === 1 ? CARD.exec(name) : null
    if (card && cardsOf(meta).includes(card[1])) {
      const object = await storage.get(`tours/${id}/${meta.version}/${name}`)
      if (!object) throw new Refused('Not found.', 404)
      response.writeHead(200, {
        'X-Robots-Tag': 'noindex, nofollow',
        'Content-Type': 'image/jpeg',
        'Content-Length': object.size,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=300',
      })
      if (request.method === 'HEAD') return response.end()
      return pipeline(object.stream(), response)
    }

    const [media, version, photo] = rest
    if (rest.length === 3 && media === 'media' && VERSION.test(version) && PHOTO.test(photo)) {
      const object = await storage.get(`tours/${id}/${version}/media/${photo}`)
      if (!object) throw new Refused('Not found.', 404)
      response.writeHead(200, {
        ...headers,
        'Content-Type': 'image/jpeg',
        'Content-Length': object.size,
        'X-Content-Type-Options': 'nosniff',
        // A version's photos never change, so a browser can keep them.
        'Cache-Control': 'public, max-age=31536000, immutable',
      })
      if (request.method === 'HEAD') return response.end()
      return pipeline(object.stream(), response)
    }
    throw new Refused('Not found.', 404)
  }

  // ---- routing -------------------------------------------------------------

  const handle = async function handle(request, response) {
    try {
      const url = new URL(request.url, 'http://local')
      // Decoded once, and refused if that reveals anything but plain names.
      const parts = url.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part))
      if (parts.some((part) => !/^[A-Za-z0-9._-]+$/.test(part) || part.startsWith('.'))) throw new Refused('Not found.', 404)
      const host = String(request.headers.host || '').toLowerCase()

      if (parts.length === 1 && parts[0] === 'healthz') return sendJson(response, 200, { ok: true })
      if (parts[0] === 'api') {
        if (config.apiHost && host !== config.apiHost) throw new Refused('Not found.', 404)
        return await handleApi(request, response, parts.slice(1))
      }
      // Stripe telling this server that a subscription has changed. It
      // carries no session: what proves it is its signature.
      if (parts.length === 2 && parts[0] === 'webhooks' && parts[1] === 'stripe' && request.method === 'POST') {
        await billing.webhook(await bodyOf(request, 512 * 1024), request.headers['stripe-signature'])
        return sendJson(response, 200, { received: true })
      }
      if (parts[0] === 't') {
        if (config.apiHost && toursHost && host !== toursHost) throw new Refused('Not found.', 404)
        return await handleTour(request, response, parts.slice(1), url.pathname.endsWith('/'), url.searchParams)
      }
      throw new Refused('Not found.', 404)
    } catch (error) {
      if (response.headersSent) return response.destroy()
      if (error.refused) return sendJson(response, error.status, { error: error.message })
      if (error instanceof URIError) return sendJson(response, 404, { error: 'Not found.' })
      log.error(error)
      return sendJson(response, 500, { error: 'Something went wrong on the server.' })
    }
  }
  // Sets up the owner's account. Called once before the server listens.
  handle.ready = () => accounts.ready()
  // Ends trials and unpaid plans, warns and deletes (see billing.js).
  handle.sweep = (now) => billing.sweep(now)
  return handle
}
