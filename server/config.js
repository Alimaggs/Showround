// Settings for the publishing server, all from the environment so that no
// secret is ever written into the repository. See server/README.md for what
// each one is and where to set it on Sevalla.

import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

const list = (value) => String(value || '').split(',').map((item) => item.trim().replace(/\/+$/, '')).filter(Boolean)
const megabytes = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback) * 1024 * 1024

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const config = {
    production,
    port: Number(env.PORT) || 8787,

    // Where accounts are kept: a Postgres address. Outside production it may
    // be left out, and a database for development is started alongside.
    databaseUrl: env.DATABASE_URL || '',

    // Whose account is the owner's: it has no limits and can add other
    // people's accounts. Made when the server starts.
    ownerEmail: String(env.OWNER_EMAIL || '').trim().toLowerCase(),

    // Off: only people the owner has added can sign in. On: anyone who asks
    // for a sign-in link gets an account on the free trial.
    signupOpen: env.SIGNUP_OPEN === '1',

    // Sign-in links are sent through Mailgun. Without a key, which only
    // development allows, they are printed where the server was started.
    mail: {
      apiKey: env.MAILGUN_API_KEY || '',
      domain: env.MAILGUN_DOMAIN || '',
      region: env.MAILGUN_REGION === 'eu' ? 'eu' : 'us',
      from: env.MAIL_FROM || (env.MAILGUN_DOMAIN ? `Showround <signin@${env.MAILGUN_DOMAIN}>` : ''),
    },

    // Where the editor runs. Only these origins may call the API from a browser.
    allowedOrigins: list(env.ALLOWED_ORIGINS || (production ? '' : 'http://localhost:5173')),

    // The address visitors see in a tour link, when it differs from the address
    // the request arrived on. For example https://tours.showround.app
    toursOrigin: list(env.TOURS_ORIGIN)[0] || '',

    // When set, the API answers only on this host and tours only on the host of
    // TOURS_ORIGIN, so that a tour page can never share an origin with the API.
    apiHost: String(env.API_HOST || '').toLowerCase(),

    // True behind Sevalla's proxy, where the visitor's address arrives in a header.
    trustProxy: env.TRUST_PROXY === '1' || production,

    storage: env.S3_BUCKET
      ? {
          kind: 's3',
          bucket: env.S3_BUCKET,
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION || 'auto',
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          forcePathStyle: env.S3_FORCE_PATH_STYLE === '1',
        }
      : { kind: 'local', directory: env.DATA_DIR || path.join(here, '.data') },

    // Taking payment. Left out, there are no subscriptions and accounts are
    // put on plans by hand. The three prices are the ids (price_...) of the
    // monthly prices made in Stripe for each plan.
    stripe: {
      secretKey: env.STRIPE_SECRET_KEY || '',
      webhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
      prices: { starter: env.STRIPE_PRICE_STARTER || '', studio: env.STRIPE_PRICE_STUDIO || '', agency: env.STRIPE_PRICE_AGENCY || '' },
      // The id (bpc_...) of the customer portal configuration made for
      // Showround, so its billing page offers only Showround's plans.
      portalConfig: env.STRIPE_PORTAL_CONFIG || '',
      // Stripe Tax works out and adds VAT. STRIPE_TAX=0 turns that off.
      tax: env.STRIPE_TAX !== '0',
      // Only ever anything else in tests, which stand in for Stripe.
      apiBase: (!production && env.STRIPE_API_BASE) || 'https://api.stripe.com',
    },

    // The editor's address, which a sign-in link opens. By default the app
    // page of the first allowed origin.
    editorUrl: '',
    // The owner's admin page, beside the editor.
    adminUrl: '',

    limits: {
      manifestBytes: 512 * 1024,
      photoBytes: megabytes(env.MAX_PHOTO_MB, 40),
      scenes: Number(env.MAX_SCENES) || 150,
      photoPixels: 16384,
      // Sign-in links one address may ask for in an hour.
      linkRequests: 10,
    },
  }

  config.editorUrl = String(env.EDITOR_URL || '').trim() || (config.allowedOrigins[0] ? `${config.allowedOrigins[0]}/app/` : '')

  config.adminUrl = config.editorUrl.replace(/app\/?$/, '') + 'admin/'

  const problems = []
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.ownerEmail)) problems.push('OWNER_EMAIL must be the email address of the owner')
  if (!config.editorUrl) problems.push('ALLOWED_ORIGINS or EDITOR_URL must say where the editor is')
  if (production && !config.databaseUrl) problems.push('DATABASE_URL must be set')
  if (production && (!config.mail.apiKey || !config.mail.domain)) problems.push('MAILGUN_API_KEY and MAILGUN_DOMAIN must be set')
  if (config.stripe.secretKey) {
    if (!config.stripe.webhookSecret) problems.push('STRIPE_WEBHOOK_SECRET must be set when STRIPE_SECRET_KEY is')
    for (const plan of ['starter', 'studio', 'agency']) {
      if (!/^price_/.test(config.stripe.prices[plan])) problems.push(`STRIPE_PRICE_${plan.toUpperCase()} must be the id of that plan's price in Stripe`)
    }
    if (production && !/^bpc_/.test(config.stripe.portalConfig)) problems.push('STRIPE_PORTAL_CONFIG must be the id of Showround\'s own customer portal configuration')
    if (production && !/^(sk|rk)_live_/.test(config.stripe.secretKey) && env.STRIPE_TEST_MODE !== '1') problems.push('STRIPE_SECRET_KEY is not a live key. Set STRIPE_TEST_MODE=1 to run production on test payments on purpose')
  }
  if (production && !config.editorUrl.startsWith('https://')) problems.push('The editor address must start with https://')
  if (production && !config.allowedOrigins.length) problems.push('ALLOWED_ORIGINS must list the address of the editor')
  if (production && config.storage.kind !== 's3') problems.push('S3_BUCKET and the other S3 settings must be set')
  if (config.storage.kind === 's3') {
    for (const key of ['endpoint', 'accessKeyId', 'secretAccessKey']) {
      if (!config.storage[key]) problems.push(`S3 setting missing: ${key}`)
    }
  }
  return { config, problems }
}
