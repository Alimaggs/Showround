// Paying: checkout, what Stripe reports back, and what happens when paying
// stops. Stripe itself is stood in for by a small local server.

import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../config.js'
import { OWNER, startServer } from './helpers.mjs'

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
const photo = fs.readFileSync(path.join(root, 'demo/media/bedroom.jpg'))
const DAY = 24 * 60 * 60 * 1000
const SECRET = 'whsec_test'
const PRICES = { starter: 'price_starter', studio: 'price_studio', agency: 'price_agency' }

let site
let owner
let stripe
const asked = []
const subscriptions = new Map()

before(async () => {
  stripe = http.createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const params = Object.fromEntries(new URLSearchParams(body))
    asked.push({ method: request.method, path: request.url, params, key: request.headers.authorization })
    const answer = (status, value) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(value)) }
    if (request.url === '/v1/checkout/sessions') return answer(200, { id: 'cs_1', url: 'https://checkout.stripe.test/pay' })
    if (request.url === '/v1/billing_portal/sessions') return answer(200, { url: 'https://billing.stripe.test/manage' })
    const subscription = subscriptions.get(request.url.replace('/v1/subscriptions/', ''))
    return subscription ? answer(200, subscription) : answer(404, { error: { message: 'No such subscription' } })
  })
  await new Promise((resolve) => stripe.listen(0, '127.0.0.1', resolve))
  site = await startServer({
    STRIPE_SECRET_KEY: 'sk_test_123',
    STRIPE_WEBHOOK_SECRET: SECRET,
    STRIPE_PRICE_STARTER: PRICES.starter,
    STRIPE_PRICE_STUDIO: PRICES.studio,
    STRIPE_PRICE_AGENCY: PRICES.agency,
    STRIPE_PORTAL_CONFIG: 'bpc_showround',
    STRIPE_API_BASE: `http://127.0.0.1:${stripe.address().port}`,
    SIGNUP_OPEN: '1',
  })
  owner = await site.signIn(OWNER)
})

after(async () => {
  await site.stop()
  await new Promise((resolve) => stripe.close(resolve))
})

let eventNumber = 0
function hook(type, object, { secret = SECRET, time = Math.floor(Date.now() / 1000), id = `evt_${++eventNumber}` } = {}) {
  const body = JSON.stringify({ id, type, data: { object } })
  const signature = crypto.createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')
  return fetch(`${site.base}/webhooks/stripe`, { method: 'POST', body, headers: { 'Stripe-Signature': `t=${time},v1=${signature}` } })
}

const subscriptionOf = (id, customer, status, price, periodEnd = Math.floor(Date.now() / 1000) + 30 * 86400) => {
  const value = { id, customer, status, current_period_end: periodEnd, items: { data: [{ price: { id: price } }] } }
  subscriptions.set(id, value)
  return value
}

const account = async (session) => (await (await site.call('/account', { session })).json()).account
const idOf = async (email) => (await site.db.userByEmail(email)).id

// Signs an address up (a free trial) and subscribes it through the webhook.
async function subscriber(email, plan = 'studio') {
  const session = await site.signIn(email)
  const customer = `cus_${email.split('@')[0]}`
  const subscription = subscriptionOf(`sub_${email.split('@')[0]}`, customer, 'active', PRICES[plan])
  const done = await hook('checkout.session.completed', { client_reference_id: await idOf(email), customer, subscription: subscription.id, metadata: { app: 'showround' } })
  assert.equal(done.status, 200)
  return { session, customer, subscription }
}

async function publish(session) {
  const manifest = { name: 'Tour', scenes: [{ id: 's0', kind: 'photo', name: 'Scene', hotspots: [] }] }
  const started = await site.call('/tours', { method: 'POST', session, body: { manifest } })
  if (started.status !== 201) return { status: started.status, problem: (await started.json()).error }
  const upload = await started.json()
  for (const file of upload.files) await site.call(`/tours/${upload.tourId}/uploads/${upload.version}/${file.name}`, { method: 'PUT', session, body: photo })
  const finished = await site.call(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST', session })
  return { status: finished.status, id: upload.tourId }
}

const page = (id) => fetch(`${site.base}/t/${id}/`)
const mailTo = (email) => site.mailbox.filter((message) => message.to === email).map((message) => message.subject)
// The answer about which tours are live is remembered for a few seconds.
const settle = () => new Promise((resolve) => setTimeout(resolve, 5200))

test('anyone can read the plans, and checkout is for the signed in', async () => {
  const listed = await (await site.call('/plans')).json()
  assert.equal(listed.billing, true)
  assert.deepEqual(listed.plans.map((plan) => [plan.key, plan.price, plan.tours]), [['trial', 0, 1], ['starter', 15, 3], ['studio', 29, 15], ['agency', 59, 50]])
  assert.equal((await site.call('/billing/checkout', { method: 'POST', body: { plan: 'studio' } })).status, 401)
})

test('checkout asks Stripe for the chosen plan, marked as Showround\'s, with VAT worked out', async () => {
  const session = await site.signIn('buyer@example.com')
  assert.equal((await account(session)).plan, 'trial')
  assert.equal((await site.call('/billing/checkout', { method: 'POST', session, body: { plan: 'enterprise' } })).status, 400)
  assert.equal((await site.call('/billing/checkout', { method: 'POST', session: owner, body: { plan: 'studio' } })).status, 400)

  const answer = await site.call('/billing/checkout', { method: 'POST', session, body: { plan: 'studio' } })
  assert.equal(answer.status, 200)
  assert.deepEqual(await answer.json(), { url: 'https://checkout.stripe.test/pay' })
  const sent = asked.at(-1)
  assert.equal(sent.key, 'Bearer sk_test_123')
  assert.equal(sent.params.mode, 'subscription')
  assert.equal(sent.params['line_items[0][price]'], PRICES.studio)
  assert.equal(sent.params.client_reference_id, await idOf('buyer@example.com'))
  assert.equal(sent.params.customer_email, 'buyer@example.com')
  assert.equal(sent.params['metadata[app]'], 'showround')
  assert.equal(sent.params['subscription_data[metadata][app]'], 'showround')
  assert.equal(sent.params['automatic_tax[enabled]'], 'true')
  assert.equal(sent.params['tax_id_collection[enabled]'], 'true')
  // Asking is not paying: nothing changes until Stripe says so.
  assert.equal((await account(session)).plan, 'trial')
})

test('a message is believed only with the right signature, and only once', async () => {
  const session = await site.signIn('signed@example.com')
  const id = await idOf('signed@example.com')
  subscriptionOf('sub_signed', 'cus_signed', 'active', PRICES.agency)
  const object = { client_reference_id: id, customer: 'cus_signed', subscription: 'sub_signed', metadata: { app: 'showround' } }

  assert.equal((await hook('checkout.session.completed', object, { secret: 'whsec_wrong' })).status, 400)
  assert.equal((await hook('checkout.session.completed', object, { time: Math.floor(Date.now() / 1000) - 3600 })).status, 400)
  assert.equal((await fetch(`${site.base}/webhooks/stripe`, { method: 'POST', body: '{}' })).status, 400)
  assert.equal((await account(session)).plan, 'trial')

  assert.equal((await hook('checkout.session.completed', object, { id: 'evt_once' })).status, 200)
  const paid = await account(session)
  assert.equal(paid.plan, 'agency')
  assert.equal(paid.maxTours, 50)
  assert.equal(paid.trialEndsAt, null)
  assert.deepEqual([paid.billing.status, paid.billing.lapsed, paid.billing.canManage], ['active', false, true])

  // The same message again changes nothing, even if Stripe's answer has.
  const calls = asked.length
  subscriptionOf('sub_signed', 'cus_signed', 'active', PRICES.starter)
  assert.equal((await hook('checkout.session.completed', object, { id: 'evt_once' })).status, 200)
  assert.equal(asked.length, calls)
  assert.equal((await account(session)).plan, 'agency')
})

test('what the message says is checked with Stripe, not taken on trust', async () => {
  const session = await site.signIn('trust@example.com')
  // Signed correctly, but naming a subscription Stripe does not have.
  const answer = await hook('checkout.session.completed', { client_reference_id: await idOf('trust@example.com'), customer: 'cus_trust', subscription: 'sub_invented', metadata: { app: 'showround' } })
  assert.equal(answer.status, 500)
  assert.equal((await account(session)).plan, 'trial')
})

test('the account\'s other products are left alone', async () => {
  const { session, customer } = await subscriber('mixed@example.com', 'starter')
  assert.equal((await account(session)).plan, 'starter')

  // A checkout for something else, even one naming a Showround account.
  subscriptionOf('sub_other', customer, 'active', PRICES.agency)
  await hook('checkout.session.completed', { client_reference_id: await idOf('mixed@example.com'), customer, subscription: 'sub_other' })
  assert.equal((await account(session)).plan, 'starter')

  // Another product's subscription on the same customer, starting and ending.
  subscriptionOf('sub_clip', customer, 'active', 'price_another_product')
  await hook('customer.subscription.updated', { id: 'sub_clip', customer })
  assert.equal((await account(session)).plan, 'starter')
  subscriptionOf('sub_clip', customer, 'canceled', 'price_another_product')
  await hook('customer.subscription.deleted', { id: 'sub_clip', customer })
  const after = await account(session)
  assert.deepEqual([after.plan, after.billing.status, after.billing.lapsed], ['starter', 'active', false])

  // A customer this server has never heard of.
  assert.equal((await hook('customer.subscription.deleted', { id: 'sub_clip', customer: 'cus_stranger' })).status, 200)
})

test('changing plan in Stripe changes it here, and the billing page is Showround\'s own', async () => {
  const { session, customer, subscription } = await subscriber('mover@example.com', 'starter')
  subscriptionOf(subscription.id, customer, 'active', PRICES.agency)
  await hook('customer.subscription.updated', { id: subscription.id, customer })
  assert.equal((await account(session)).plan, 'agency')

  // Already subscribed, so a second checkout is refused.
  assert.equal((await site.call('/billing/checkout', { method: 'POST', session, body: { plan: 'studio' } })).status, 409)
  const portal = await site.call('/billing/portal', { method: 'POST', session })
  assert.deepEqual(await portal.json(), { url: 'https://billing.stripe.test/manage' })
  assert.deepEqual([asked.at(-1).params.customer, asked.at(-1).params.configuration], [customer, 'bpc_showround'])

  const nobody = await site.signIn('nobody@example.com')
  assert.equal((await site.call('/billing/portal', { method: 'POST', session: nobody })).status, 404)
})

test('a failed payment keeps tours up for 14 days, then takes them offline until paid', async () => {
  const email = 'late@example.com'
  const { session, customer, subscription } = await subscriber(email)
  const tour = await publish(session)
  assert.equal(tour.status, 200)
  assert.equal((await page(tour.id)).status, 200)

  subscriptionOf(subscription.id, customer, 'past_due', PRICES.studio)
  await hook('customer.subscription.updated', { id: subscription.id, customer })
  assert.equal((await account(session)).billing.pastDue, true)
  await site.sweep(new Date(Date.now() + 13 * DAY))
  await settle()
  assert.equal((await page(tour.id)).status, 200)
  assert.equal((await publish(session)).status, 200)

  await site.sweep(new Date(Date.now() + 15 * DAY))
  await settle()
  const offline = await page(tour.id)
  assert.equal(offline.status, 404)
  assert.match(await offline.text(), /not available at the moment/)
  assert.equal((await fetch(`${site.base}/t/${tour.id}/tour.json`)).status, 404)
  assert.equal((await fetch(`${site.base}/t/${tour.id}/media/s0.jpg`)).status, 404)
  const refused = await publish(session)
  assert.equal(refused.status, 402)
  assert.match(refused.problem, /plan has ended/)
  assert.equal((await account(session)).billing.lapsed, true)
  assert.deepEqual(mailTo(email).filter((subject) => /ended/.test(subject)), ['Your Showround plan has ended'])
  // Kept, not deleted.
  assert.equal((await site.db.toursOf(await idOf(email))).length, 2)

  // Paying again brings everything back at the same address.
  subscriptionOf(subscription.id, customer, 'active', PRICES.studio)
  await hook('customer.subscription.updated', { id: subscription.id, customer })
  await settle()
  assert.equal((await page(tour.id)).status, 200)
  assert.equal((await account(session)).billing.lapsed, false)
})

test('a cancelled plan goes offline, warns twice, and is deleted at 90 days', async () => {
  const email = 'gone@example.com'
  const { session, customer, subscription } = await subscriber(email)
  const tour = await publish(session)
  subscriptionOf(subscription.id, customer, 'canceled', PRICES.studio)
  await hook('customer.subscription.deleted', { id: subscription.id, customer })
  await settle()
  assert.equal((await page(tour.id)).status, 404)
  const state = (await account(session)).billing
  assert.equal(state.lapsed, true)
  assert.ok(Math.abs(new Date(state.deletesOn) - (Date.now() + 90 * DAY)) < 60000)

  const warnings = () => mailTo(email).filter((subject) => /deleted/.test(subject))
  await site.sweep(new Date(Date.now() + 60 * DAY))
  assert.deepEqual(warnings(), [])
  await site.sweep(new Date(Date.now() + 84 * DAY))
  await site.sweep(new Date(Date.now() + 85 * DAY))
  assert.deepEqual(warnings(), ['Your Showround tours will be deleted in a week'])
  await site.sweep(new Date(Date.now() + 89.5 * DAY))
  await site.sweep(new Date(Date.now() + 89.6 * DAY))
  assert.deepEqual(warnings(), ['Your Showround tours will be deleted in a week', 'Your Showround tours will be deleted tomorrow'])
  assert.equal((await site.db.toursOf(await idOf(email))).length, 1)

  await site.sweep(new Date(Date.now() + 91 * DAY))
  await site.sweep(new Date(Date.now() + 92 * DAY))
  assert.deepEqual(warnings().slice(2), ['Your Showround tours have been deleted'])
  assert.equal((await site.db.toursOf(await idOf(email))).length, 0)
  assert.equal(await site.storage.get(`tours/${tour.id}/meta.json`), null)
  // The account itself is still there, and can subscribe again.
  assert.equal((await account(session)).email, email)
})

test('a trial that ends goes offline, and accounts without a subscription never do', async () => {
  const trial = await site.signIn('trial@example.com')
  const tour = await publish(trial)
  assert.equal(tour.status, 200)
  const given = await site.call('/admin/users', { method: 'POST', session: owner, body: { email: 'given@example.com', plan: 'studio' } })
  assert.equal(given.status, 201)
  const byHand = await publish(await site.signIn('given@example.com'))
  const owners = await publish(owner)

  await site.sweep(new Date(Date.now() + 15 * DAY))
  await settle()
  assert.equal((await page(tour.id)).status, 404)
  assert.equal((await page(byHand.id)).status, 200)
  assert.equal((await page(owners.id)).status, 200)
  assert.deepEqual(mailTo('trial@example.com').filter((subject) => /trial/.test(subject)), ['Your Showround trial has ended'])
  assert.equal((await account(trial)).billing.lapsed, true)

  // The owner putting the account on a plan by hand brings it back.
  const id = await idOf('trial@example.com')
  assert.equal((await site.call(`/admin/users/${id}`, { method: 'PATCH', session: owner, body: { plan: 'starter' } })).status, 200)
  await settle()
  assert.equal((await page(tour.id)).status, 200)
})

test('production will not start with half of Stripe set up', () => {
  const base = { NODE_ENV: 'production', OWNER_EMAIL: OWNER, ALLOWED_ORIGINS: 'https://showround.app', TOURS_ORIGIN: 'https://tours.showround.app', DATABASE_URL: 'postgres://x', MAILGUN_API_KEY: 'k', MAILGUN_DOMAIN: 'm.example.com', S3_BUCKET: 'b', S3_ENDPOINT: 'https://s3.example.com', S3_ACCESS_KEY_ID: 'a', S3_SECRET_ACCESS_KEY: 's' }
  const full = { STRIPE_SECRET_KEY: 'sk_live_1', STRIPE_WEBHOOK_SECRET: 'whsec_1', STRIPE_PRICE_STARTER: 'price_1', STRIPE_PRICE_STUDIO: 'price_2', STRIPE_PRICE_AGENCY: 'price_3', STRIPE_PORTAL_CONFIG: 'bpc_1' }
  assert.deepEqual(loadConfig(base).problems, [])
  assert.deepEqual(loadConfig({ ...base, ...full }).problems, [])
  for (const missing of ['STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_STUDIO', 'STRIPE_PORTAL_CONFIG']) {
    const problems = loadConfig({ ...base, ...full, [missing]: '' }).problems
    assert.ok(problems.some((problem) => problem.includes(missing)), missing)
  }
  // A restricted live key is as good as a full one, and safer.
  assert.deepEqual(loadConfig({ ...base, ...full, STRIPE_SECRET_KEY: 'rk_live_1' }).problems, [])
  assert.ok(loadConfig({ ...base, ...full, STRIPE_SECRET_KEY: 'sk_test_1' }).problems.length)
  assert.ok(loadConfig({ ...base, ...full, STRIPE_SECRET_KEY: 'rk_test_1' }).problems.length)
  assert.deepEqual(loadConfig({ ...base, ...full, STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_TEST_MODE: '1' }).problems, [])
  // Nothing but Stripe's own address is ever called in production.
  assert.equal(loadConfig({ ...base, ...full, STRIPE_API_BASE: 'http://elsewhere.example' }).config.stripe.apiBase, 'https://api.stripe.com')
})
