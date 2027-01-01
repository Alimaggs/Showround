// Accounts: who may publish, how they sign in, and what their plan allows.
//
// Signing in has no password. A person asks for a link, the link is emailed
// to them, and opening it in the editor exchanges it for a session:
//
//   the link     a random token, good once and for 20 minutes
//   the session  a random token the editor keeps and sends with each request,
//                good for 30 days
//
// Only the SHA-256 of either is stored (see db.js). Asking for a link always
// gets the same answer, whether or not the address has an account, so the
// form cannot be used to find out who is a customer.

import crypto from 'node:crypto'
import { Refused } from './manifest.js'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
const LINK_LIFE = 20 * MINUTE
const SESSION_LIFE = 30 * DAY
const TRIAL_DAYS = 14

// What each plan allows. tours is how many can be live at once; scenes is the
// most in one tour (null for the server's own limit); plainBranding is
// whether the Showround logo can be swapped for the plain credit line.
export const PLANS = {
  owner: { label: 'Owner', tours: Infinity, scenes: null, plainBranding: true },
  trial: { label: 'Free trial', tours: 1, scenes: 5, plainBranding: false },
  // price is pounds a month, before VAT. It is what the editor shows; what is
  // charged is the Stripe price named in STRIPE_PRICE_STARTER and so on, which
  // must be set to match.
  starter: { label: 'Starter', tours: 3, scenes: null, plainBranding: false, price: 15 },
  studio: { label: 'Studio', tours: 15, scenes: null, plainBranding: true, price: 29 },
  agency: { label: 'Agency', tours: 50, scenes: null, plainBranding: true, price: 59 },
}

// The plans one person can put another on. Nobody is made an owner from the
// editor: that comes from OWNER_EMAIL alone.
export const GIVEN_PLANS = ['trial', 'starter', 'studio', 'agency']

export const planOf = (user) => PLANS[user?.plan] || PLANS.trial

const hashOf = (token) => crypto.createHash('sha256').update(token).digest('hex')
const newToken = () => crypto.randomBytes(32).toString('base64url')

export function emailFrom(value) {
  const email = String(value ?? '').trim().toLowerCase()
  return email.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z0-9-]{2,}$/.test(email) ? email : null
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

export function createAccounts({ db, mail, config, log = console }) {
  // Counted in memory, per address the request came from. Enough to slow a
  // script down; the per-account limit below is kept in the database.
  const attempts = new Map()
  function limit(kind, address, most, within) {
    const key = `${kind}:${address}`
    const now = Date.now()
    const record = attempts.get(key)
    const current = record && record.until > now ? record : { count: 0, until: now + within }
    current.count += 1
    attempts.set(key, current)
    if (attempts.size > 20000) attempts.delete(attempts.keys().next().value)
    if (current.count > most) throw new Refused('Too many attempts. Wait a few minutes and try again.', 429)
  }

  const trialEnd = () => new Date(Date.now() + TRIAL_DAYS * DAY)

  async function sendLink(user, page) {
    const token = newToken()
    await db.addLoginLink(hashOf(token), user.id, new Date(Date.now() + LINK_LIFE))
    // After the #, so the token is never sent to the server that serves the
    // editor and never appears in its logs. The editor reads it and hands it
    // straight to this server.
    // The admin page is the only other place a link may open. The choice is
    // one of two fixed addresses, never one the request supplies.
    const link = `${page === 'admin' ? config.adminUrl : config.editorUrl}#signin=${token}`
    await mail.send({
      to: user.email,
      subject: 'Your Showround sign-in link',
      text: `Open this link to sign in to Showround:\n\n${link}\n\nIt works once, and for 20 minutes. If you did not ask for it, you can ignore this email: nobody can sign in without it.\n`,
      html: `<p>Open this link to sign in to Showround:</p><p><a href="${escapeHtml(link)}">Sign in to Showround</a></p><p>It works once, and for 20 minutes. If you did not ask for it, you can ignore this email: nobody can sign in without it.</p>`,
    })
  }

  return {
    // Makes sure the owner's account exists and is the only owner.
    async ready() {
      const owner = await db.ensureUser(config.ownerEmail, 'owner')
      if (owner.plan !== 'owner') await db.setPlan(owner.id, 'owner')
      for (const user of await db.listUsers()) {
        if (user.plan === 'owner' && user.email !== config.ownerEmail) await db.setPlan(user.id, 'agency')
      }
      await db.clearExpired()
    },

    async requestLink(value, address, page) {
      limit('link', address, config.limits.linkRequests, 60 * MINUTE)
      const email = emailFrom(value)
      if (!email) throw new Refused('Enter the email address of your Showround account.')

      let user = await db.userByEmail(email)
      if (!user && config.signupOpen) user = await db.ensureUser(email, 'trial', trialEnd())
      // No account, or one that has been switched off: nothing is sent, and
      // the answer is the same as when something is.
      if (!user || user.disabled) return
      if (await db.recentLoginLinks(user.id, new Date(Date.now() - 60 * MINUTE)) >= 5) return
      try {
        await sendLink(user, page)
      } catch (error) {
        log.error(error)
        throw new Refused('The sign-in email could not be sent just now. Try again in a few minutes.', 502)
      }
    },

    async signIn(token, address) {
      limit('signin', address, 20, 10 * MINUTE)
      const userId = typeof token === 'string' && token.length < 200 ? await db.useLoginLink(hashOf(token)) : null
      let user = userId && await db.userById(userId)
      if (!user || user.disabled) throw new Refused('That sign-in link has been used or has run out. Ask for a new one.', 401)
      // A trial someone was invited to starts when they first sign in.
      if (user.plan === 'trial' && !user.trialEndsAt) user = await db.setPlan(user.id, 'trial', trialEnd())
      const session = newToken()
      await db.addSession(hashOf(session), user.id, new Date(Date.now() + SESSION_LIFE))
      return { session, user }
    },

    // The account a request is made with, or a refusal.
    async userFor(request) {
      const header = String(request.headers.authorization || '')
      const token = header.startsWith('Bearer ') ? header.slice(7) : ''
      const user = token && token.length < 200 ? await db.sessionUser(hashOf(token)) : null
      if (!user) throw new Refused('Sign in to do that.', 401)
      return user
    },

    async signOut(request) {
      const header = String(request.headers.authorization || '')
      if (header.startsWith('Bearer ')) await db.endSession(hashOf(header.slice(7)))
    },

    // Adds an account, by the owner. With sendEmail the person is sent a note
    // saying how to sign in. It carries no sign-in link: they ask for one
    // themselves, so a forwarded or intercepted invitation signs nobody in.
    // The account is made even if the note cannot be sent.
    async invite(value, plan, sendEmail = false) {
      const email = emailFrom(value)
      if (!email) throw new Refused('That is not an email address.')
      if (!GIVEN_PLANS.includes(plan)) throw new Refused('Choose a plan for the account.')
      if (await db.userByEmail(email)) throw new Refused('That address already has an account.', 409)
      const user = await db.ensureUser(email, plan, null)
      if (!sendEmail) return { user, emailed: false }
      const allowance = PLANS[plan]
      const what = `${allowance.label}: ${allowance.tours === 1 ? 'one hosted tour' : `${allowance.tours} hosted tours`}${allowance.scenes ? `, up to ${allowance.scenes} scenes` : ''}${plan === 'trial' ? `, for ${TRIAL_DAYS} days from when you first sign in` : ''}.`
      const steps = ['Open the editor and build your tour from 360° photos.', 'Click Publish and enter this email address.', 'Open the sign-in link you are emailed. There is no password.']
      try {
        await mail.send({
          to: email,
          subject: 'Your Showround account is ready',
          text: `You have a Showround account for hosting 360° tours.\n\n${what}\n\n${steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}\n\n${config.editorUrl}\n`,
          html: `<p>You have a Showround account for hosting 360° tours.</p><p>${escapeHtml(what)}</p><ol>${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol><p><a href="${escapeHtml(config.editorUrl)}">Open the Showround editor</a></p>`,
        })
        return { user, emailed: true }
      } catch (error) {
        log.error(error)
        return { user, emailed: false, emailProblem: 'The account was added, but the invitation email could not be sent.' }
      }
    },

    async change(id, { plan, disabled }) {
      const user = typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? await db.userById(id) : null
      if (!user) throw new Refused('That account could not be found.', 404)
      if (user.plan === 'owner') throw new Refused('The owner account cannot be changed here.', 403)
      let changed = user
      if (plan !== undefined) {
        if (!GIVEN_PLANS.includes(plan)) throw new Refused('Choose a plan for the account.')
        // A trial that had already run out is given afresh, and a plan set
        // by hand brings an account that had lapsed back.
        const ended = user.trialEndsAt && new Date(user.trialEndsAt) < new Date()
        changed = await db.setPlan(user.id, plan, plan === 'trial' ? (ended || !user.trialEndsAt ? trialEnd() : user.trialEndsAt) : null)
        changed = await db.updateBilling(user.id, { lapsedAt: null, lapseNotice: null, pastDueSince: null })
      }
      if (disabled !== undefined) changed = await db.setDisabled(user.id, disabled === true)
      return changed
    },
  }
}
