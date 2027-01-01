// Turning the tour an editor sends into the tour that gets published.
//
// Nothing from the upload is stored as it arrived. The published manifest is
// built here, field by field, from values that have each been checked, and
// anything not listed is dropped. This matters because the player writes some
// of these values into its page: an id or a colour that was passed through
// untouched could carry markup. The shapes mirror src/tour-format.js, which
// documents every field.

import { inkFor, normalizeHex, defaultTheme } from '../src/pin-colors.js'
import { pinIcons } from '../src/pin-icons.js'
import { MANIFEST_VERSION, refFrom, viewFrom, viewLimitFrom } from '../src/tour-format.js'

export class Refused extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
    this.refused = true
  }
}

const ID = /^[A-Za-z0-9_-]{1,64}$/

// Plain text, one line unless told otherwise, with control characters removed
// and a firm limit on length.
function text(value, limit, { lines = false } = {}) {
  if (typeof value !== 'string') return ''
  const cleaned = value
    .replace(lines ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ')
    .trim()
  return [...cleaned].slice(0, limit).join('')
}

function themeEntry(value, fallback) {
  const background = normalizeHex(value?.background) || fallback
  return { background, ink: inkFor(background) }
}

function pointFrom(point, sceneIds, seen) {
  if (!point || typeof point !== 'object') return null
  const info = point.type === 'info'
  const id = typeof point.id === 'string' && ID.test(point.id) && !seen.has(point.id) ? point.id : null
  const yaw = Number(point.yaw)
  const pitch = Number(point.pitch)
  if (!id || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return null
  // A hotspot that leads nowhere is of no use to a visitor.
  if (!info && !sceneIds.has(point.targetSceneId)) return null
  seen.add(id)

  const label = text(point.label, 80) || (info ? 'Info' : 'Go')
  const icon = typeof point.icon === 'string' && Object.hasOwn(pinIcons, point.icon) ? point.icon : (info ? 'info' : 'arrow')
  const published = { id, type: info ? 'info' : 'hotspot', label, icon, time: 0, yaw, pitch: Math.max(-90, Math.min(90, pitch)) }
  if (info) {
    published.description = text(point.description, 600, { lines: true })
  } else {
    published.targetSceneId = point.targetSceneId
    const targetView = viewFrom(point.targetView)
    if (targetView) published.targetView = targetView
  }
  return published
}

// Returns the manifest to publish, with each scene's photo given a name the
// server chose, and the list of photos the editor must now send.
export function publishedManifest(input, limits, mediaPrefix) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.scenes)) throw new Refused('That is not a Showround tour.')
  if (!input.scenes.length) throw new Refused('Add at least one scene before publishing.')
  if (input.scenes.length > limits.scenes) throw new Refused(`A hosted tour can have up to ${limits.scenes} scenes. This one has ${input.scenes.length}.`)

  const sceneIds = new Set()
  for (const scene of input.scenes) {
    const id = scene?.id
    if (typeof id !== 'string' || !ID.test(id) || sceneIds.has(id)) throw new Refused('That tour has a scene that cannot be published. Export a backup and import it again, then retry.')
    sceneIds.add(id)
  }

  const video = input.scenes.find((scene) => scene.kind !== 'photo')
  if (video) throw new Refused(`Hosted tours are photos only for now. "${text(video.name, 80) || 'A scene'}" is a video.`)

  const seenPoints = new Set()
  const files = []
  const scenes = input.scenes.map((scene, index) => {
    const file = `${String(index + 1).padStart(3, '0')}.jpg`
    files.push({ sceneId: scene.id, name: file })
    const ref = refFrom(scene.ref)
    const viewLimit = viewLimitFrom(scene.viewLimit)
    return {
      id: scene.id,
      ...(ref ? { ref } : {}),
      ...(scene.hideFromMenu === true ? { hideFromMenu: true } : {}),
      ...(viewLimit ? { viewLimit } : {}),
      kind: 'photo',
      name: text(scene.name, 80) || `Scene ${index + 1}`,
      fileName: file,
      src: `${mediaPrefix}${file}`,
      duration: 0,
      hotspots: (Array.isArray(scene.hotspots) ? scene.hotspots : [])
        .slice(0, 200)
        .map((point) => pointFrom(point, sceneIds, seenPoints))
        .filter(Boolean),
    }
  })

  const entryView = viewFrom(input.entryView)
  const manifest = {
    version: MANIFEST_VERSION,
    name: text(input.name, 120) || 'Untitled tour',
    theme: {
      hotspot: themeEntry(input.theme?.hotspot, defaultTheme.hotspot),
      info: themeEntry(input.theme?.info, defaultTheme.info),
    },
    entrySceneId: sceneIds.has(input.entrySceneId) ? input.entrySceneId : scenes[0].id,
    ...(entryView ? { entryView } : {}),
    ...(input.showRefs === true ? { showRefs: true } : {}),
    ...(input.branding === 'minimal' ? { branding: 'minimal' } : {}),
    scenes,
  }
  return { manifest, files }
}
