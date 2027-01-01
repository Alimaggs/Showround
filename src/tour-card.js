// Pictures of a tour, taken from one of its scenes the way a visitor would
// see it. A hosted tour carries them so that a website can show a photo that
// links to the tour, and so that the tour's link has a preview when it is
// shared. They are ordinary flat pictures, not 360° photos.

import * as THREE from 'three'

export const cardShapes = {
  wide: { key: 'wide', label: 'Wide', width: 1200, height: 630 },
  square: { key: 'square', label: 'Square', width: 1080, height: 1080 },
  tall: { key: 'tall', label: 'Tall', width: 900, height: 1200 },
}

// The photo is drawn onto the inside of a sphere, as in the editor and the
// player, so this is enough detail for a picture this size.
const TEXTURE_WIDTH = 4096
const QUALITY = 0.84

async function textureOf(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, TEXTURE_WIDTH / bitmap.width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const texture = new THREE.Texture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  } finally {
    bitmap.close?.()
  }
}

// Resolves to { wide: Blob, square: Blob, tall: Blob } for the shapes that
// could be drawn. view is { yaw, pitch } in the same degrees as a pin, or
// null for straight ahead. Never rejects: a tour is published with or without
// its cards, so a browser that cannot draw them publishes without.
export async function renderTourCards(file, view, shapes = Object.keys(cardShapes)) {
  const cards = {}
  let renderer
  let texture
  let geometry
  let material
  try {
    texture = await textureOf(file)
    const canvas = document.createElement('canvas')
    // The picture is read back from the canvas after it is drawn.
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(1)

    const scene = new THREE.Scene()
    geometry = new THREE.SphereGeometry(500, 60, 40)
    geometry.scale(-1, 1, 1)
    material = new THREE.MeshBasicMaterial({ map: texture })
    scene.add(new THREE.Mesh(geometry, material))

    // Faces the same way as the editor's camera for the same yaw and pitch.
    const phi = THREE.MathUtils.degToRad(90 - Math.max(-85, Math.min(85, Number(view?.pitch) || 0)))
    const theta = THREE.MathUtils.degToRad(Number(view?.yaw) || 0)
    const target = new THREE.Vector3(500 * Math.sin(phi) * Math.cos(theta), 500 * Math.cos(phi), 500 * Math.sin(phi) * Math.sin(theta))

    for (const key of shapes) {
      const shape = cardShapes[key]
      if (!shape) continue
      // The editor's 72° is measured top to bottom. A tall picture keeps that
      // across its width instead, so it is not a narrow slice of the room.
      const aspect = shape.width / shape.height
      const fov = aspect >= 1 ? 72 : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(36)) / aspect))
      const camera = new THREE.PerspectiveCamera(Math.min(fov, 100), aspect, 0.1, 1100)
      camera.lookAt(target)
      renderer.setSize(shape.width, shape.height, false)
      renderer.render(scene, camera)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
      if (blob?.type === 'image/jpeg') cards[key] = blob
    }
  } catch {
    // Whatever was drawn before the problem is still good.
  } finally {
    texture?.dispose()
    geometry?.dispose()
    material?.dispose()
    renderer?.dispose()
    renderer?.forceContextLoss?.()
  }
  return cards
}

// The long picture the live teaser pans across: a band of the scene around
// the horizon, straight from the 360° photo. Near the horizon a 360° photo is
// close to what a turning camera sees, so it needs no 3D drawing.
//
// A scene that turns all the way round gives a full circle, which the teaser
// loops. A scene limited to part of a circle gives only that part, which the
// teaser pans to the end of and back, so a teaser never shows what the tour
// itself keeps out of sight. A scene fixed in place gives nothing: the teaser
// shows a still picture instead.
//
// Resolves to { blob, mode } or null. Never rejects.
const STRIP_HEIGHT = 640
const STRIP_BAND = 64 // degrees, top to bottom
const STRIP_LEAD = 57 // degrees shown to the left of the starting direction

export async function renderTourStrip(file, view, limit) {
  let bitmap
  try {
    const range = limit ? Number(limit.range) : 360
    if (!(range > 0)) return null
    const full = range >= 360
    const degrees = full ? 360 : range
    const from = full ? (Number(view?.yaw) || 0) - STRIP_LEAD : Number(limit.yaw) - range / 2
    const pitch = Math.max(-25, Math.min(25, Number(full ? view?.pitch : limit.pitch) || 0))

    bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(STRIP_HEIGHT * degrees / STRIP_BAND)
    canvas.height = STRIP_HEIGHT
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'

    // Yaw 0 is the left edge of the photo and each degree is the same width.
    const sourceY = Math.max(0, Math.min(1 - STRIP_BAND / 180, (90 - pitch - STRIP_BAND / 2) / 180)) * bitmap.height
    const sourceHeight = bitmap.height * STRIP_BAND / 180
    const perDegree = bitmap.width / 360
    let drawn = 0
    let yaw = ((from % 360) + 360) % 360
    // In up to two pieces, since the band may run off the right edge of the
    // photo and carry on from the left.
    while (drawn < degrees - 0.001) {
      const piece = Math.min(degrees - drawn, 360 - yaw)
      context.drawImage(bitmap, yaw * perDegree, sourceY, piece * perDegree, sourceHeight, drawn / degrees * canvas.width, 0, piece / degrees * canvas.width + 1, canvas.height)
      drawn += piece
      yaw = 0
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
    return blob?.type === 'image/jpeg' ? { blob, mode: full ? 'loop' : 'sweep' } : null
  } catch {
    return null
  } finally {
    bitmap?.close?.()
  }
}
