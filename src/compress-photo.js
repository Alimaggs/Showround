// Making a smaller copy of a 360° photo for a compressed export.
//
// The photo the author added is never changed. A compressed export carries a
// re-saved copy; the editor and a backup keep the original.
//
// Output is always JPEG. WebP would be smaller, but Safari cannot write it
// from a canvas and silently hands back a PNG instead, which is larger than
// what went in. A 360° photo has no transparency to lose.

export const exportSizes = {
  standard: { key: 'standard', label: 'Standard', maxWidth: 4096, quality: 0.82 },
  high: { key: 'high', label: 'High', maxWidth: 6144, quality: 0.82 },
}

// Per file, per size, the promise of its smaller copy. Working out the saving
// for the dialog and then exporting would otherwise compress everything twice.
const cache = new WeakMap()

// One at a time. A decoded 8K photo is about 120 MB of pixels, and a tour's
// worth of them decoded at once can run a tab out of memory.
let queue = Promise.resolve()

function canvasOf(width, height) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function toJpeg(canvas, quality) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/jpeg', quality })
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

async function compress(file, { maxWidth, quality }, always = false) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
    const isJpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)
    // A JPEG already inside the limit has nothing to gain: saving it again
    // would cost a little quality for little or no space.
    if (isJpeg && bitmap.width <= maxWidth && !always) return null

    const scale = Math.min(1, maxWidth / bitmap.width)
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    const canvas = canvasOf(width, height)
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await toJpeg(canvas, quality)
    if (!blob || blob.type !== 'image/jpeg' || (blob.size >= file.size && !always)) return null
    return blob
  } catch {
    // A photo the browser cannot decode or is too large to draw goes into the
    // export as it is, which is no worse than a backup.
    return null
  } finally {
    bitmap?.close?.()
  }
}

// Resolves to a smaller JPEG Blob, or null when the original should be used.
export function compressPhoto(file, size) {
  let sizes = cache.get(file)
  if (!sizes) cache.set(file, sizes = new Map())
  if (!sizes.has(size.key)) {
    const result = queue.then(() => compress(file, size))
    queue = result.catch(() => {})
    sizes.set(size.key, result)
  }
  return sizes.get(size.key)
}

// For publishing, where every photo is saved again whatever its size. A copy
// drawn through a canvas is always a JPEG, is turned the right way up, and
// carries none of the camera's own details, such as where it was taken.
// Resolves to null only when the browser could not read the photo at all.
export function republishedPhoto(file, size) {
  let sizes = cache.get(file)
  if (!sizes) cache.set(file, sizes = new Map())
  const key = `${size.key}:always`
  if (!sizes.has(key)) {
    const result = queue.then(() => compress(file, size, true))
    queue = result.catch(() => {})
    sizes.set(key, result)
  }
  return sizes.get(key)
}

export function jpegNameFor(fileName) {
  return /\.jpe?g$/i.test(fileName) ? fileName : fileName.replace(/\.[a-zA-Z0-9]+$/, '') + '.jpg'
}

export function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const megabytes = bytes / (1024 * 1024)
  if (megabytes < 1000) return `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`
  return `${(megabytes / 1024).toFixed(1)} GB`
}
