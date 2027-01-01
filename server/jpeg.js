// Checking that an uploaded photo really is a JPEG, and removing what it says
// about where and how it was taken.
//
// A hosted tour is public, and a camera's JPEG can carry the GPS position of
// the building, the camera's serial number and a thumbnail of the original
// frame. None of that is needed to show the photo, so it is taken out here
// whatever the editor did or did not do before uploading.
//
// This walks the file's structure. It does not decode the picture: a browser
// does that, and a picture that will not decode shows as a broken scene, not
// as anything dangerous, because it is only ever served as image/jpeg.

import { Refused } from './manifest.js'

const SOI = 0xd8
const EOI = 0xd9
const SOS = 0xda
// Kept: JFIF (APP0), the colour profile (APP2) and Adobe's colour marker
// (APP14), which decoders need to get the colours right. Every other
// application segment, and comments, are dropped: Exif and XMP (APP1) and
// IPTC (APP13) are where location and camera details live.
const KEEP_APP = new Set([0xe0, 0xe2, 0xee])
const isApp = (marker) => marker >= 0xe0 && marker <= 0xef
const isFrame = (marker) => marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc

export function cleanJpeg(bytes, { maxPixels = 16384 } = {}) {
  const bad = () => new Refused('That file is not a JPEG photo.', 415)
  if (!Buffer.isBuffer(bytes) || bytes.length < 128 || bytes[0] !== 0xff || bytes[1] !== SOI) throw bad()

  const kept = [bytes.subarray(0, 2)]
  let offset = 2
  let width = 0
  let height = 0
  let stripped = 0

  for (;;) {
    if (offset + 4 > bytes.length || bytes[offset] !== 0xff) throw bad()
    // Any number of 0xff bytes may pad the gap before a marker.
    while (bytes[offset + 1] === 0xff) {
      offset += 1
      if (offset + 4 > bytes.length) throw bad()
    }
    const marker = bytes[offset + 1]
    if (marker === SOS) break
    if (marker === EOI || marker === SOI || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) throw bad()

    const length = bytes.readUInt16BE(offset + 2)
    const end = offset + 2 + length
    if (length < 2 || end > bytes.length) throw bad()

    if (isFrame(marker)) {
      if (length < 8) throw bad()
      height = bytes.readUInt16BE(offset + 5)
      width = bytes.readUInt16BE(offset + 7)
    }
    if ((isApp(marker) && !KEEP_APP.has(marker)) || marker === 0xfe) stripped += end - offset
    else kept.push(bytes.subarray(offset, end))
    offset = end
  }

  if (!width || !height) throw bad()
  if (width > maxPixels || height > maxPixels) {
    throw new Refused(`That photo is ${width} by ${height} pixels. The most a hosted tour takes is ${maxPixels} on its longer side.`, 413)
  }

  // From the first scan to the end of the picture, as it is. Anything after
  // the last end-of-image marker is not part of the picture and is left off.
  const last = bytes.lastIndexOf(Buffer.from([0xff, EOI]))
  if (last < offset) throw bad()
  kept.push(bytes.subarray(offset, last + 2))

  return { bytes: Buffer.concat(kept), width, height, stripped }
}
