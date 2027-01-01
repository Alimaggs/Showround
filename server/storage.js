// Where published tours are kept. Two interchangeable stores with the same
// operations: a folder on disk for local development and tests, and an
// S3-compatible bucket (Sevalla object storage) in production.
//
// Keys are always built by the server from values it has already checked.
// Nothing a visitor or uploader types is ever used as a key as it stands.

import fs from 'node:fs'
import path from 'node:path'

const SAFE_KEY = /^[a-z0-9][a-z0-9._/-]*$/

function checkKey(key) {
  if (!SAFE_KEY.test(key) || key.includes('..') || key.includes('//')) throw new Error(`Unsafe storage key: ${key}`)
  return key
}

function localStore(directory) {
  const root = path.resolve(directory)
  const fileOf = (key) => path.join(root, ...checkKey(key).split('/'))

  return {
    kind: 'local',
    async put(key, bytes) {
      const file = fileOf(key)
      await fs.promises.mkdir(path.dirname(file), { recursive: true })
      // Written beside the target and renamed, so a reader never sees half a file.
      const partial = `${file}.${process.pid}.part`
      await fs.promises.writeFile(partial, bytes)
      await fs.promises.rename(partial, file)
    },
    async get(key) {
      try {
        const file = fileOf(key)
        const stat = await fs.promises.stat(file)
        if (!stat.isFile()) return null
        return { size: stat.size, stream: () => fs.createReadStream(file), bytes: () => fs.promises.readFile(file) }
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null
        throw error
      }
    },
    async size(key) {
      return (await this.get(key))?.size ?? null
    },
    // The names directly under a prefix that themselves contain more keys.
    async folders(prefix) {
      try {
        const entries = await fs.promises.readdir(fileOf(prefix.replace(/\/$/, '')), { withFileTypes: true })
        return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
      } catch (error) {
        if (error.code === 'ENOENT') return []
        throw error
      }
    },
    async removeAll(prefix) {
      await fs.promises.rm(fileOf(prefix.replace(/\/$/, '')), { recursive: true, force: true })
    },
    async ready() {
      await fs.promises.mkdir(root, { recursive: true })
    },
  }
}

async function s3Store(settings) {
  const {
    S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command, DeleteObjectsCommand, HeadBucketCommand, HeadObjectCommand,
  } = await import('@aws-sdk/client-s3')
  const client = new S3Client({
    region: settings.region,
    endpoint: settings.endpoint,
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
    // As Sevalla's guide sets them: the storage behind it (Cloudflare R2) does
    // not take the extra checksums newer versions of the SDK add by default.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    // Only for tests, which stand in for the bucket with a server on this machine.
    forcePathStyle: settings.forcePathStyle === true,
  })
  const Bucket = settings.bucket
  const missing = (error) => error?.name === 'NoSuchKey' || error?.$metadata?.httpStatusCode === 404

  async function* pages(input) {
    let ContinuationToken
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket, ...input, ContinuationToken }))
      yield page
      ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined
    } while (ContinuationToken)
  }

  return {
    kind: 's3',
    async put(key, bytes, contentType = 'application/octet-stream') {
      await client.send(new PutObjectCommand({ Bucket, Key: checkKey(key), Body: bytes, ContentType: contentType }))
    },
    async get(key) {
      try {
        const object = await client.send(new GetObjectCommand({ Bucket, Key: checkKey(key) }))
        return {
          size: object.ContentLength,
          stream: () => object.Body,
          bytes: async () => Buffer.from(await object.Body.transformToByteArray()),
        }
      } catch (error) {
        if (missing(error)) return null
        throw error
      }
    },
    async size(key) {
      try {
        return (await client.send(new HeadObjectCommand({ Bucket, Key: checkKey(key) }))).ContentLength
      } catch (error) {
        if (missing(error) || error?.name === 'NotFound') return null
        throw error
      }
    },
    async folders(prefix) {
      const Prefix = checkKey(prefix.replace(/\/$/, '')) + '/'
      const names = []
      for await (const page of pages({ Prefix, Delimiter: '/' })) {
        for (const entry of page.CommonPrefixes || []) names.push(entry.Prefix.slice(Prefix.length).replace(/\/$/, ''))
      }
      return names
    },
    async removeAll(prefix) {
      const Prefix = checkKey(prefix.replace(/\/$/, '')) + '/'
      for await (const page of pages({ Prefix })) {
        const Objects = (page.Contents || []).map((entry) => ({ Key: entry.Key }))
        if (Objects.length) await client.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects, Quiet: true } }))
      }
    },
    async ready() {
      await client.send(new HeadBucketCommand({ Bucket }))
    },
  }
}

export async function openStorage(settings) {
  return settings.kind === 's3' ? s3Store(settings) : localStore(settings.directory)
}
