// The code a person pastes into their own website to link to a hosted tour:
// a button, or a photo of the tour with a button over it.
//
// Everything is one <a> with its styling written on the elements themselves.
// A website builder that accepts HTML accepts that, with no stylesheet or
// script to add. Every value that came from a person is escaped here, since
// the code is shown as a live preview in the editor as well as copied.

import { inkFor, normalizeHex } from './pin-colors.js'

export const buttonStyles = {
  solid: { key: 'solid', label: 'Solid' },
  pill: { key: 'pill', label: 'Rounded' },
  outline: { key: 'outline', label: 'Outline' },
  dark: { key: 'dark', label: 'Dark' },
}

export const defaultShare = { style: 'solid', label: 'Take the virtual tour', color: '#f17022', shape: 'wide', showName: true }

const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"

const escape = (value) => String(value).replace(/[&<>"']/g, (character) => (character === '&' ? '&amp;' : `&#${character.charCodeAt(0)};`))

// A small "look all the way round" mark, drawn in the colour of the text.
const icon = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><ellipse cx="12" cy="12" rx="9" ry="4.2"/><path d="M12 3a9 9 0 0 1 0 18a9 9 0 0 1 0-18"/></svg>`

// Tidies what was typed into something safe to build with, falling back to
// the defaults for anything missing or malformed.
export function shareOptions(value = {}) {
  const label = String(value.label ?? defaultShare.label).replace(/\s+/g, ' ').trim().slice(0, 60)
  return {
    style: Object.hasOwn(buttonStyles, value.style) ? value.style : defaultShare.style,
    label: label || defaultShare.label,
    color: normalizeHex(value.color) || defaultShare.color,
    shape: ['wide', 'square', 'tall'].includes(value.shape) ? value.shape : defaultShare.shape,
    showName: value.showName !== false,
  }
}

function buttonLook({ style, color }, size) {
  const padding = size === 'small' ? '10px 16px' : '14px 22px'
  const fontSize = size === 'small' ? '14px' : '16px'
  const base = `display:inline-flex;align-items:center;gap:${size === 'small' ? 8 : 10}px;padding:${padding};font:600 ${fontSize}/1.2 ${FONT};text-decoration:none;box-sizing:border-box`
  if (style === 'outline') return `${base};border:2px solid ${color};border-radius:10px;background:transparent;color:${color}`
  if (style === 'dark') return `${base};border:2px solid #171b1c;border-radius:10px;background:#171b1c;color:#ffffff`
  return `${base};border:2px solid ${color};border-radius:${style === 'pill' ? '999px' : '10px'};background:${color};color:${inkFor(color)}`
}

export function buttonCode(tour, value) {
  const options = shareOptions(value)
  return `<a href="${escape(tour.url)}" target="_blank" rel="noopener" style="${buttonLook(options, 'large')}">${icon(20)}${escape(options.label)}</a>`
}

// The live teaser is a small page on the tours server, shown in a frame. The
// choices travel in its address, and the server checks them again.
export function teaserAddress(tour, value) {
  const options = shareOptions(value)
  const query = new URLSearchParams({ label: options.label, color: options.color.slice(1), style: options.style })
  if (!options.showName) query.set('name', '0')
  return `${tour.teaserUrl}?${query}`
}

export function teaserCode(tour, value, address = teaserAddress(tour, value)) {
  const options = shareOptions(value)
  const frames = { wide: ['640px', '16/9'], square: ['480px', '1/1'], tall: ['380px', '3/4'] }
  const [width, ratio] = frames[options.shape]
  return `<iframe src="${escape(address)}" title="${escape(tour.name || 'Virtual tour')}" loading="lazy" style="display:block;width:100%;max-width:${width};aspect-ratio:${ratio};height:auto;border:0;border-radius:14px"></iframe>`
}

// cardUrl is the picture's address. The button over the photo is always
// filled, since an outline would be lost against a photograph.
export function cardCode(tour, value, cardUrl) {
  const options = shareOptions(value)
  const widths = { wide: 640, square: 480, tall: 380 }
  const pill = buttonLook({ ...options, style: options.style === 'outline' ? 'solid' : options.style }, 'small')
  const name = String(tour.name || 'Virtual tour')
  return [
    `<a href="${escape(tour.url)}" target="_blank" rel="noopener" style="position:relative;display:block;width:100%;max-width:${widths[options.shape]}px;border-radius:14px;overflow:hidden;text-decoration:none;font-family:${FONT}">`,
    `<img src="${escape(cardUrl)}" alt="${escape(name)}" loading="lazy" style="display:block;width:100%;height:auto;margin:0;border:0">`,
    `<span style="position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:56px 18px 18px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.72));color:#ffffff;box-sizing:border-box">`,
    options.showName ? `<strong style="font:700 20px/1.25 ${FONT};color:#ffffff">${escape(name)}</strong>` : '',
    `<span style="${pill}">${icon(18)}${escape(options.label)}</span>`,
    `</span>`,
    `</a>`,
  ].join('')
}
