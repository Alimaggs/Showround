// Signing in, and what an account may and may not do.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { OWNER, startServer } from './helpers.mjs'

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
const photo = fs.readFileSync(path.join(root, 'demo/media/bedroom.jpg'))

const tourOf = (scenes = 2, extra = {}) => ({
  name: 'Tour',
  scenes: Array.from({ length: scenes }, (_, index) => ({ id: `s${index}`, kind: 'photo', name: `Scene ${index}`, hotspots: [] })),
  ...extra,
})

let site
let owner

before(async () => {
  site = await startServer()
  owner = await site.signIn(OWNER)
})

after(() => site.stop())

async function publish(session, manifest, tourId) {
  const started = await site.call('/tours', { method: 'POST', session, body: { manifest, tourId } })
  if (started.status !== 201) return started
  const upload = await started.json()
  for (const file of upload.files) await site.call(`/tours/${upload.tourId}/uploads/${upload.version}/${file.name}`, { method: 'PUT', session, body: photo })
  return site.call(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST', session })
}

const invite = async (email, plan) => {
  const answer = await site.call('/admin/users', { method: 'POST', session: owner, body: { email, plan } })
  assert.equal(answer.status, 201, await answer.clone().text())
  return (await answer.json()).user
}

test('a sign-in link works once, and nothing readable is stored', async () => {
  await invite('link@example.com', 'starter')
  assert.equal((await site.call('/auth/request', { method: 'POST', body: { email: ' Link@Example.com ' } })).status, 200)
  const message = site.mailbox.findLast((item) => item.to === 'link@example.com')
  assert.match(message.text, /^Open this link to sign in to Showround:\n\nhttp:\/\/localhost:5173\/app\/#signin=[A-Za-z0-9_-]{43}\n/)
  const token = site.linkFor('link@example.com')

  const first = await site.call('/auth/signin', { method: 'POST', body: { token } })
  assert.equal(first.status, 200)
  const { session, account } = await first.json()
  assert.equal(account.email, 'link@example.com')
  assert.equal(account.planLabel, 'Starter')
  assert.equal(account.maxTours, 3)
  assert.equal((await site.call('/account', { session })).status, 200)

  assert.equal((await site.call('/auth/signin', { method: 'POST', body: { token } })).status, 401, 'a link cannot be used twice')
  assert.equal((await site.call('/auth/signin', { method: 'POST', body: { token: 'made-up' } })).status, 401)

  // Neither the link nor the session can be found in the database.
  const client = new pg.Client({ connectionString: site.databaseUrl })
  await client.connect()
  const stored = JSON.stringify([
    (await client.query('SELECT * FROM sessions')).rows,
    (await client.query('SELECT * FROM login_links')).rows,
    (await client.query('SELECT * FROM users')).rows,
  ])
  await client.end()
  assert.ok(stored.includes('link@example.com'), 'the check reads the real tables')
  assert.ok(!stored.includes(token) && !stored.includes(session))

  assert.equal((await site.call('/auth/signout', { method: 'POST', session })).status, 200)
  assert.equal((await site.call('/account', { session })).status, 401, 'signing out ends the session on the server')
})

test('asking for a link says the same whether or not there is an account', async () => {
  const before = site.mailbox.length
  const known = await site.call('/auth/request', { method: 'POST', body: { email: OWNER } })
  const unknown = await site.call('/auth/request', { method: 'POST', body: { email: 'nobody@example.com' } })
  assert.equal(known.status, 200)
  assert.equal(unknown.status, 200)
  assert.deepEqual(await known.json(), await unknown.json())
  assert.equal(site.mailbox.length, before + 1, 'only the account holder is emailed')
  assert.equal(await site.db.userByEmail('nobody@example.com'), null, 'and no account is made, while sign-up is by invitation')
  assert.equal((await site.call('/auth/request', { method: 'POST', body: { email: 'not an address' } })).status, 400)
})

test('a sign-in link runs out', async () => {
  await invite('late@example.com', 'starter')
  await site.call('/auth/request', { method: 'POST', body: { email: 'late@example.com' } })
  const token = site.linkFor('late@example.com')
  const user = await site.db.userByEmail('late@example.com')
  // Put the clock forward by ageing the link.
  const crypto = await import('node:crypto')
  const hash = crypto.createHash('sha256').update(token).digest('hex')
  assert.equal(await site.db.useLoginLink('not-the-hash'), null)
  await site.db.addLoginLink(`${hash}-old`, user.id, new Date(Date.now() - 1000))
  assert.equal(await site.db.useLoginLink(`${hash}-old`), null, 'a link past its time signs nobody in')
})

test('asking again and again is slowed down', async () => {
  const other = await site.listen({ ...site.config, limits: { ...site.config.limits, linkRequests: site.usualLinkRequests } })
  const ask = (email) => fetch(`http://127.0.0.1:${other.address().port}/api/auth/request`, { method: 'POST', body: JSON.stringify({ email }) })
  try {
    const sent = site.mailbox.length
    for (let attempt = 0; attempt < 10; attempt += 1) assert.equal((await ask(OWNER)).status, 200)
    assert.equal(site.mailbox.length - sent <= 5, true, 'no more than five links an hour go to one account')
    assert.equal((await ask(OWNER)).status, 429, 'and one address cannot keep asking')
  } finally {
    other.closeAllConnections()
    await new Promise((resolve) => other.close(resolve))
  }
})

test('people see and change only their own tours', async () => {
  await invite('ann@example.com', 'studio')
  await invite('bob@example.com', 'studio')
  const ann = await site.signIn('ann@example.com')
  const bob = await site.signIn('bob@example.com')

  const annTour = await (await publish(ann, tourOf())).json()
  const bobTour = await (await publish(bob, tourOf())).json()
  const listed = async (session) => (await (await site.call('/tours', { session })).json()).tours.map((tour) => tour.id)
  assert.deepEqual(await listed(ann), [annTour.id])
  assert.deepEqual(await listed(bob), [bobTour.id])
  assert.ok(!(await listed(owner)).includes(annTour.id), 'the owner\'s own list is the owner\'s tours')

  // Bob cannot replace or delete Ann's tour, and is told only that it is not there.
  assert.equal((await publish(bob, tourOf(1, { name: 'Taken over' }), annTour.id)).status, 404)
  assert.equal((await site.call(`/tours/${annTour.id}`, { method: 'DELETE', session: bob })).status, 404)
  assert.equal((await (await fetch(`${annTour.url}tour.json`)).json()).name, 'Tour')

  // Nor add to an upload Ann has open.
  const open = await (await site.call('/tours', { method: 'POST', session: ann, body: { manifest: tourOf(), tourId: annTour.id } })).json()
  const at = `/tours/${open.tourId}/uploads/${open.version}`
  assert.equal((await site.call(`${at}/001.jpg`, { method: 'PUT', session: bob, body: photo })).status, 404)
  assert.equal((await site.call(`${at}/complete`, { method: 'POST', session: bob })).status, 404)

  assert.equal((await site.call(`/tours/${annTour.id}`, { method: 'DELETE', session: ann })).status, 200)
  assert.deepEqual(await listed(ann), [])
})

test('a tour from before there were accounts belongs to the owner', async () => {
  const id = 'abcdefghijklmnop'
  await site.storage.put(`tours/${id}/meta.json`, Buffer.from(JSON.stringify({ id, name: 'Old tour', version: 'v0000000000aa', scenes: 1, bytes: 1 })), 'application/json')
  await invite('new@example.com', 'studio')
  const someone = await site.signIn('new@example.com')
  const listed = async (session) => (await (await site.call('/tours', { session })).json()).tours.map((tour) => tour.id)
  assert.ok((await listed(owner)).includes(id))
  assert.ok(!(await listed(someone)).includes(id))
  assert.equal((await site.call(`/tours/${id}`, { method: 'DELETE', session: someone })).status, 404)
  assert.equal((await site.call(`/tours/${id}`, { method: 'DELETE', session: owner })).status, 200)
})

test('a plan limits tours, scenes and branding', async () => {
  await invite('trial@example.com', 'trial')
  const trial = await site.signIn('trial@example.com')
  const account = (await (await site.call('/account', { session: trial })).json()).account
  assert.equal(account.maxTours, 1)
  assert.equal(account.maxScenes, 5)
  assert.equal(account.plainBranding, false)
  assert.ok(new Date(account.trialEndsAt) > new Date(Date.now() + 13 * 24 * 60 * 60 * 1000), 'the trial runs 14 days from first signing in')

  const tooBig = await publish(trial, tourOf(6))
  assert.equal(tooBig.status, 400)
  assert.match((await tooBig.json()).error, /5 scenes/)

  const first = await publish(trial, tourOf(5, { branding: 'minimal' }))
  assert.equal(first.status, 200)
  const tour = await first.json()
  assert.equal(tour.branding, 'full', 'a trial tour keeps the Showround logo whatever was asked')
  assert.ok((await (await fetch(tour.url)).text()).includes('class="brand"'))

  const second = await publish(trial, tourOf())
  assert.equal(second.status, 403)
  assert.match((await second.json()).error, /one tour/)
  assert.equal((await publish(trial, tourOf(2), tour.id)).status, 200, 'updating the one tour is always allowed')

  // The owner moves them up a plan, and the limits move with it.
  const user = await site.db.userByEmail('trial@example.com')
  assert.equal((await site.call(`/admin/users/${user.id}`, { method: 'PATCH', session: owner, body: { plan: 'studio' } })).status, 200)
  const upgraded = await (await publish(trial, tourOf(2, { branding: 'minimal' }))).json()
  assert.equal(upgraded.branding, 'minimal')
  // Branding follows the plan, not the request: only the owner chooses.
  assert.equal((await (await publish(trial, tourOf(2))).json()).branding, 'minimal')
  assert.equal((await (await publish(owner, tourOf(2))).json()).branding, 'full')
  assert.equal((await (await publish(owner, tourOf(2, { branding: 'minimal' }))).json()).branding, 'minimal')
})

test('a trial that has ended cannot publish', async () => {
  const user = await invite('ended@example.com', 'trial')
  const session = await site.signIn('ended@example.com')
  await site.db.setPlan(user.id, 'trial', new Date(Date.now() - 1000))
  const answer = await publish(session, tourOf())
  assert.equal(answer.status, 402)
  assert.match((await answer.json()).error, /trial has ended/)
})

test('only the owner manages accounts, and a switched-off account is signed out', async () => {
  const user = await invite('member@example.com', 'starter')
  const member = await site.signIn('member@example.com')
  assert.equal((await site.call('/admin/users', { session: member })).status, 404)
  assert.equal((await site.call('/admin/users', { method: 'POST', session: member, body: { email: 'x@example.com', plan: 'agency' } })).status, 404)

  const list = await (await site.call('/admin/users', { session: owner })).json()
  assert.ok(list.users.some((item) => item.email === 'member@example.com' && item.plan === 'starter'))
  assert.equal((await site.call('/admin/users', { method: 'POST', session: owner, body: { email: 'boss@example.com', plan: 'owner' } })).status, 400, 'nobody is made an owner here')
  const ownerRow = list.users.find((item) => item.email === OWNER)
  assert.equal((await site.call(`/admin/users/${ownerRow.id}`, { method: 'PATCH', session: owner, body: { disabled: true } })).status, 403)

  assert.equal((await site.call(`/admin/users/${user.id}`, { method: 'PATCH', session: owner, body: { disabled: true } })).status, 200)
  assert.equal((await site.call('/account', { session: member })).status, 401, 'signed out at once')
  const sent = site.mailbox.length
  await site.call('/auth/request', { method: 'POST', body: { email: 'member@example.com' } })
  assert.equal(site.mailbox.length, sent, 'and sent no further links')
})

test('with sign-up open, a new address gets a trial', async () => {
  const open = await site.listen({ ...site.config, signupOpen: true })
  try {
    const answer = await fetch(`http://127.0.0.1:${open.address().port}/api/auth/request`, { method: 'POST', body: JSON.stringify({ email: 'walkin@example.com' }) })
    assert.equal(answer.status, 200)
    const user = await site.db.userByEmail('walkin@example.com')
    assert.equal(user.plan, 'trial')
    assert.ok(site.linkFor('walkin@example.com'))
  } finally {
    open.closeAllConnections()
    await new Promise((resolve) => open.close(resolve))
  }
})

test('the owner sees and deletes a customer\'s tours, and nobody else can', async () => {
  const user = await invite('client@example.com', 'studio')
  const client = await site.signIn('client@example.com')
  const tour = await (await publish(client, tourOf())).json()

  assert.equal((await site.call(`/admin/users/${user.id}/tours`, { session: client })).status, 404)
  assert.equal((await site.call(`/admin/tours/${tour.id}`, { method: 'DELETE', session: client })).status, 404)

  const listed = await (await site.call(`/admin/users/${user.id}/tours`, { session: owner })).json()
  assert.deepEqual(listed.tours.map((item) => item.id), [tour.id])
  assert.equal(listed.tours[0].url, tour.url)
  assert.equal((await site.call('/admin/users/00000000-0000-0000-0000-000000000000/tours', { session: owner })).status, 404)

  assert.equal((await site.call(`/admin/tours/${tour.id}`, { method: 'DELETE', session: owner })).status, 200)
  assert.equal((await fetch(tour.url)).status, 404, 'the tour is gone for visitors')
  assert.deepEqual((await (await site.call('/tours', { session: client })).json()).tours, [])
  assert.equal((await (await site.call('/account', { session: client })).json()).account.tours, 0, 'and no longer counts against their plan')
})

test('an invitation email explains how to sign in, and carries no link that signs anyone in', async () => {
  const before = site.mailbox.length
  const quiet = await (await site.call('/admin/users', { method: 'POST', session: owner, body: { email: 'quiet@example.com', plan: 'starter' } })).json()
  assert.equal(quiet.emailed, false)
  assert.equal(site.mailbox.length, before)

  const answer = await (await site.call('/admin/users', { method: 'POST', session: owner, body: { email: 'invited@example.com', plan: 'trial', sendEmail: true } })).json()
  assert.equal(answer.emailed, true)
  const message = site.mailbox.at(-1)
  assert.equal(message.to, 'invited@example.com')
  assert.match(message.text, /one hosted tour, up to 5 scenes, for 14 days/)
  assert.ok(!message.text.includes('#signin=') && !message.html.includes('#signin='))
})

test('a sign-in link asked for from the admin page opens the admin page', async () => {
  // Any account may ask; what the admin page then shows is up to the server.
  await invite('viaadmin@example.com', 'starter')
  await site.call('/auth/request', { method: 'POST', body: { email: 'viaadmin@example.com', page: 'admin' } })
  assert.match(site.mailbox.at(-1).text, /http:\/\/localhost:5173\/admin\/#signin=/)
  await invite('elsewhere@example.com', 'starter')
  await site.call('/auth/request', { method: 'POST', body: { email: 'elsewhere@example.com', page: 'https://evil.example/' } })
  assert.match(site.mailbox.at(-1).text, /http:\/\/localhost:5173\/app\/#signin=/, 'any other value is ignored')
})
