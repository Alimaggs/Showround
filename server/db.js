// The database: who has an account, how they sign in, and which tours are
// theirs. The tours themselves (photos, tour.json) stay in the bucket.
//
// Nothing secret is stored readable. A sign-in link and a session are each a
// long random token, and only its SHA-256 is kept, so a copy of the database
// cannot be used to sign in as anyone.
//
// Every query passes its values separately from its SQL ($1, $2, ...), never
// by building a string.

import pg from 'pg'

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL UNIQUE,
    plan          text NOT NULL DEFAULT 'trial',
    trial_ends_at timestamptz,
    disabled      boolean NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_seen_at  timestamptz
  );

  CREATE TABLE IF NOT EXISTS login_links (
    token_hash  text PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  timestamptz NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS login_links_user ON login_links (user_id, created_at);

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash  text PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  timestamptz NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

  CREATE TABLE IF NOT EXISTS tours (
    id          text PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(id),
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS tours_user ON tours (user_id);

  -- Paying. billing_status is what Stripe last said of the subscription
  -- ('active', 'past_due' or 'canceled'); empty for an account with none,
  -- such as one the owner put on a plan by hand. lapsed_at is when the
  -- account stopped being paid for or its trial ran out: from then its tours
  -- are offline, and later deleted (see billing.js).
  ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id text;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_status text;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS paid_until timestamptz;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS past_due_since timestamptz;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS lapsed_at timestamptz;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS lapse_notice text;
  CREATE UNIQUE INDEX IF NOT EXISTS users_stripe_customer ON users (stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;

  -- Events Stripe has sent, so that one delivered twice is applied once.
  CREATE TABLE IF NOT EXISTS stripe_events (
    id          text PRIMARY KEY,
    received_at timestamptz NOT NULL DEFAULT now()
  );
`

const iso = (value) => (value ? value.toISOString() : null)

// The columns updateBilling may set, and no others.
const BILLING_COLUMNS = {
  plan: 'plan',
  stripeCustomerId: 'stripe_customer_id',
  stripeSubscriptionId: 'stripe_subscription_id',
  billingStatus: 'billing_status',
  paidUntil: 'paid_until',
  pastDueSince: 'past_due_since',
  lapsedAt: 'lapsed_at',
  lapseNotice: 'lapse_notice',
}

const userOf = (row) => row && {
  id: row.id,
  email: row.email,
  plan: row.plan,
  trialEndsAt: row.trial_ends_at ? row.trial_ends_at.toISOString() : null,
  disabled: row.disabled,
  createdAt: row.created_at.toISOString(),
  lastSeenAt: row.last_seen_at ? row.last_seen_at.toISOString() : null,
  stripeCustomerId: row.stripe_customer_id || null,
  stripeSubscriptionId: row.stripe_subscription_id || null,
  billingStatus: row.billing_status || null,
  paidUntil: iso(row.paid_until),
  pastDueSince: iso(row.past_due_since),
  lapsedAt: iso(row.lapsed_at),
  lapseNotice: row.lapse_notice || null,
}

export async function openDatabase(connectionString, { ssl = false } = {}) {
  // Sevalla reaches its databases over a private network without TLS; an
  // address outside it asks for TLS in the connection string.
  const pool = new pg.Pool({ connectionString, max: 5, ...(ssl ? { ssl: { rejectUnauthorized: true } } : {}) })
  const query = (text, values) => pool.query(text, values)
  const one = async (text, values) => (await query(text, values)).rows[0] || null

  return {
    async ready() { await query(SCHEMA) },
    close: () => pool.end(),

    // ---- people ----

    userByEmail: async (email) => userOf(await one('SELECT * FROM users WHERE email = $1', [email])),
    userById: async (id) => userOf(await one('SELECT * FROM users WHERE id = $1', [id])),

    // Creates the account if there is none. An existing account is returned
    // as it is: inviting someone twice does not change their plan.
    async ensureUser(email, plan, trialEndsAt = null) {
      await query('INSERT INTO users (email, plan, trial_ends_at) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING', [email, plan, trialEndsAt])
      return userOf(await one('SELECT * FROM users WHERE email = $1', [email]))
    },

    async setPlan(id, plan, trialEndsAt = null) {
      return userOf(await one('UPDATE users SET plan = $2, trial_ends_at = $3 WHERE id = $1 RETURNING *', [id, plan, trialEndsAt]))
    },

    // ---- paying ----

    userByStripeCustomer: async (customerId) => userOf(await one('SELECT * FROM users WHERE stripe_customer_id = $1', [customerId])),

    // Sets the named billing fields. The column names come from the list
    // above, never from the caller.
    async updateBilling(id, fields) {
      const names = Object.keys(fields).filter((name) => BILLING_COLUMNS[name])
      if (!names.length) return userOf(await one('SELECT * FROM users WHERE id = $1', [id]))
      const sets = names.map((name, index) => `${BILLING_COLUMNS[name]} = $${index + 2}`).join(', ')
      return userOf(await one(`UPDATE users SET ${sets} WHERE id = $1 RETURNING *`, [id, ...names.map((name) => fields[name])]))
    },

    // True the first time an event is seen, false if it has been seen before.
    async firstSighting(eventId) {
      return (await query('INSERT INTO stripe_events (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [eventId])).rowCount === 1
    },

    forgetEvent: (eventId) => query('DELETE FROM stripe_events WHERE id = $1', [eventId]),

    // Whether a tour's owner has lapsed, in which case it is offline.
    async tourOffline(tourId) {
      return Boolean(await one('SELECT 1 FROM tours JOIN users ON users.id = tours.user_id WHERE tours.id = $1 AND users.lapsed_at IS NOT NULL', [tourId]))
    },

    // Disabling an account signs it out everywhere at once.
    async setDisabled(id, disabled) {
      if (disabled) {
        await query('DELETE FROM sessions WHERE user_id = $1', [id])
        await query('DELETE FROM login_links WHERE user_id = $1', [id])
      }
      return userOf(await one('UPDATE users SET disabled = $2 WHERE id = $1 RETURNING *', [id, disabled]))
    },

    async listUsers() {
      const { rows } = await query(`
        SELECT users.*, (SELECT count(*) FROM tours WHERE tours.user_id = users.id)::int AS tour_count
        FROM users ORDER BY users.created_at`)
      return rows.map((row) => ({ ...userOf(row), tours: row.tour_count }))
    },

    // ---- sign-in links ----

    async addLoginLink(tokenHash, userId, expiresAt) {
      await query('INSERT INTO login_links (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt])
    },

    async recentLoginLinks(userId, since) {
      return (await one('SELECT count(*)::int AS count FROM login_links WHERE user_id = $1 AND created_at > $2', [userId, since])).count
    },

    // Takes the link out as it is read, in one statement, so a link can be
    // used once even if two requests arrive with it together.
    async useLoginLink(tokenHash) {
      const row = await one('DELETE FROM login_links WHERE token_hash = $1 RETURNING user_id, expires_at', [tokenHash])
      return row && row.expires_at > new Date() ? row.user_id : null
    },

    // ---- sessions ----

    async addSession(tokenHash, userId, expiresAt) {
      await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt])
      await query('UPDATE users SET last_seen_at = now() WHERE id = $1', [userId])
    },

    async sessionUser(tokenHash) {
      return userOf(await one(`
        SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = $1 AND sessions.expires_at > now() AND NOT users.disabled`, [tokenHash]))
    },

    endSession: (tokenHash) => query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]),

    async clearExpired() {
      await query("DELETE FROM stripe_events WHERE received_at < now() - interval '60 days'")
      await query('DELETE FROM sessions WHERE expires_at < now()')
      await query("DELETE FROM login_links WHERE expires_at < now() - interval '1 day'")
    },

    // ---- whose tour is whose ----

    async tourOwner(tourId) {
      return (await one('SELECT user_id FROM tours WHERE id = $1', [tourId]))?.user_id || null
    },

    async toursOf(userId) {
      return (await query('SELECT id FROM tours WHERE user_id = $1', [userId])).rows.map((row) => row.id)
    },

    async countTours(userId) {
      return (await one('SELECT count(*)::int AS count FROM tours WHERE user_id = $1', [userId])).count
    },

    // A tour keeps its first owner: publishing again never moves it.
    addTour: (tourId, userId) => query('INSERT INTO tours (id, user_id) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [tourId, userId]),
    removeTour: (tourId) => query('DELETE FROM tours WHERE id = $1', [tourId]),
  }
}
