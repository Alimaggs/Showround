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

    // The one secret that allows publishing. Stage one has no accounts: whoever
    // holds this key is the owner.
    publishKey: env.PUBLISH_KEY || '',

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

    limits: {
      manifestBytes: 512 * 1024,
      photoBytes: megabytes(env.MAX_PHOTO_MB, 40),
      scenes: Number(env.MAX_SCENES) || 150,
      photoPixels: 16384,
    },
  }

  const problems = []
  if (config.publishKey.length < 32) problems.push('PUBLISH_KEY must be set to at least 32 characters')
  if (production && !config.allowedOrigins.length) problems.push('ALLOWED_ORIGINS must list the address of the editor')
  if (production && config.storage.kind !== 's3') problems.push('S3_BUCKET and the other S3 settings must be set')
  if (config.storage.kind === 's3') {
    for (const key of ['endpoint', 'accessKeyId', 'secretAccessKey']) {
      if (!config.storage[key]) problems.push(`S3 setting missing: ${key}`)
    }
  }
  return { config, problems }
}
