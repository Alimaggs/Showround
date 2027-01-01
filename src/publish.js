// Talking to the publishing server (see /server), which hosts tours so they
// do not have to be exported and uploaded by hand.
//
// Publishing is switched on by building the editor with VITE_PUBLISH_API set
// to the server's address. Without it there is no Publish button, so a build
// with no server behind it looks and works as it always has.
//
// The server decides what is acceptable. Nothing here is a safeguard: it only
// sends the tour and reports what the server said.

export const publishApi = String(import.meta.env?.VITE_PUBLISH_API || '').replace(/\/+$/, '')
export const publishEnabled = Boolean(publishApi)

// Signing in gives this browser a session, kept here so that it lasts between
// visits. It is sent only to the publishing server. It is kept in the
// editor's own storage, not in a cookie, so that a published tour's page,
// which is served from the publishing server's address, can never use it.
const SESSION_NAME = 'showround.session'

export function storedSession() {
  try { return localStorage.getItem(SESSION_NAME) || '' } catch { return '' }
}

function rememberSession(session) {
  try {
    if (session) localStorage.setItem(SESSION_NAME, session)
    else localStorage.removeItem(SESSION_NAME)
    // The publishing key from before there were accounts is no longer used.
    localStorage.removeItem('showround.publishKey')
  } catch { /* private browsing: signing in is asked for again next time */ }
}

// Thrown with wording meant for the person publishing. status is the server's
// answer, or 0 when it could not be reached at all.
function publishError(message, status = 0) {
  const error = new Error(message)
  error.status = status
  return error
}

async function call(path, options = {}) {
  const session = storedSession()
  let response
  try {
    response = await fetch(`${publishApi}/api${path}`, {
      ...options,
      headers: { ...(session ? { Authorization: `Bearer ${session}` } : {}), ...options.headers },
    })
  } catch {
    throw publishError('The publishing server could not be reached. Check your connection and try again.')
  }
  const answer = await response.json().catch(() => null)
  // A session the server no longer accepts is forgotten, so the editor asks
  // the person to sign in again.
  if (response.status === 401 && session) rememberSession('')
  if (!response.ok) throw publishError(answer?.error || 'The publishing server could not do that.', response.status)
  return answer
}

const sending = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// ---- Signing in ----

// Asks for a sign-in link to be emailed. The server says the same thing
// whether or not the address has an account.
// page 'admin' makes the link open the admin page in place of the editor.
export const requestSignInLink = (email, page) => call('/auth/request', sending('POST', { email, ...(page ? { page } : {}) }))

// Exchanges the token from an emailed link for a session.
export async function signInWithLink(token) {
  const answer = await call('/auth/signin', sending('POST', { token }))
  rememberSession(answer.session)
  return answer.account
}

export async function signOut() {
  await call('/auth/signout', { method: 'POST' }).catch(() => {})
  rememberSession('')
}

export const fetchAccount = async () => (await call('/account')).account

// ---- paying ----

// The plans and their prices, and whether sign-up and subscriptions are open.
export const fetchPlans = () => call('/plans')
// Each answers with the address of a page on Stripe to send the person to.
export const startCheckout = async (plan) => (await call('/billing/checkout', sending('POST', { plan }))).url
export const openBilling = async () => (await call('/billing/portal', { method: 'POST' })).url

// ---- Other people's accounts, for the owner ----

export const listAccounts = () => call('/admin/users')
export const addAccount = (email, plan, sendEmail = false) => call('/admin/users', sending('POST', { email, plan, sendEmail }))
export const listAccountTours = async (id) => (await call(`/admin/users/${id}/tours`)).tours
export const deleteAccountTour = (tourId) => call(`/admin/tours/${tourId}`, { method: 'DELETE' })
export const changeAccount = (id, changes) => call(`/admin/users/${id}`, sending('PATCH', changes))

// ---- Tours ----

export async function listTours() {
  return (await call('/tours')).tours
}

export function deleteTour(id) {
  return call(`/tours/${id}`, { method: 'DELETE' })
}

// photoFor is given a scene id and resolves to that scene's photo as a JPEG
// Blob. Photos go up one at a time, in scene order, and onProgress is told
// after each. Nothing is live until the last step succeeds, so a publish that
// fails part way leaves any earlier version of the tour exactly as it was.
//
// cards is { wide: Blob, ... }: pictures of the tour for links and previews
// (see tour-card.js). They are an extra. One that is missing, too large or
// turned away is left out, and the tour is published all the same.
// teaser says how the strip among them moves: 'loop' or 'sweep'.
export async function publishTour({ manifest, tourId, photoFor, cards = {}, teaser = null, onProgress = () => {} }) {
  const upload = await call('/tours', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ manifest, cards: Object.keys(cards), ...(teaser ? { teaser } : {}), ...(tourId ? { tourId } : {}) }),
  })

  let sent = 0
  onProgress(sent, upload.files.length)
  for (const file of upload.files) {
    const photo = await photoFor(file.sceneId)
    if (photo.size > upload.maxPhotoBytes) {
      throw publishError('One of the photos is too large to host, even after compressing. Try the Standard photo size.')
    }
    await call(`/tours/${upload.tourId}/uploads/${upload.version}/${file.name}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: photo,
    })
    sent += 1
    onProgress(sent, upload.files.length)
  }

  for (const card of upload.cards || []) {
    const picture = cards[card.shape]
    if (!picture || picture.size > upload.maxCardBytes) continue
    await call(`/tours/${upload.tourId}/uploads/${upload.version}/${card.name}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: picture,
    }).catch(() => {})
  }

  return call(`/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })
}
