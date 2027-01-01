// Paying for a plan, through Stripe, and what happens when paying stops.
//
// Showround never sees a card. A person is sent to Stripe's own checkout page
// to subscribe and to Stripe's billing page to change or cancel, and Stripe
// tells this server what happened (a "webhook"). Every such message is
// checked against a secret only Stripe and this server hold, and what it
// says is never taken on trust: the subscription is read back from Stripe
// before anything is changed.
//
// When an account stops being paid for:
//
//   payment fails      tours stay up while Stripe retries, for up to 14 days
//   cancelled / ended  tours go offline (they "lapse") but are kept
//   a free trial ends  the same, from the day the trial ended
//   90 days lapsed     tours are deleted, with an email a week before and
//                      another the day before
//
// Subscribing again at any point before then brings the tours straight back.
// An account the owner put on a plan by hand has no subscription and never
// lapses.

import crypto from 'node:crypto'
import { PLANS } from './accounts.js'
import { Refused } from './manifest.js'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
export const GRACE_DAYS = 14
export const DELETE_DAYS = 90
export const PAID_PLANS = ['starter', 'studio', 'agency']

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
const longDate = (date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

// What the editor and the landing page are told about each plan.
export const planList = () => ['trial', ...PAID_PLANS].map((key) => ({
  key,
  label: PLANS[key].label,
  tours: PLANS[key].tours,
  scenes: PLANS[key].scenes,
  plainBranding: PLANS[key].plainBranding,
  price: PLANS[key].price ?? 0,
}))

export function createBilling({ db, mail, config, removeToursOf, log = console }) {
  const stripe = config.stripe
  const enabled = Boolean(stripe.secretKey)

  // One call to Stripe's API. Values are sent as a form, which is what it
  // takes; nested names are written out in full by the caller.
  async function api(method, path, params) {
    const response = await fetch(`${stripe.apiBase}${path}`, {
      method,
      headers: { Authorization: `Bearer ${stripe.secretKey}`, ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      body: params ? new URLSearchParams(params) : undefined,
      signal: AbortSignal.timeout(20000),
    })
    const answer = await response.json().catch(() => null)
    if (!response.ok) throw new Error(`Stripe answered ${response.status} to ${method} ${path}: ${answer?.error?.message || 'no message'}`)
    return answer
  }

  const planForPrice = (priceId) => PAID_PLANS.find((key) => stripe.prices[key] && stripe.prices[key] === priceId) || null

  async function send(user, subject, paragraphs) {
    try {
      await mail.send({
        to: user.email,
        subject,
        text: `${paragraphs.join('\n\n')}\n\n${config.editorUrl}\n`,
        html: `${paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}<p><a href="${escapeHtml(config.editorUrl)}">Open Showround</a></p>`,
      })
      return true
    } catch (error) {
      log.error(error)
      return false
    }
  }

  const deletesOn = (user) => new Date(new Date(user.lapsedAt).getTime() + DELETE_DAYS * DAY)

  // Takes an account's tours offline. when is the moment it stopped being
  // paid for, which for a trial is the day the trial ended.
  async function lapse(user, when, reason) {
    if (user.lapsedAt) return user
    const lapsed = await db.updateBilling(user.id, {
      lapsedAt: when,
      lapseNotice: null,
      pastDueSince: null,
      ...(user.billingStatus ? { billingStatus: 'canceled' } : {}),
    })
    const tours = await db.countTours(user.id)
    const what = reason === 'trial' ? 'Your Showround free trial has ended.'
      : reason === 'unpaid' ? 'We could not take payment for your Showround plan, so it has ended.'
        : 'Your Showround plan has ended.'
    await send(lapsed, reason === 'trial' ? 'Your Showround trial has ended' : 'Your Showround plan has ended', [
      what,
      tours ? `Your published ${tours === 1 ? 'tour is' : 'tours are'} now offline, and links to ${tours === 1 ? 'it' : 'them'} will not open. Nothing has been deleted.`
        : 'You have no published tours, so nothing has changed for your visitors.',
      tours ? `Subscribe before ${longDate(deletesOn(lapsed))} and ${tours === 1 ? 'it comes' : 'they come'} straight back at the same ${tours === 1 ? 'link' : 'links'}. After that date ${tours === 1 ? 'it' : 'they'} will be deleted.`
        : 'Subscribe at any time to host tours again. Open Publish in the editor to choose a plan.',
    ])
    return lapsed
  }

  // Brings an account in line with what Stripe says of its subscription.
  async function apply(user, subscription) {
    const item = subscription.items?.data?.[0]
    const status = subscription.status
    // The Stripe account sells other products too. A subscription that is
    // not for one of Showround's three prices is none of this server's
    // business, whatever it says and whoever it belongs to.
    if (!planForPrice(item?.price?.id)) return user
    // A different, older subscription ending does not end the current one.
    const current = !user.stripeSubscriptionId || user.stripeSubscriptionId === subscription.id

    if (status === 'active' || status === 'trialing') {
      const plan = planForPrice(item?.price?.id)
      const periodEnd = subscription.current_period_end ?? item?.current_period_end
      return db.updateBilling(user.id, {
        plan,
        billingStatus: 'active',
        stripeSubscriptionId: subscription.id,
        paidUntil: periodEnd ? new Date(periodEnd * 1000) : null,
        pastDueSince: null,
        lapsedAt: null,
        lapseNotice: null,
      })
    }
    if (!current) return user
    if (status === 'past_due' || status === 'unpaid') {
      return db.updateBilling(user.id, { billingStatus: 'past_due', stripeSubscriptionId: subscription.id, pastDueSince: user.pastDueSince || new Date() })
    }
    if (status === 'canceled' || status === 'incomplete_expired') {
      // One that never got as far as a first payment changes nothing.
      if (status === 'incomplete_expired' && !user.billingStatus) return user
      const ended = await db.updateBilling(user.id, { billingStatus: 'canceled' })
      return lapse(ended, new Date(), user.billingStatus === 'past_due' ? 'unpaid' : 'ended')
    }
    return user
  }

  // Whether a message really came from Stripe: its header carries the time
  // and an HMAC of the time and the body, made with the shared secret.
  function genuine(body, header) {
    const parts = String(header || '').split(',').map((part) => part.trim().split('='))
    const time = parts.find(([name]) => name === 't')?.[1]
    const given = parts.filter(([name]) => name === 'v1').map(([, value]) => value)
    if (!time || !/^\d+$/.test(time) || !given.length) return false
    if (Math.abs(Date.now() - Number(time) * 1000) > 5 * MINUTE) return false
    const expected = crypto.createHmac('sha256', stripe.webhookSecret).update(`${time}.`).update(body).digest()
    return given.some((value) => {
      const candidate = Buffer.from(value, 'hex')
      return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected)
    })
  }

  return {
    enabled,

    // What the editor shows about an account's billing.
    stateOf(user) {
      return {
        enabled,
        status: user.billingStatus,
        paidUntil: user.paidUntil,
        pastDue: user.billingStatus === 'past_due',
        lapsed: Boolean(user.lapsedAt),
        deletesOn: user.lapsedAt ? deletesOn(user).toISOString() : null,
        canManage: enabled && Boolean(user.stripeCustomerId),
      }
    },

    // The address of Stripe's checkout page for a plan.
    async checkout(user, plan) {
      if (!enabled) throw new Refused('Subscriptions are not set up yet.', 503)
      if (user.plan === 'owner') throw new Refused('The owner account does not need a plan.', 400)
      if (!PAID_PLANS.includes(plan) || !stripe.prices[plan]) throw new Refused('Choose a plan.')
      if (user.billingStatus === 'active' || user.billingStatus === 'past_due') {
        throw new Refused('You already have a subscription. Use Manage billing to change or cancel it.', 409)
      }
      const session = await api('POST', '/v1/checkout/sessions', {
        mode: 'subscription',
        'line_items[0][price]': stripe.prices[plan],
        'line_items[0][quantity]': '1',
        client_reference_id: user.id,
        // Marks the checkout and the subscription as Showround's, in the
        // Stripe dashboard and in what Stripe sends back.
        'metadata[app]': 'showround',
        'subscription_data[metadata][app]': 'showround',
        'subscription_data[metadata][plan]': plan,
        success_url: `${config.editorUrl}?billing=done`,
        cancel_url: config.editorUrl,
        billing_address_collection: 'required',
        // Business customers can enter a VAT number for their invoice.
        'tax_id_collection[enabled]': 'true',
        ...(stripe.tax ? { 'automatic_tax[enabled]': 'true' } : {}),
        ...(user.stripeCustomerId
          ? { customer: user.stripeCustomerId, 'customer_update[address]': 'auto', 'customer_update[name]': 'auto' }
          : { customer_email: user.email }),
      })
      if (!String(session?.url || '').startsWith('https://') && config.production) throw new Error('Stripe gave no checkout address')
      return { url: session.url }
    },

    // The address of Stripe's page for changing plan, card or cancelling.
    async portal(user) {
      if (!enabled || !user.stripeCustomerId) throw new Refused('There is no subscription to manage.', 404)
      // Showround's own portal set-up, which offers its three plans and
      // nothing else the account sells.
      const session = await api('POST', '/v1/billing_portal/sessions', {
        customer: user.stripeCustomerId,
        return_url: config.editorUrl,
        ...(stripe.portalConfig ? { configuration: stripe.portalConfig } : {}),
      })
      return { url: session.url }
    },

    // A message from Stripe. Refused unless its signature is right.
    async webhook(body, signature) {
      if (!enabled || !stripe.webhookSecret) throw new Refused('Not found.', 404)
      if (!genuine(body, signature)) throw new Refused('That signature is not valid.', 400)
      let event
      try { event = JSON.parse(body.toString('utf8')) } catch { throw new Refused('That could not be read.', 400) }
      if (typeof event?.id !== 'string' || !(await db.firstSighting(event.id))) return

      try {
        const object = event.data?.object || {}
        if (event.type === 'checkout.session.completed') {
          // Checkouts for the account's other products arrive here too.
          if (object.metadata?.app !== 'showround') return
          const id = object.client_reference_id
          const user = typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? await db.userById(id) : null
          if (!user || typeof object.customer !== 'string') return
          const known = await db.updateBilling(user.id, { stripeCustomerId: object.customer })
          if (typeof object.subscription === 'string') {
            await apply(known, await api('GET', `/v1/subscriptions/${encodeURIComponent(object.subscription)}`))
          }
        } else if (/^customer\.subscription\.(created|updated|deleted|paused|resumed)$/.test(event.type)) {
          const user = typeof object.customer === 'string' ? await db.userByStripeCustomer(object.customer) : null
          if (!user || typeof object.id !== 'string') return
          await apply(user, await api('GET', `/v1/subscriptions/${encodeURIComponent(object.id)}`))
        }
      } catch (error) {
        // Forgotten, so that when Stripe sends it again it is tried again.
        await db.forgetEvent(event.id).catch(() => {})
        throw error
      }
    },

    // The slow clock: ends trials and unpaid plans, warns, and deletes. Run
    // when the server starts and every hour after. Safe to run at any time
    // and any number of times.
    async sweep(now = new Date()) {
      for (const listed of await db.listUsers()) {
        try {
          let user = listed
          if (user.plan === 'owner') continue
          if (!user.lapsedAt && user.plan === 'trial' && user.trialEndsAt && new Date(user.trialEndsAt) < now) {
            user = await lapse(user, new Date(user.trialEndsAt), 'trial')
          }
          if (!user.lapsedAt && user.billingStatus === 'past_due' && user.pastDueSince && now - new Date(user.pastDueSince) > GRACE_DAYS * DAY) {
            user = await lapse(user, now, 'unpaid')
          }
          if (!user.lapsedAt || user.lapseNotice === 'deleted') continue

          const end = deletesOn(user)
          const left = end - now
          const tours = await db.countTours(user.id)
          if (left <= 0) {
            await removeToursOf(user.id)
            await db.updateBilling(user.id, { lapseNotice: 'deleted' })
            if (tours) await send(user, 'Your Showround tours have been deleted', [`Your Showround plan ended ${DELETE_DAYS} days ago, so your published ${tours === 1 ? 'tour has' : 'tours have'} now been deleted.`, 'Tours in your editor and any backup files you kept are not affected. You can subscribe and publish them again at any time.'])
          } else if (!tours) {
            continue
          } else if (left <= DAY && user.lapseNotice !== 'day') {
            if (await send(user, 'Your Showround tours will be deleted tomorrow', [`Your published ${tours === 1 ? 'tour is' : 'tours are'} offline because your plan has ended, and will be deleted on ${longDate(end)}.`, 'Subscribe before then to keep them. They come straight back at the same links.'])) await db.updateBilling(user.id, { lapseNotice: 'day' })
          } else if (left <= 7 * DAY && !['week', 'day'].includes(user.lapseNotice)) {
            if (await send(user, 'Your Showround tours will be deleted in a week', [`Your published ${tours === 1 ? 'tour is' : 'tours are'} offline because your plan has ended, and will be deleted on ${longDate(end)}.`, 'Subscribe before then to keep them. They come straight back at the same links.'])) await db.updateBilling(user.id, { lapseNotice: 'week' })
          }
        } catch (error) {
          log.error(error)
        }
      }
    },
  }
}
