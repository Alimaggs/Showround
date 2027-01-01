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

// The key is kept in this browser so it is typed once, not on every publish.
// It is sent only to the publishing server.
const KEY_NAME = 'showround.publishKey'

export function storedKey() {
  try { return localStorage.getItem(KEY_NAME) || '' } catch { return '' }
}

export function rememberKey(key) {
  try {
    if (key) localStorage.setItem(KEY_NAME, key)
    else localStorage.removeItem(KEY_NAME)
  } catch { /* private browsing: the key is asked for again next time */ }
}

// Thrown with wording meant for the person publishing. status is the server's
// answer, or 0 when it could not be reached at all.
function publishError(message, status = 0) {
  const error = new Error(message)
  error.status = status
  return error
}

async function call(key, path, options = {}) {
  let response
  try {
    response = await fetch(`${publishApi}/api${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${key}`, ...options.headers },
    })
  } catch {
    throw publishError('The publishing server could not be reached. Check your connection and try again.')
  }
  const answer = await response.json().catch(() => null)
  if (!response.ok) throw publishError(answer?.error || 'The publishing server could not do that.', response.status)
  return answer
}

export async function listTours(key) {
  return (await call(key, '/tours')).tours
}

export function deleteTour(key, id) {
  return call(key, `/tours/${id}`, { method: 'DELETE' })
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
export async function publishTour({ key, manifest, tourId, photoFor, cards = {}, teaser = null, onProgress = () => {} }) {
  const upload = await call(key, '/tours', {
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
    await call(key, `/tours/${upload.tourId}/uploads/${upload.version}/${file.name}`, {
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
    await call(key, `/tours/${upload.tourId}/uploads/${upload.version}/${card.name}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: picture,
    }).catch(() => {})
  }

  return call(key, `/tours/${upload.tourId}/uploads/${upload.version}/complete`, { method: 'POST' })
}
