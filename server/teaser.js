// The live teaser: a small page for a website to show in a frame, which pans
// slowly across a scene of the tour and opens the tour when clicked.
//
// It is a strip of the scene moved sideways by CSS. There is no script on the
// page at all, so it is far lighter than the tour itself and its policy can
// forbid scripts outright.
//
// The wording, colour and style come from the page's address, chosen by
// whoever pasted the code. Each is checked against what is allowed and the
// wording is escaped, since anyone can write an address.

import { inkFor, normalizeHex } from '../src/pin-colors.js'

export const TEASER_MODES = ['loop', 'sweep']

export const TEASER_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="9" ry="4.2"/><path d="M12 3a9 9 0 0 1 0 18a9 9 0 0 1 0-18"/></svg>'

// What the address asked for, reduced to values that are safe to write into
// the page.
export function teaserOptions(query) {
  const label = String(query.get('label') ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  const style = query.get('style')
  return {
    label: label || 'Take the virtual tour',
    color: normalizeHex(query.get('color')) || '#f17022',
    style: ['solid', 'pill', 'dark'].includes(style) ? style : 'solid',
    showName: query.get('name') !== '0',
  }
}

// strip is the address of the panning picture and mode how it moves: 'loop'
// for a full circle that goes round for ever, 'sweep' for part of a circle
// that pans to its end and back. still is a flat picture, shown when there is
// no strip or the scene is not allowed to turn.
export function teaserHtml({ name, url, strip, mode, still, options }) {
  const background = options.style === 'dark' ? '#171b1c' : options.color
  const ink = options.style === 'dark' ? '#ffffff' : inkFor(options.color)
  const moving = strip && TEASER_MODES.includes(mode)
  const picture = moving
    ? `<div class="strip ${mode}"><img src="${escapeHtml(strip)}" alt="">${mode === 'loop' ? `<img src="${escapeHtml(strip)}" alt="">` : ''}</div>`
    : still ? `<img class="still" src="${escapeHtml(still)}" alt="">` : ''

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(name)}</title>
<style>
  html, body { height: 100%; margin: 0; }
  body { overflow: hidden; background: #171b1c; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
  a { position: absolute; inset: 0; display: block; overflow: hidden; color: #fff; text-decoration: none; }
  .strip { display: flex; width: max-content; height: 100%; will-change: transform; }
  .strip img { display: block; height: 100%; width: auto; max-width: none; }
  .strip.loop { animation: loop 110s linear infinite; }
  .strip.sweep { animation: sweep 40s ease-in-out infinite alternate; }
  .strip.sweep img { min-width: 100vw; object-fit: cover; }
  .still { display: block; width: 100%; height: 100%; object-fit: cover; }
  @keyframes loop { to { transform: translateX(-50%); } }
  @keyframes sweep { to { transform: translateX(min(0px, calc(100vw - 100%))); } }
  a:hover .strip, a:focus-visible .strip { animation-play-state: paused; }
  .over { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 56px 18px 18px; background: linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.72)); }
  strong { font-size: 20px; line-height: 1.25; }
  .go { display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: ${options.style === 'pill' ? '999px' : '10px'}; background: ${background}; color: ${ink}; font-size: 14px; font-weight: 600; line-height: 1.2; }
  .go svg { flex: none; }
  .badge { position: absolute; top: 14px; left: 14px; padding: 5px 9px; border-radius: 999px; background: rgba(0,0,0,.55); font-size: 11px; font-weight: 600; letter-spacing: .04em; }
  @media (prefers-reduced-motion: reduce) { .strip { animation: none; } }
</style>
</head>
<body>
<a href="${escapeHtml(url)}" target="_blank" rel="noopener" aria-label="${escapeHtml(`${options.label}: ${name}`)}">
${picture}
<span class="badge">360°</span>
<span class="over">${options.showName ? `<strong>${escapeHtml(name)}</strong>` : ''}<span class="go">${icon}${escapeHtml(options.label)}</span></span>
</a>
</body>
</html>
`
}
