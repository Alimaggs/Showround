# Showround publishing server

Hosts tours so they do not have to be exported and uploaded by hand. The
editor sends a tour here, and visitors open it at a link.

Publishing needs an account. People sign in with a link sent to their email
address, with no password, and each person can see, replace and delete only
their own tours. There are no payments yet: the owner adds accounts and sets
each one's plan by hand.

## What it does

- The editor's **Publish** button sends the tour's details and its photos.
- The server rebuilds the tour from values it has checked (`manifest.js`),
  checks each photo is a real JPEG and removes its camera and location details
  (`jpeg.js`), and stores the result.
- Visitors open `/t/<id>/`. The link is 16 random characters, cannot be guessed,
  and is not offered to search engines.
- Publishing again to the same tour keeps its link. The new version is uploaded
  beside the old one and goes live only when every photo has arrived.

- A tour can carry up to three pictures of itself (`card-wide.jpg`,
  `card-square.jpg`, `card-tall.jpg`), which the editor takes from one of its
  scenes. They are checked like any other photo. A website can show one as a
  link to the tour, and the wide one is the preview when the tour's link is
  shared. Their addresses stay the same when the tour is published again.
- A tour can also carry `card-strip.jpg`, a long band of one scene. With it,
  `/t/<id>/teaser.html` is a small page for a website to show in a frame: it
  pans across the scene and opens the tour when clicked (`teaser.js`). The
  page has no script. Its wording, colour and style come from its address
  and are checked and escaped before they are written into it.

Photos only for now. A tour with a video scene is refused with a message that
says so.

## Accounts and plans

- **Signing in** (`accounts.js`). A person enters their email address in the
  editor's Publish dialog and is sent a link. Opening it signs that browser in
  for 30 days. A link works once, and for 20 minutes.
- **The owner** is the address in `OWNER_EMAIL`. That account has no limits
  and manages everyone else from the admin page, `/admin/` beside the editor
  (`admin/index.html`, `src/admin.js`): adding people, changing their plan,
  switching accounts off, and opening or deleting any account's published
  tours. Switching an account off signs it out everywhere; its published
  tours stay up until deleted. The page is only a view: every request it
  makes is checked by the server, which answers anyone but the owner as if
  the address did not exist.
- **Adding an account can email the person** how to sign in. That email has
  no sign-in link in it, so a forwarded invitation signs nobody in: they ask
  for a link themselves.
- **Sign-up is by invitation** unless `SIGNUP_OPEN=1`, which gives anyone who
  asks for a link an account on the free trial.
- **Plans** limit what an account can host:

  | Plan | Tours | Scenes a tour | Can hide Showround branding |
  |---|---|---|---|
  | Free trial (14 days from first sign-in) | 1 | 5 | No |
  | Starter | 3 | 150 | No |
  | Studio | 15 | 150 | Yes |
  | Agency | 50 | 150 | Yes |

  Updating a tour you already have never counts against the limit. When a
  trial ends, nothing more can be published with it; its tour is left alone
  for now. Taking payment, and taking tours offline when a plan lapses, come
  with the Stripe stage.
- **Tours published before there were accounts** have no owner on record and
  belong to the owner account.

Accounts live in a Postgres database (`db.js`): who has an account, their
plan, and which tour is whose. Photos and tours stay in the bucket.

## Running it on your own computer

```
cd server
npm install
copy .env.example .env      (then put your own address in OWNER_EMAIL)
npm run dev
```

It listens on port 8787 and keeps tours in `server/.data`. With no
`DATABASE_URL` it starts a Postgres of its own for development, kept in
`server/.data/postgres`. With no Mailgun settings, sign-in links are printed
where the server was started instead of being emailed: ask for a link in the
editor, then open the address that appears there. To make the editor
show its Publish button, create `.env.development.local` in the repository root
containing:

```
VITE_PUBLISH_API=http://localhost:8787
```

and run `npm run dev` in the repository root as usual.

`npm test` in `/server` starts a temporary copy of the server with a throwaway
Postgres, signs in by link as a person would, and checks what is accepted and
what is refused, including that one account cannot reach another's tours.

## Putting it on Sevalla

1. **Create a bucket.** Object storage, any location near your visitors. Leave
   public access off: the server reads the bucket with its keys and visitors
   never reach it directly. Note the bucket name (the generated one, such as
   `tours-x7k2m`, not the display name), the endpoint and the two keys.

2. **Create a database.** PostgreSQL, the smallest size, in the same location
   as the application. Connect it to the application with an internal
   connection, and leave the external connection off.

3. **Create an application** from this repository.
   - Build strategy: Dockerfile
   - Dockerfile path: `server/Dockerfile`
   - Docker context: `.`

4. **Set its environment variables**, available at runtime:

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `OWNER_EMAIL` | The owner's email address |
   | `DATABASE_URL` | The database's internal connection address, starting `postgres://` |
   | `MAILGUN_API_KEY` | A Mailgun sending key for the domain below |
   | `MAILGUN_DOMAIN` | The Mailgun sending domain, for example `mg.showround.app` |
   | `MAILGUN_REGION` | `eu` if the domain is in Mailgun's EU region, otherwise leave out |
   | `ALLOWED_ORIGINS` | The editor's address, for example `https://showround.app` |
   | `TOURS_ORIGIN` | The address tour links should use, for example `https://tours.showround.app` |
   | `S3_BUCKET` | The bucket name |
   | `S3_ENDPOINT` | The bucket's endpoint |
   | `S3_ACCESS_KEY_ID` | The bucket's access key |
   | `S3_SECRET_ACCESS_KEY` | The bucket's secret key |

   Mark `DATABASE_URL`, `MAILGUN_API_KEY` and the two bucket keys as secret.
   `MAIL_FROM` changes who sign-in emails come from (by default
   `Showround <signin@` the Mailgun domain `>`), and `EDITOR_URL` where their
   link opens (by default `/app/` on the first of `ALLOWED_ORIGINS`).

5. **Add the tours domain** to the application (for example
   `tours.showround.app`) and point its DNS record where Sevalla says.

6. **Tell the editor where the server is.** On the static site, add the build
   environment variable `VITE_PUBLISH_API` with the application's address (the
   tours domain works), then redeploy the static site. The Publish button
   appears once that build is live.

7. **Publish a tour.** Open Publish in the editor, enter the owner's address
   and open the link that is emailed.

The server refuses to start in production if the owner, database, Mailgun,
editor address or bucket settings are missing, and says which.

Optional settings: `API_HOST` makes the API answer on one host only and tours
on the `TOURS_ORIGIN` host only, for when the two are given separate domains.
`MAX_PHOTO_MB` (default 40) and `MAX_SCENES` (default 150) change the limits.

## Security notes

- **There are no passwords to steal.** A sign-in link and a session are each
  a long random value, and the database holds only its SHA-256, so a copy of
  the database cannot be used to sign in as anyone.
- **A sign-in link's secret is after the `#` in its address**, which browsers
  do not send to the server that serves the editor. The editor removes it
  from the address bar before doing anything else.
- **Asking for a link gives the same answer** whether or not the address has
  an account, so the form cannot be used to find out who is a customer. One
  account is sent at most five links an hour, and one address may ask ten
  times an hour.
- **Every request about a tour checks whose it is.** Someone else's tour gets
  the same answer as one that does not exist.
- **Only `OWNER_EMAIL` is ever the owner.** No request can make an owner, and
  an account that was the owner is moved off it when the setting changes.
- **Nothing uploaded is served as a page or script.** The player's files come
  from this repository. The only uploaded files ever served are JPEGs, as
  `image/jpeg`, and a `tour.json` the server wrote itself.
- **Tour pages can run scripts only from their own address**, set by a content
  security policy, so markup that reached a page could not run.
- **The editor keeps the session in the browser's local storage**, not a
  cookie, so a published tour's page, which is served from this server's
  address, can never use it. Anyone with access to that browser profile can
  publish as that person until they sign out or 30 days pass.
- **Tours are unlisted, not private.** Anyone with the link can open one.
- **Deleting a tour removes its files** from the bucket straight away.

`test/bucket.test.mjs` runs the bucket code against a stand-in on the same
machine. Publishing to a real Sevalla bucket was checked by hand on 1 January
2027, when the server first went live at `tours.showround.app`.

## Paying (Stripe)

Subscriptions are off until `STRIPE_SECRET_KEY` is set; until then accounts
are put on plans by hand from the admin page. The code is in `billing.js`.

Showround never sees a card. Choosing a plan in the Publish dialog sends the
person to Stripe's checkout page; "Manage billing" sends them to Stripe's
billing page. Stripe then tells this server what happened, at
`POST /webhooks/stripe`. Each message is checked against
`STRIPE_WEBHOOK_SECRET`, applied once, and never taken on trust: the
subscription is read back from Stripe before anything changes.

**The Stripe account sells other products too.** Showround keeps to itself:

- checkouts it starts are marked `metadata.app = showround`, and a completed
  checkout without that mark is ignored;
- a subscription is acted on only if its price is one of the three named in
  `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_STUDIO` and `STRIPE_PRICE_AGENCY`;
- the billing page uses Showround's own portal configuration
  (`STRIPE_PORTAL_CONFIG`), so it offers those three plans and nothing else.

Prices are before VAT. Checkout turns on Stripe Tax (`automatic_tax`), which
adds VAT where it is due, and lets a business enter its VAT number.
`STRIPE_TAX=0` turns that off. The figures the editor and landing page show
come from `PLANS` in `accounts.js` and must match the prices made in Stripe.

| Setting | What it is |
| --- | --- |
| `STRIPE_SECRET_KEY` | A restricted key (`rk_live_...`, with Checkout Sessions, Customer portal and Customers set to Write and Subscriptions to Read) or a secret key. Production refuses a test key unless `STRIPE_TEST_MODE=1`. |
| `STRIPE_WEBHOOK_SECRET` | The signing secret (`whsec_...`) of the webhook endpoint. |
| `STRIPE_PRICE_STARTER`, `_STUDIO`, `_AGENCY` | The id (`price_...`) of each plan's monthly price. |
| `STRIPE_PORTAL_CONFIG` | The id (`bpc_...`) of Showround's customer portal configuration. |

The webhook endpoint needs these events: `checkout.session.completed`,
`customer.subscription.created`, `customer.subscription.updated`,
`customer.subscription.deleted`.

### When paying stops

| What happens | Result |
| --- | --- |
| A payment fails | Tours stay online for 14 days while Stripe retries. |
| Still unpaid after 14 days, or the subscription is cancelled and its paid time runs out | Tours go offline. Nothing is deleted. Visitors see "This tour is not available at the moment." |
| A free trial ends without a subscription | The same, from the day the trial ended. |
| 90 days offline | Tours are deleted, after an email a week before and another the day before. |

Subscribing again before day 90 brings the tours back at the same links. An
account the owner put on a plan by hand has no subscription and never lapses;
setting a plan by hand also brings a lapsed account back. The clock that does
this (`sweep` in `billing.js`) runs when the server starts and every hour.

### Branding

A hosted tour's branding follows the plan: the Showround logo on the trial
and Starter, the plain credit line on Studio and Agency. Only the owner
chooses tour by tour. Whatever the editor sends, the server decides.
