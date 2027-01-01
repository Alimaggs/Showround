import * as THREE from 'three'
import JSZip from 'jszip'
import threeSource from '../node_modules/three/build/three.module.min.js?raw'
import threeCoreSource from '../node_modules/three/build/three.core.min.js?raw'
import { embedHtml, exportReadme, plainCredit, playerHtml, playerScript, playerStyles, withPlainBranding } from './export-player.js'
import { defaultHotspotIcon, defaultInfoIcon, pinIcons, pinIconSvg } from './pin-icons.js'
import { defaultTheme, inkFor, normalizeHex, pinStyle, presetColors, themeFrom } from './pin-colors.js'
import { compressedFrom, parseTourZip, refFrom, refsFrom, viewFrom, viewLimitFrom } from './tour-format.js'
import { deleteMedia, loadProject, putMedia, saveProject } from './project-store.js'
import { compressPhoto, exportSizes, formatBytes, jpegNameFor, republishedPhoto } from './compress-photo.js'
import { deleteTour, fetchAccount, fetchPlans, listTours, openBilling, publishEnabled, startCheckout, publishTour, requestSignInLink, signInWithLink, signOut, storedSession } from './publish.js'
import { buttonCode, buttonStyles, cardCode, defaultShare, shareOptions, teaserAddress, teaserCode } from './share-code.js'
import { cardShapes, renderTourCards, renderTourStrip } from './tour-card.js'
import { currentRelease, releases } from './changelog.js'
import chaosCreatedLogo from './assets/chaos-created-logo.png'
import './style.css'

// New scenes are photos only for now. Video scenes still play, edit, import
// and export, so a tour made before this, or a backup that contains video,
// opens exactly as it did. Set this to true to take new videos again.
const VIDEO_UPLOADS = false

const icons = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7V5Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  upload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5 5 5M5 15v4h14v-4"/></svg>',
  hotspot: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/></svg>',
  export: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v12m0 0 5-5m-5 5-5-5M5 19h14"/></svg>',
  publish: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1 .5 8.47M12 20v-8m0 0-3 3m3-3 3 3"/></svg>',
  embed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.6 4.5l-3.2 15"/></svg>',
  shrink: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l6 6m0-5v5H5M20 20l-6-6m0 5v-5h5"/></svg>',
  import: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V8m0 0 5 5m-5-5-5 5M5 4h14"/></svg>',
  compass: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h9M19 18h1"/><circle cx="16" cy="6" r="2.2"/><circle cx="10" cy="12" r="2.2"/><circle cx="16" cy="18" r="2.2"/></svg>',
  megaphone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.6v4.8a1.6 1.6 0 0 0 1.6 1.6h2.2l7.6 4.3V3.7L7.8 8H5.6A1.6 1.6 0 0 0 4 9.6z"/><path d="M7.8 16v3a2 2 0 0 0 4 0v-.9M19 9.4a4.2 4.2 0 0 1 0 5.2"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3zM14.5 7.5l3 3"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/><path d="M4 4l16 16"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>',
  camera360: '<svg class="orbit-mark" viewBox="0 0 40 40" aria-hidden="true"><g transform="rotate(-15 20 20)"><path class="orbit-arc" d="M29.83 13.12A12 12 0 1 0 20 32"/><path class="orbit-head" d="M19.5 26.3 27.6 32 19.5 37.7Z"/></g><circle class="orbit-core" cx="20" cy="20" r="3.6"/></svg>',
}

const state = {
  projectName: 'Untitled tour',
  scenes: [],
  activeSceneId: null,
  activeHotspotId: null,
  addingType: null,
  previewMode: false,
  pendingPoint: null,
  pendingIcon: defaultHotspotIcon,
  theme: { ...defaultTheme },
  // Which scene a tour opens on, and which way it faces. Null means the first
  // scene in the list, facing the default direction, which is how every tour
  // behaved before these existed.
  entrySceneId: null,
  entryView: null,
  // Set while the author is turning the viewer to choose a direction.
  pickingView: null,
  renamingSceneId: null,
  // Set when the tour was opened from a compressed export, so its photos are
  // reduced copies rather than the originals. Null otherwise.
  compressed: null,
  exportSize: 'standard',
  // Every scene has a reference whether or not they are on show. This only
  // decides if the Scenes list and exported tours display them.
  showRefs: false,
  // True when exported tours carry a small credit line in place of the
  // Showround logo and the showround.app link.
  plainBranding: false,
  // References that belonged to deleted scenes and must not be issued again.
  retiredRefs: [],
  // The hosted tour this project was last published to, so that publishing
  // again offers to update it. Null until then.
  publishedId: null,
  // The scene and direction the tour's photo card is taken from, or null for
  // where the tour starts. And how its link button was last styled.
  cardView: null,
  share: { ...defaultShare },
  pendingImport: null,
  renderer: null,
}

document.querySelector('#app').innerHTML = `
  <header class="topbar">
    <div class="brand-group">
      <a class="brand" href="../" aria-label="Showround home">
        <span class="brand-mark">${icons.camera360}</span>
        <span class="brand-lockup">
          <span class="brand-name">SHOW<span>ROUND</span></span>
          <span class="brand-endorsement">by Chaos Created</span>
        </span>
      </a>
      <a class="maker-logo" href="https://chaoscreated.co.uk" target="_blank" rel="noopener" aria-label="Chaos Created website">
        <img src="${chaosCreatedLogo}" alt="Chaos Created" width="100" height="36">
      </a>
    </div>
    <div class="project-title">
      <input id="project-name" value="${state.projectName}" aria-label="Project name">
      <span class="save-state" id="save-state"><i></i> <span id="save-state-text">Saved in this browser</span></span>
    </div>
    <div class="top-actions">
      <button class="button secondary" id="preview-tour">Preview</button>
      <button class="button secondary" id="embed-tour">${icons.embed} Embed</button>
      <button class="button secondary" id="import-tour">${icons.import} Import</button>
      <button class="button secondary" id="backup-tour" title="Export the tour at full quality, to keep or to carry on editing later">${icons.export} Back up</button>
      <button class="button ${publishEnabled ? 'secondary' : 'primary'}" id="compress-tour" title="Export a smaller copy of the tour for your website">${icons.shrink} Compress and export</button>
      <button class="button publish" id="publish-tour" title="Host the tour and get a link to share" ${publishEnabled ? '' : 'hidden'}>${icons.publish} Publish</button>
      <button class="icon-button account-button" id="account-button" aria-label="Sign in" title="Sign in" ${publishEnabled ? '' : 'hidden'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/></svg></button>
      <button class="icon-button whats-new-button" id="whats-new" aria-label="What's new in Showround">${icons.megaphone}</button>
      <button class="icon-button" id="tour-settings" aria-label="Tour settings">${icons.settings}</button>
    </div>
  </header>

  <main class="workspace">
    <aside class="sidebar">
      <div class="sidebar-heading">
        <div>
          <span class="eyebrow">Tour content</span>
          <h2>Scenes <span id="scene-count">0</span></h2>
        </div>
        <button class="icon-button compact" id="add-scenes" aria-label="Add 360° photos">${icons.plus}</button>
      </div>
      <input id="media-input" type="file" accept="${VIDEO_UPLOADS ? 'video/*,' : ''}image/*" multiple hidden>
      <input id="import-input" type="file" accept=".zip,application/zip" hidden>
      <div class="scene-list" id="scene-list"></div>
      <button class="upload-card" id="upload-card">
        <span class="upload-icon">${icons.upload}</span>
        <span><strong>Add 360° photos</strong><small>JPG or PNG. Video is coming later.</small></span>
      </button>
      <div class="sidebar-tip">
        <span>${icons.hotspot}</span>
        <p><strong>Build your journey</strong>Link scenes with interactive hotspots.</p>
      </div>
    </aside>

    <section class="stage">
      <div class="stage-toolbar">
        <div class="breadcrumb">
          <span class="muted">Scenes</span>${icons.chevron}<strong id="active-scene-name">No scene selected</strong>
        </div>
        <div class="interaction-tools">
          <button class="button view-button" id="set-start-view" disabled title="Choose which way the tour faces when it opens">${icons.compass} Starting view</button>
          <button class="button info-button" id="add-info" disabled>i&nbsp; Add info</button>
          <button class="button hotspot-button" id="add-hotspot" disabled>${icons.hotspot} Add hotspot</button>
        </div>
      </div>

      <div class="viewer-shell" id="viewer-shell">
        <div id="viewer"></div>
        <div class="empty-viewer" id="empty-viewer">
          <span class="empty-orbit">${icons.camera360}</span>
          <h1>Turn 360° photos into a journey</h1>
          <p>Upload 360° photos, then connect scenes with interactive hotspots.</p>
          <button class="button primary large" id="empty-upload">${icons.upload} Upload photos</button>
        </div>
        <div class="drop-overlay" id="drop-overlay">${icons.upload}<strong>Drop 360° photos to add scenes</strong></div>
        <div class="hotspot-layer" id="hotspot-layer"></div>
        <div class="off-limits" id="off-limits" hidden>Visitors cannot turn this far</div>
        <div class="add-instruction" id="add-instruction">Click anywhere to place the hotspot <kbd>Esc</kbd> to cancel</div>
        <div class="view-picker" id="view-picker" hidden>
          <p id="view-picker-text">Turn the view, then choose Use this view.</p>
          <div class="view-picker-actions">
            <button class="button secondary" id="view-picker-cancel" type="button">Cancel</button>
            <button class="button secondary" id="view-picker-default" type="button">Use the default</button>
            <button class="button primary" id="view-picker-use" type="button">Use this view</button>
          </div>
        </div>
        <span class="view-crosshair" id="view-crosshair" aria-hidden="true" hidden></span>
        <div class="view-hint" id="view-hint"><span>↔</span> Drag to look around</div>
      </div>

      <div class="timeline-panel still" id="timeline-panel">
        <div class="player-controls">
          <button class="play-button" id="play" disabled>${icons.play}</button>
          <span id="current-time">00:00</span>
          <div class="scrubber" id="scrubber"><div class="scrubber-fill" id="scrubber-fill"></div><div class="scrubber-markers" id="scrubber-markers"></div></div>
          <span id="duration">00:00</span>
        </div>
        <div class="timeline-details">
          <div class="scene-meta">
            <span class="scene-thumb mini" id="timeline-thumb"><span>360°</span></span>
            <div><strong id="timeline-title">Choose a scene</strong><small id="timeline-info">Upload photos to get started</small></div>
          </div>
          <div class="hotspot-summary"><span id="hotspot-count">0 interactions</span><small>Interactions remain visible throughout the scene</small></div>
        </div>
      </div>
    </section>

    <aside class="inspector">
      <div class="inspector-empty" id="inspector-empty">
        <span>${icons.hotspot}</span>
        <h3 id="inspector-overview-title">No scene selected</h3>
        <p id="inspector-overview-copy">Choose a scene to view and edit its interactions.</p>
        <div class="interaction-index" id="interaction-index"></div>
        <div class="scene-look" id="scene-look" hidden>
          <span class="pin-field-title">Look around</span>
          <div class="segmented" id="look-choices">
            <button type="button" data-look="full">Full circle</button>
            <button type="button" data-look="half">Half</button>
            <button type="button" data-look="fixed">Fixed</button>
          </div>
          <small class="field-hint" id="look-hint"></small>
          <button class="text-button" id="look-recentre" type="button" hidden>Re-centre on this view</button>
          <p class="look-warning" id="look-warning" hidden></p>
          <span class="pin-field-title scene-menu-title">Scene menu</span>
          <label class="toggle-row"><input type="checkbox" id="scene-in-menu"> <span>Show in the scene menu</span></label>
          <small class="field-hint">Turn off for corridors and landings. Visitors still reach them through hotspots.</small>
        </div>
      </div>
      <div class="inspector-content" id="inspector-content" hidden>
        <div class="inspector-header">
          <div><span class="eyebrow">Interaction</span><h2 id="interaction-settings-title">Hotspot settings</h2></div>
          <button class="icon-button compact" id="close-inspector">${icons.close}</button>
        </div>
        <label><span id="interaction-label-title">Label</span><input id="hotspot-label" maxlength="60" placeholder="e.g. Enter the kitchen"></label>
        <label id="hotspot-description-wrap" hidden>Information<textarea id="hotspot-description" maxlength="240" rows="5" placeholder="Add a couple of sentences about this point."></textarea><small class="char-count" id="hotspot-description-count"></small></label>
        <label id="hotspot-target-wrap">Link to scene<select id="hotspot-target"></select></label>
        <div class="view-field" id="arrival-view-wrap">
          <span class="pin-field-title">Arrival view</span>
          <div class="view-row">
            <span class="view-status" id="arrival-view-status">Default</span>
            <button class="button secondary compact-button" id="arrival-view-choose" type="button">Choose</button>
            <button class="text-button" id="arrival-view-reset" type="button">Reset</button>
          </div>
          <small class="field-hint">Which way visitors face when this hotspot takes them to the next scene.</small>
        </div>
        <label>Placed at<input id="hotspot-time" type="text" readonly></label>
        <div class="pin-field">
          <span class="pin-field-title">Icon</span>
          <input class="icon-search" type="search" placeholder="Search icons" aria-label="Search icons" data-icon-search="hotspot-icon-picker" autocomplete="off">
          <div class="icon-picker" id="hotspot-icon-picker"></div>
        </div>
        <div class="position-readout"><span>View position</span><code id="hotspot-position">0°, 0°</code></div>
        <button class="delete-button" id="delete-hotspot">Delete hotspot</button>
      </div>
    </aside>
  </main>

  <dialog id="hotspot-dialog">
    <form method="dialog">
      <div class="dialog-icon">${icons.hotspot}</div>
      <h2>Create a hotspot</h2>
      <p>Choose where visitors go when they select this point.</p>
      <label>Hotspot label<input id="new-hotspot-label" maxlength="50" placeholder="e.g. Go to the kitchen" autofocus></label>
      <label>Destination scene<select id="new-hotspot-target"></select></label>
      <div class="pin-field">
        <span class="pin-field-title">Icon</span>
        <input class="icon-search" type="search" placeholder="Search icons" aria-label="Search icons" data-icon-search="new-hotspot-icon-picker" autocomplete="off">
        <div class="icon-picker" id="new-hotspot-icon-picker"></div>
      </div>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Cancel</button>
        <button class="button primary" id="confirm-hotspot" value="default">Create hotspot</button>
      </div>
    </form>
  </dialog>
  <dialog id="info-dialog">
    <form method="dialog">
      <div class="dialog-icon info-dialog-icon">i</div>
      <h2>Create an info point</h2>
      <p>Add context visitors can reveal without leaving the scene.</p>
      <label>Title<input id="new-info-title" maxlength="60" placeholder="e.g. Original oak staircase"></label>
      <label>Information<textarea id="new-info-description" maxlength="240" rows="5" placeholder="Add a couple of sentences about this point."></textarea><small class="char-count" id="new-info-description-count"></small></label>
      <div class="pin-field">
        <span class="pin-field-title">Icon</span>
        <input class="icon-search" type="search" placeholder="Search icons" aria-label="Search icons" data-icon-search="new-info-icon-picker" autocomplete="off">
        <div class="icon-picker" id="new-info-icon-picker"></div>
      </div>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Cancel</button>
        <button class="button primary" id="confirm-info" value="default">Create info point</button>
      </div>
    </form>
  </dialog>
  <dialog id="embed-dialog">
    <form method="dialog">
      <div class="dialog-icon">${icons.embed}</div>
      <h2>Embed this tour</h2>
      <p>Export the tour, upload the whole folder to your web host, then paste this code where you want the tour to appear.</p>
      <label>Where the tour folder will live<input id="embed-base" placeholder="https://example.com/tours/my-tour" autocomplete="off" spellcheck="false"></label>
      <div class="field-row">
        <label>Width<input id="embed-width" value="100%" autocomplete="off"></label>
        <label>Height<input id="embed-height" value="600" autocomplete="off"></label>
      </div>
      <label>Embed code<textarea id="embed-code" rows="4" readonly spellcheck="false"></textarea></label>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Close</button>
        <button class="button primary" id="copy-embed" value="default">Copy code</button>
      </div>
    </form>
  </dialog>
  <dialog id="account-dialog">
    <form method="dialog">
      <div class="dialog-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="20" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.2-3.6 4-5.500 7.5-5.5s6.3 1.9 7.5 5.5"/></svg></div>
      <h2 id="account-title">Your account</h2>
      <div id="account-body"></div>
      <p class="publish-status" id="account-status" hidden></p>
      <div class="dialog-actions">
        <button class="button secondary danger-text" type="button" id="account-sign-out" hidden>Sign out</button>
        <button class="button secondary" value="cancel">Close</button>
      </div>
    </form>
  </dialog>
  <dialog id="replace-dialog">
    <form method="dialog">
      <div class="dialog-icon danger">${icons.import}</div>
      <h2>Replace this tour?</h2>
      <p id="replace-copy"></p>
      <p class="dialog-warning" id="replace-warning" role="alert"></p>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Keep editing</button>
        <button class="button primary" type="button" id="backup-before-replace">${icons.export} Back up first</button>
        <button class="button" id="confirm-replace" value="default"></button>
      </div>
    </form>
  </dialog>
  <dialog id="settings-dialog">
    <form method="dialog">
      <div class="dialog-icon">${icons.settings}</div>
      <h2>Tour settings</h2>
      <p>Pin colours apply to every interaction in this tour. Pick a preset or type any hex code.</p>
      <div class="theme-field">
        <span class="pin-field-title">Hotspots</span>
        <div class="color-picker" id="hotspot-swatches"></div>
        <div class="color-custom">
          <span class="color-preview" id="hotspot-preview"></span>
          <input id="hotspot-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hotspot colour hex code">
        </div>
      </div>
      <div class="theme-field">
        <span class="pin-field-title">Info points</span>
        <div class="color-picker" id="info-swatches"></div>
        <div class="color-custom">
          <span class="color-preview" id="info-preview"></span>
          <input id="info-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Info point colour hex code">
        </div>
      </div>
      <div class="theme-field settings-refs">
        <span class="pin-field-title">Reference numbers</span>
        <label class="toggle-row"><input type="checkbox" id="show-refs"> <span>Show reference numbers</span></label>
        <small class="field-hint">Every scene has a short reference, such as K47, that a client can quote in their notes. When this is on it appears in the Scenes list and in tours you export. Turn it off before exporting the finished tour.</small>
      </div>
      <div class="theme-field settings-refs" data-owner-only hidden>
        <span class="pin-field-title">Branding</span>
        <label class="toggle-row"><input type="checkbox" id="settings-plain-branding" data-plain-branding> <span>Hide Showround branding</span></label>
        <small class="field-hint">Replaces the Showround logo on exported tours with one small line: ${plainCredit}.</small>
      </div>
      <div class="theme-field settings-reset">
        <span class="pin-field-title">Start again</span>
        <button class="text-button" id="new-tour" type="button">Start a new tour</button>
        <small class="field-hint">Your tour is saved in this browser as you work. Starting a new one clears it, so export it first if you want to keep it.</small>
      </div>
      <div class="dialog-actions">
        <button class="button primary" value="default">Done</button>
      </div>
    </form>
  </dialog>
  <dialog id="compress-dialog">
    <form method="dialog">
      <div class="dialog-icon">${icons.shrink}</div>
      <h2>Compress and export</h2>
      <p>Exports a smaller copy of the tour for your website. The photos in the editor stay at full quality.</p>
      <span class="pin-field-title">Photo size</span>
      <div class="size-choices" id="size-choices">
        <button class="size-choice" type="button" data-size="standard"><strong>Standard</strong><small>4096 pixels wide. Right for phones and most websites.</small></button>
        <button class="size-choice" type="button" data-size="high"><strong>High</strong><small>6144 pixels wide. Sharper on large screens.</small></button>
      </div>
      <dl class="size-summary" aria-live="polite">
        <div><dt>Full quality</dt><dd id="size-full"></dd></div>
        <div><dt>Compressed</dt><dd id="size-compressed"></dd></div>
      </dl>
      <div class="export-option" data-owner-only hidden>
        <label class="toggle-row"><input type="checkbox" id="compress-plain-branding" data-plain-branding> <span>Hide Showround branding</span></label>
        <small class="field-hint">Replaces the Showround logo on exported tours with one small line: ${plainCredit}.</small>
      </div>
      <p class="dialog-note" id="compress-video-note" hidden></p>
      <p class="dialog-note" id="compress-source-note" hidden>This tour was opened from a compressed export, so its photos have already been reduced once.</p>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Cancel</button>
        <button class="button primary" id="confirm-compress" value="default">Export</button>
      </div>
    </form>
  </dialog>
  <dialog id="publish-dialog">
    <form method="dialog">
      <div class="dialog-icon">${icons.publish}</div>
      <h2>Publish this tour</h2>
      <p>Hosts the tour and gives you a link to share. Photos are saved again for the web, with camera and location details removed.</p>
      <div class="signin" id="publish-signin" hidden>
        <ul class="publish-pitch">
          <li>A link to share and code to embed, with nothing to upload to your own website</li>
          <li>Buttons, photo cards and a moving preview that open the tour</li>
          <li>Update a tour and everywhere it is shared shows the new version</li>
        </ul>
        <p class="trial-offer" id="trial-offer" hidden><strong>Try it free for 14 days.</strong> One tour of up to five scenes, and no card needed. Enter your email to start.</p>
        <label>Your email address<input id="signin-email" type="email" autocomplete="email" spellcheck="false"></label>
        <button class="button publish" type="button" id="send-signin-link">Email me a sign-in link</button>
        <small class="field-hint">There is no password. You are emailed a link, and opening it on this device signs you in.</small>
        <small class="field-hint" id="plans-from" hidden></small>
      </div>
      <div class="account-line" id="publish-account" hidden>
        <span id="account-summary"></span>
        <a class="text-button" id="manage-accounts" href="../admin/" target="_blank" rel="noopener" hidden>Accounts</a>
        <button class="text-button" type="button" id="sign-out">Sign out</button>
      </div>
      <div class="plan-panel" id="plan-panel" hidden>
        <strong id="plan-headline"></strong>
        <span id="plan-detail"></span>
        <div class="plan-choices" id="plan-choices"></div>
        <button class="button secondary" type="button" id="manage-billing" hidden>Manage billing</button>
        <small class="field-hint" id="plan-footnote"></small>
      </div>
      <div id="publish-fields">
      <label>Publish as<select id="publish-target"><option value="">A new tour</option></select></label>
      <small class="field-hint publish-target-hint" id="publish-target-hint"></small>
      <div class="export-option" data-owner-only hidden>
        <label class="toggle-row"><input type="checkbox" id="publish-plain-branding" data-plain-branding> <span>Hide Showround branding</span></label>
      </div>
      <small class="field-hint" id="publish-branding-hint" hidden></small>
      <label>Photo for links and previews<select id="card-source"></select></label>
      <small class="field-hint publish-target-hint">A picture of the tour, used on the photo card for your website and when the link is shared. To choose it, turn a scene to face what you want before you open Publish.</small>
      <p class="dialog-note" id="publish-size-note"></p>
      </div>
      <p class="publish-status" id="publish-status" role="status" hidden></p>
      <div class="publish-result" id="publish-result" hidden>
        <label>Link to share<input id="publish-link" readonly spellcheck="false"></label>
        <div class="publish-result-actions">
          <button class="text-button" type="button" id="copy-publish-link">Copy link</button>
          <a class="text-button" id="open-publish-link" target="_blank" rel="noopener">Open tour</a>
        </div>
        <h3 class="share-heading">Add it to your website</h3>
        <div class="segmented" id="share-kinds" role="group" aria-label="What to add to your website">
          <button type="button" data-share="button">Button</button>
          <button type="button" data-share="card">Photo card</button>
          <button type="button" data-share="teaser">Live teaser</button>
          <button type="button" data-share="embed">Whole tour</button>
        </div>
        <p class="field-hint share-hint" id="share-hint"></p>
        <div class="share-options" id="share-options">
          <label>Wording<input id="share-label" maxlength="60" spellcheck="true"></label>
          <label>Style<select id="share-style">${Object.values(buttonStyles).map((style) => `<option value="${style.key}">${style.label}</option>`).join('')}</select></label>
          <label id="share-shape-field">Shape<select id="share-shape">${Object.values(cardShapes).map((shape) => `<option value="${shape.key}">${shape.label}</option>`).join('')}</select></label>
          <label>Colour<input id="share-color" type="color"></label>
          <label class="toggle-row" id="share-name-field"><input type="checkbox" id="share-name"> <span>Show the tour's name</span></label>
        </div>
        <div class="share-preview" id="share-preview" hidden></div>
        <label id="share-code-field">Code to paste into your website<textarea id="share-code" rows="3" readonly spellcheck="false"></textarea></label>
        <div class="publish-result-actions">
          <button class="text-button" type="button" id="copy-share-code">Copy code</button>
        </div>
      </div>
      <details class="published-tours" id="published-tours">
        <summary>Published tours <span id="published-count"></span></summary>
        <div id="published-list"></div>
      </details>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Close</button>
        <button class="button primary" id="confirm-publish" type="button">Publish</button>
      </div>
    </form>
  </dialog>
  <dialog id="confirm-dialog">
    <form method="dialog">
      <div class="dialog-icon danger">${icons.trash}</div>
      <h2 id="confirm-title"></h2>
      <p id="confirm-copy"></p>
      <div class="dialog-actions">
        <button class="button secondary" value="cancel">Cancel</button>
        <button class="button primary" id="confirm-action" value="default"></button>
      </div>
    </form>
  </dialog>
  <dialog id="whats-new-dialog">
    <form method="dialog">
      <div class="dialog-icon">${icons.megaphone}</div>
      <h2>What's new</h2>
      <p>You are running Showround <strong id="whats-new-version"></strong>.</p>
      <div class="release-list" id="release-list"></div>
      <div class="dialog-actions">
        <button class="button primary" value="default">Got it</button>
      </div>
    </form>
  </dialog>
  <div class="toast" id="toast"></div>
`

const $ = (selector) => document.querySelector(selector)
const video = document.createElement('video')
video.crossOrigin = 'anonymous'
video.playsInline = true
video.preload = 'metadata'

function uid() {
  return crypto.randomUUID()
}

function activeScene() {
  return state.scenes.find((scene) => scene.id === state.activeSceneId)
}

function activeHotspot() {
  return activeScene()?.hotspots.find((hotspot) => hotspot.id === state.activeHotspotId)
}

function formatTime(seconds = 0) {
  if (!Number.isFinite(seconds)) return '00:00'
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function escapeHtml(value) {
  const element = document.createElement('span')
  element.textContent = value
  return element.innerHTML
}

const SEEN_VERSION_KEY = 'showround:last-seen-version'

function lastSeenVersion() {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY)
  } catch {
    return null
  }
}

function markReleaseSeen() {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, currentRelease.version)
  } catch {
    // Private browsing and blocked site data both throw here. The badge just
    // reappears next visit, which is harmless.
  }
}

function formatReleaseDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function renderReleases() {
  $('#whats-new-version').textContent = `v${currentRelease.version}`
  $('#release-list').innerHTML = releases.map((release, index) => `
    <section class="release${index === 0 ? ' current' : ''}">
      <div class="release-head">
        <span class="release-version">v${escapeHtml(release.version)}</span>
        <time datetime="${escapeAttr(release.date)}">${escapeHtml(formatReleaseDate(release.date))}</time>
      </div>
      <h3>${escapeHtml(release.title)}</h3>
      <ul>${release.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul>
    </section>
  `).join('')
}

function refreshWhatsNewBadge() {
  $('#whats-new').classList.toggle('unseen', lastSeenVersion() !== currentRelease.version)
}

function openWhatsNew() {
  renderReleases()
  markReleaseSeen()
  refreshWhatsNewBadge()
  $('#whats-new-dialog').showModal()
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, '&quot;')
}

function iconFor(interaction) {
  return interaction?.icon || (interaction?.type === 'info' ? defaultInfoIcon : defaultHotspotIcon)
}

function themeColorFor(interaction) {
  return interaction?.type === 'info' ? state.theme.info : state.theme.hotspot
}

function renderThemeControls() {
  ;['hotspot', 'info'].forEach((kind) => {
    const current = state.theme[kind]
    $(`#${kind}-swatches`).innerHTML = presetColors.map((preset) => `
      <button type="button" class="color-choice ${preset.value === current ? 'selected' : ''}" data-color="${preset.value}" title="${preset.label}" aria-label="${preset.label}" aria-pressed="${preset.value === current}"><span style="background:${preset.value}"></span></button>
    `).join('')

    // Leave the field alone while it is being typed into, otherwise rewriting
    // the value fights the person editing it.
    const field = $(`#${kind}-hex`)
    if (document.activeElement !== field) {
      field.value = current
      field.classList.remove('invalid')
    }

    const preview = $(`#${kind}-preview`)
    preview.setAttribute('style', pinStyle(current))
    preview.innerHTML = pinIconSvg(kind === 'info' ? defaultInfoIcon : defaultHotspotIcon)
  })
}

function applyThemeColor(kind, value) {
  const color = normalizeHex(value)
  if (!color) return false
  state.theme[kind] = color
  renderThemeControls()
  renderHotspots()
  renderInspectorOverview()
  return true
}

// The same choice is offered in Tour settings and in the export dialog.
function syncBrandingToggles() {
  document.querySelectorAll('[data-plain-branding]').forEach((input) => { input.checked = state.plainBranding })
}

function openSettings() {
  renderThemeControls()
  $('#show-refs').checked = state.showRefs
  syncBrandingToggles()
  $('#settings-dialog').showModal()
}

function renderIconPicker(container, selected) {
  container.innerHTML = Object.entries(pinIcons).map(([name, icon]) => `
    <button type="button" class="icon-choice ${name === selected ? 'selected' : ''}" data-icon="${name}" data-search="${icon.label.toLowerCase()} ${name}" title="${icon.label}" aria-label="${icon.label}" aria-pressed="${name === selected}">${pinIconSvg(name)}</button>
  `).join('')
  filterIconPicker(container)
}

// The selected icon always stays visible, so filtering never hides the
// current choice.
function filterIconPicker(container) {
  const query = (container.dataset.query || '').trim().toLowerCase()
  container.querySelectorAll('.icon-choice').forEach((choice) => {
    choice.hidden = Boolean(query) && !choice.dataset.search.includes(query) && !choice.classList.contains('selected')
  })
}

function resetIconSearch(container) {
  container.dataset.query = ''
  const field = document.querySelector(`[data-icon-search="${container.id}"]`)
  if (field) field.value = ''
}

function bindIconPicker(container, onPick) {
  container.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-icon]')
    if (!choice) return
    event.preventDefault()
    renderIconPicker(container, choice.dataset.icon)
    onPick(choice.dataset.icon)
  })
}

// An invisible maxlength just stops accepting keystrokes with no explanation,
// so each capped field shows how much room is left.
const charCounters = []

function bindCharCount(fieldSelector, counterSelector) {
  const field = $(fieldSelector)
  const counter = $(counterSelector)
  const limit = Number(field.getAttribute('maxlength'))
  const update = () => {
    counter.textContent = `${field.value.length} / ${limit}`
    counter.classList.toggle('near-limit', field.value.length >= limit - 25)
  }
  field.addEventListener('input', update)
  charCounters.push(update)
  update()
}

function refreshCharCounts() {
  charCounters.forEach((update) => update())
}

function notify(message) {
  const toast = $('#toast')
  toast.textContent = message
  toast.classList.add('visible')
  clearTimeout(notify.timeout)
  notify.timeout = setTimeout(() => toast.classList.remove('visible'), 2200)
}

function isPhotoScene(scene) {
  return scene?.kind === 'photo'
}

function sceneMeta(scene) {
  return isPhotoScene(scene) ? 'Photo' : formatTime(scene.duration)
}

function createPhotoThumbnail(url) {
  return new Promise((resolve) => {
    const image = new Image()
    image.addEventListener('load', () => {
      const canvas = document.createElement('canvas')
      canvas.width = 240
      canvas.height = 120
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.72))
    }, { once: true })
    image.addEventListener('error', () => resolve(''), { once: true })
    image.src = url
  })
}

function loadPhotoTexture(url, maxSize) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.addEventListener('load', () => {
      let source = image
      const largest = Math.max(image.naturalWidth, image.naturalHeight)
      if (maxSize && largest > maxSize) {
        const scale = maxSize / largest
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(image.naturalWidth * scale)
        canvas.height = Math.round(image.naturalHeight * scale)
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
        source = canvas
      }
      const texture = new THREE.Texture(source)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.needsUpdate = true
      resolve(texture)
    }, { once: true })
    image.addEventListener('error', () => reject(new Error('Image could not be loaded')), { once: true })
    image.src = url
  })
}

function createThumbnail(file, url) {
  return new Promise((resolve) => {
    const preview = document.createElement('video')
    preview.muted = true
    preview.preload = 'metadata'
    preview.src = url
    preview.addEventListener('loadeddata', () => {
      preview.currentTime = Math.min(1, preview.duration / 3 || 0)
    }, { once: true })
    preview.addEventListener('seeked', () => {
      const canvas = document.createElement('canvas')
      canvas.width = 240
      canvas.height = 120
      canvas.getContext('2d').drawImage(preview, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.72))
    }, { once: true })
    preview.addEventListener('error', () => resolve(''), { once: true })
    setTimeout(() => resolve(''), 3000)
  })
}

// Scene references, such as K47. Picked at random rather than counted up, so
// a reference says nothing about order and never has to change when scenes
// are moved. 24 letters by 90 numbers is 2,160 of them.
const REF_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

function newRef() {
  const taken = new Set([...state.scenes.map((scene) => scene.ref), ...state.retiredRefs])
  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const ref = REF_LETTERS[Math.floor(Math.random() * REF_LETTERS.length)] + String(10 + Math.floor(Math.random() * 90))
    if (!taken.has(ref)) return ref
  }
  // Only reachable once a tour has used almost every reference there is.
  return null
}

// Gives a reference to any scene without a usable one: tours made before
// references existed, and a second scene claiming a reference already taken.
function ensureRefs() {
  const seen = new Set()
  state.scenes.forEach((scene) => {
    scene.ref = refFrom(scene.ref)
    if (scene.ref && seen.has(scene.ref)) scene.ref = null
    if (scene.ref) seen.add(scene.ref)
  })
  state.scenes.forEach((scene) => { scene.ref ||= newRef() })
}

async function addFiles(files) {
  const all = [...files]
  const videos = all.filter((file) => file.type.startsWith('video/'))
  const media = all.filter((file) => file.type.startsWith('image/') || (VIDEO_UPLOADS && file.type.startsWith('video/')))
  const leftOut = VIDEO_UPLOADS ? 0 : videos.length
  if (!media.length) {
    notify(leftOut ? 'Video is coming later. For now, add 360° photos.'
      : VIDEO_UPLOADS ? 'Choose one or more 360° videos or photos' : 'Choose one or more 360° photos')
    return
  }

  for (const file of media) {
    const url = URL.createObjectURL(file)
    const kind = file.type.startsWith('image/') ? 'photo' : 'video'
    const scene = {
      id: uid(),
      ref: newRef(),
      kind,
      name: file.name.replace(/\.[^.]+$/, ''),
      fileName: file.name,
      file,
      url,
      thumbnail: '',
      duration: 0,
      hotspots: [],
    }
    state.scenes.push(scene)
    scene.thumbnail = kind === 'photo' ? await createPhotoThumbnail(url) : await createThumbnail(file, url)
  }

  if (!state.activeSceneId) selectScene(state.scenes[0].id)
  renderScenes()
  notify(`${media.length} scene${media.length === 1 ? '' : 's'} added`
    + (leftOut ? `. Video is coming later, so ${leftOut === 1 ? 'the video was' : `${leftOut} videos were`} left out.` : ''))
}

function renderScenes() {
  $('#scene-count').textContent = state.scenes.length
  $('#scene-list').innerHTML = state.scenes.map((scene, index) => {
    const thumb = `
      <span class="scene-thumb" ${scene.thumbnail ? `style="background-image:url('${scene.thumbnail}')"` : ''}>
        <span>${isPhotoScene(scene) ? 'Photo' : '360°'}</span>
        ${scene.viewLimit ? `<em class="scene-limit" title="Visitors cannot turn all the way round">${scene.viewLimit.range ? `${scene.viewLimit.range}°` : 'Fixed'}</em>` : ''}
        <b>${index + 1}</b>
        ${scene.hideFromMenu ? `<i class="scene-off-menu" title="Hidden from the scene menu">${icons.eyeOff}</i>` : ''}
      </span>`
    const meta = `<small>${sceneMeta(scene)} · ${scene.hotspots.length} interaction${scene.hotspots.length === 1 ? '' : 's'}</small>`
    // An input cannot sit inside a button, so a row being renamed swaps its
    // button for a plain container until the name is saved or abandoned.
    if (scene.id === state.renamingSceneId) {
      return `
        <div class="scene-item is-renaming ${scene.id === state.activeSceneId ? 'active' : ''}">
          <div class="scene-open">
            ${thumb}
            <span class="scene-copy">
              <input class="scene-name-input" data-rename-input="${scene.id}" value="${escapeHtml(scene.name)}" maxlength="${SCENE_NAME_LIMIT}" aria-label="Scene name" spellcheck="false">
              <small>Enter to save, Esc to cancel</small>
            </span>
          </div>
        </div>`
    }
    return `
      <div class="scene-item ${scene.id === state.activeSceneId ? 'active' : ''} ${scene.hideFromMenu ? 'off-menu' : ''}">
        <button class="scene-open" data-scene="${scene.id}">
          ${thumb}
          <span class="scene-copy">
            <strong>${state.showRefs && scene.ref ? `<span class="scene-ref">${scene.ref}</span>` : ''}${escapeHtml(scene.name)}</strong>
            ${meta}
          </span>
        </button>
        <span class="scene-actions">
          <button class="scene-menu-toggle" data-menu-scene="${scene.id}" aria-pressed="${!scene.hideFromMenu}" aria-label="${scene.hideFromMenu ? 'Show' : 'Hide'} ${escapeHtml(scene.name)} in the scene menu" title="${scene.hideFromMenu ? 'Show in the scene menu' : 'Hide from the scene menu'}">
            ${scene.hideFromMenu ? icons.eyeOff : icons.eye}
          </button>
          <button class="scene-rename" data-rename-scene="${scene.id}" aria-label="Rename ${escapeHtml(scene.name)}" title="Rename">
            ${icons.pencil}
          </button>
          <button class="scene-delete" data-delete-scene="${scene.id}" aria-label="Delete ${escapeHtml(scene.name)}" title="Delete">
            ${icons.trash}
          </button>
        </span>
      </div>`
  }).join('')

  $('#upload-card').classList.toggle('with-scenes', state.scenes.length > 0)

  const input = document.querySelector('[data-rename-input]')
  if (input) {
    input.focus()
    input.select()
  }
}

const SCENE_NAME_LIMIT = 60

// The file name follows the scene name, so a renamed scene exports as, say,
// media/front-garden.jpg. It keeps the original extension because that is what
// tells the browser how to read the file.
function fileNameFor(name, previousFileName) {
  const extension = (previousFileName.match(/\.[a-zA-Z0-9]+$/) || [''])[0].toLowerCase()
  const stem = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${stem || 'scene'}${extension}`
}

// Whether a scene is listed in the published tour's scene menu. A tour with
// corridors and landings between its rooms reads better with only the rooms
// on the menu. A hidden scene is still part of the tour and is reached the
// way a visitor would walk there, through a hotspot.
function toggleSceneInMenu(id) {
  const scene = state.scenes.find((item) => item.id === id)
  if (!scene || state.previewMode) return
  scene.hideFromMenu = !scene.hideFromMenu
  renderScenes()
  renderLookControl()
  if (!scene.hideFromMenu) {
    notify(`${scene.name} is back on the scene menu`)
    return
  }
  const reachable = id === entrySceneId() || state.scenes.some((item) => (
    item.id !== id && item.hotspots.some((hotspot) => hotspot.targetSceneId === id)
  ))
  notify(reachable
    ? `${scene.name} is hidden from the scene menu. Visitors reach it through hotspots.`
    : `${scene.name} is hidden from the scene menu. No hotspot leads to it yet, so visitors cannot reach it.`)
}

function startRenameScene(id) {
  if (state.previewMode || !state.scenes.some((scene) => scene.id === id)) return
  state.renamingSceneId = id
  renderScenes()
}

function finishRenameScene(save) {
  const id = state.renamingSceneId
  if (!id) return
  const input = document.querySelector('[data-rename-input]')
  const scene = state.scenes.find((item) => item.id === id)
  // Cleared before re-rendering so the blur that follows removing the input
  // finds nothing left to save.
  state.renamingSceneId = null
  const name = input?.value.replace(/\s+/g, ' ').trim().slice(0, SCENE_NAME_LIMIT)
  if (save && scene && name && name !== scene.name) {
    scene.name = name
    scene.fileName = fileNameFor(name, scene.fileName)
    document.querySelectorAll(`option[value="${id}"]`).forEach((option) => { option.textContent = name })
    if (id === state.activeSceneId) {
      $('#active-scene-name').textContent = scene.name
      $('#timeline-title').textContent = scene.name
      $('#timeline-info').textContent = scene.fileName
      $('#inspector-overview-title').textContent = scene.name
    }
    notify(`Renamed to ${name}`)
  }
  renderScenes()
}

// One dialog for every "are you sure", since each of them throws something
// away for good.
let pendingConfirm = null

function askConfirm({ title, copy, action, onConfirm }) {
  $('#confirm-title').textContent = title
  $('#confirm-copy').textContent = copy
  $('#confirm-action').textContent = action
  pendingConfirm = onConfirm
  $('#confirm-dialog').showModal()
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function requestDeleteScene(id) {
  const scene = state.scenes.find((item) => item.id === id)
  if (!scene || state.previewMode || state.pickingView) return
  const linksIn = state.scenes
    .filter((item) => item.id !== id)
    .reduce((count, item) => count + item.hotspots.filter((hotspot) => hotspot.targetSceneId === id).length, 0)
  let copy = scene.hotspots.length
    ? `This removes the scene and its ${plural(scene.hotspots.length, 'interaction')} from the tour.`
    : 'This removes the scene from the tour.'
  if (linksIn) copy += ` ${linksIn === 1 ? 'The hotspot' : `The ${linksIn} hotspots`} in other scenes that ${linksIn === 1 ? 'leads' : 'lead'} here will be removed too.`
  askConfirm({
    title: `Delete ${scene.name}?`,
    copy: `${copy} There is no way to undo this.`,
    action: 'Delete scene',
    onConfirm: () => deleteScene(id),
  })
}

function deleteScene(id) {
  const index = state.scenes.findIndex((item) => item.id === id)
  if (index < 0) return
  const scene = state.scenes[index]
  // Read before the scene goes, because with no entry scene set the first in
  // the list is the entry.
  const wasEntry = entrySceneId() === id
  state.renamingSceneId = null
  state.scenes.splice(index, 1)
  if (scene.ref) state.retiredRefs.push(scene.ref)
  // A hotspot with nowhere to go is no use to a visitor, so links into the
  // deleted scene go with it.
  state.scenes.forEach((item) => {
    item.hotspots = item.hotspots.filter((hotspot) => hotspot.targetSceneId !== id)
  })
  // The starting view was chosen while looking at that scene, so it does not
  // carry over to whichever scene opens the tour now.
  if (wasEntry) {
    state.entrySceneId = null
    state.entryView = null
  }

  if (!state.scenes.length) showEmptyStage()
  else if (state.activeSceneId === id) selectScene(state.scenes[Math.min(index, state.scenes.length - 1)].id)
  else {
    closeInspector()
    renderScenes()
    updateStartViewButton()
  }
  URL.revokeObjectURL(scene.url)
  state.renderer.forgetScene(id)
  notify(`${scene.name} deleted`)
}

// The editor with nothing open, as it is on a first visit.
function showEmptyStage() {
  state.activeSceneId = null
  state.activeHotspotId = null
  cancelAddHotspot()
  video.pause()
  video.removeAttribute('src')
  video.load()
  // With no scene open there is no video to play either.
  $('#timeline-panel').classList.add('still')
  $('#active-scene-name').textContent = 'No scene selected'
  $('#timeline-title').textContent = 'Choose a scene'
  $('#timeline-info').textContent = 'Upload photos to get started'
  $('#timeline-thumb').style.backgroundImage = ''
  $('#timeline-thumb').querySelector('span').textContent = '360°'
  $('#empty-viewer').hidden = false
  $('#add-hotspot').disabled = true
  $('#add-info').disabled = true
  $('#play').disabled = true
  closeInspector()
  renderScenes()
  updateTimeline()
  updateStartViewButton()
}

function requestNewTour() {
  askConfirm({
    title: 'Start a new tour?',
    copy: state.scenes.length
      ? `This clears ${state.projectName || 'this tour'} and its ${plural(state.scenes.length, 'scene')} from this browser. Export it first if you want to keep it. There is no way to undo this.`
      : 'This clears the tour name and colours and starts again from scratch.',
    action: 'Start a new tour',
    onConfirm: startNewTour,
  })
}

function startNewTour() {
  if (state.pickingView) exitViewPicker()
  if (state.previewMode) togglePreview()
  state.scenes.forEach((scene) => {
    URL.revokeObjectURL(scene.url)
    state.renderer.forgetScene(scene.id)
  })
  state.scenes = []
  state.projectName = 'Untitled tour'
  state.theme = { ...defaultTheme }
  state.entrySceneId = null
  state.entryView = null
  state.renamingSceneId = null
  state.compressed = null
  state.showRefs = false
  state.plainBranding = false
  state.retiredRefs = []
  state.publishedId = null
  state.cardView = null
  state.share = { ...defaultShare }
  $('#project-name').value = state.projectName
  $('#settings-dialog').close()
  showEmptyStage()
  notify('Started a new tour')
}

function selectScene(id, view) {
  const scene = state.scenes.find((item) => item.id === id)
  if (!scene) return

  const photo = isPhotoScene(scene)
  state.activeSceneId = id
  state.activeHotspotId = null
  state.addingType = null
  video.pause()
  if (!photo) {
    video.src = scene.url
    video.load()
  }
  state.renderer?.showScene(scene)
  $('#timeline-panel').classList.toggle('still', photo)
  $('#active-scene-name').textContent = scene.name
  $('#timeline-title').textContent = scene.name
  $('#timeline-info').textContent = scene.fileName
  $('#timeline-thumb').style.backgroundImage = scene.thumbnail ? `url('${scene.thumbnail}')` : ''
  $('#timeline-thumb').querySelector('span').textContent = photo ? 'Photo' : '360°'
  $('#empty-viewer').hidden = true
  $('#add-hotspot').disabled = state.previewMode
  $('#add-info').disabled = state.previewMode
  $('#play').disabled = photo
  $('#view-hint').classList.add('visible')
  setTimeout(() => $('#view-hint').classList.remove('visible'), 3200)
  closeInspector()
  renderScenes()
  renderHotspots()
  updateTimeline()
  updateStartViewButton()
  // A scene with a limit opens facing the middle of what visitors may see.
  state.renderer?.resetView(view || defaultViewFor(id) || scene.viewLimit)
}

function renderHotspots() {
  const scene = activeScene()
  if (!scene || !state.renderer) {
    $('#hotspot-layer').innerHTML = ''
    return
  }

  $('#hotspot-layer').innerHTML = scene.hotspots.map((hotspot) => `
    <button class="viewer-hotspot ${hotspot.type === 'info' ? 'info-point' : ''} ${hotspot.id === state.activeHotspotId ? 'selected' : ''}" data-hotspot="${hotspot.id}" title="${escapeHtml(hotspot.label)}">
      <span style="${pinStyle(themeColorFor(hotspot))}">${pinIconSvg(iconFor(hotspot))}</span>
      ${hotspot.type === 'info'
        ? `<span class="info-card"><b>${escapeHtml(hotspot.label)}</b><p>${escapeHtml(hotspot.description || '')}</p></span>`
        : `<b>${escapeHtml(hotspot.label)}</b>`}
    </button>
  `).join('')

  document.querySelectorAll('[data-hotspot]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      const hotspot = scene.hotspots.find((item) => item.id === button.dataset.hotspot)
      if (state.previewMode && hotspot?.type === 'info') {
        button.classList.toggle('expanded')
      } else if (state.previewMode) {
        followHotspot(button.dataset.hotspot)
      } else {
        selectHotspot(button.dataset.hotspot)
      }
    })
  })
  measureHotspotCards()
  positionHotspots()
  updateTimeline()
}

// Measured once per render rather than per frame: positionHotspots runs on
// every animation frame, and reading a width there would force a layout each
// time. Card content only changes on a re-render, so this stays in step.
function measureHotspotCards() {
  document.querySelectorAll('[data-hotspot]').forEach((button) => {
    const card = button.querySelector('.info-card') || button.querySelector(':scope > b')
    button.dataset.cardWidth = card ? Math.ceil(card.getBoundingClientRect().width) : 0
  })
}

function positionHotspots() {
  const scene = activeScene()
  if (!scene || !state.renderer) return

  const bounds = $('#viewer').getBoundingClientRect()
  document.querySelectorAll('[data-hotspot]').forEach((button) => {
    const hotspot = scene.hotspots.find((item) => item.id === button.dataset.hotspot)
    const point = state.renderer.worldToScreen(hotspot.yaw, hotspot.pitch)
    button.style.transform = `translate(${point.x}px, ${point.y}px)`
    button.classList.toggle('behind', !point.visible)
    // Prefer the right, flip only when that overflows and the left has room.
    // If neither side fits the card is wider than the viewer, so leave it right.
    const cardWidth = Number(button.dataset.cardWidth) || 0
    const noRoomRight = point.x + cardWidth > bounds.width - 16
    const noRoomLeft = point.x - cardWidth < 16
    button.classList.toggle('flipped', noRoomRight && !noRoomLeft)
  })
}

function selectHotspot(id) {
  state.activeHotspotId = id
  const hotspot = activeHotspot()
  if (!hotspot) return

  $('#inspector-empty').hidden = false
  $('#inspector-content').hidden = false
  const isInfo = hotspot.type === 'info'
  $('#interaction-settings-title').textContent = isInfo ? 'Info settings' : 'Hotspot settings'
  $('#interaction-label-title').textContent = isInfo ? 'Title' : 'Label'
  $('#hotspot-label').value = hotspot.label
  $('#hotspot-description').value = hotspot.description || ''
  $('#hotspot-description-wrap').hidden = !isInfo
  $('#hotspot-target-wrap').hidden = isInfo
  $('#arrival-view-wrap').hidden = isInfo
  if (!isInfo) renderArrivalView(hotspot)
  $('#delete-hotspot').textContent = isInfo ? 'Delete info point' : 'Delete hotspot'
  resetIconSearch($('#hotspot-icon-picker'))
  renderIconPicker($('#hotspot-icon-picker'), iconFor(hotspot))
  $('#hotspot-time').value = formatTime(hotspot.time)
  $('#hotspot-position').textContent = `${Math.round(hotspot.yaw)}°, ${Math.round(hotspot.pitch)}°`
  refreshCharCounts()
  if (!isInfo) populateSceneSelect($('#hotspot-target'), hotspot.targetSceneId)
  renderInspectorOverview()
  renderHotspots()
}

function closeInspector() {
  state.activeHotspotId = null
  $('#inspector-empty').hidden = false
  $('#inspector-content').hidden = true
  renderInspectorOverview()
  renderHotspots()
}

function renderInspectorOverview() {
  const scene = activeScene()
  const panel = $('#inspector-empty')
  panel.classList.toggle('has-scene', Boolean(scene))
  renderLookControl()
  if (!scene) {
    $('#inspector-overview-title').textContent = 'No scene selected'
    $('#inspector-overview-copy').textContent = 'Choose a scene to view and edit its interactions.'
    $('#interaction-index').innerHTML = ''
    return
  }

  $('#inspector-overview-title').textContent = scene.name
  $('#inspector-overview-copy').textContent = scene.hotspots.length
    ? 'Select an interaction below or directly in the viewer.'
    : 'This scene has no interactions yet. Add a hotspot or info point above the viewer.'
  $('#interaction-index').innerHTML = scene.hotspots.map((interaction) => `
    <div class="interaction-index-row ${interaction.id === state.activeHotspotId ? 'selected' : ''}">
      <button class="interaction-index-edit" data-inspector-interaction="${interaction.id}" aria-label="Edit ${escapeHtml(interaction.label)}">
        <i style="${pinStyle(themeColorFor(interaction))}">${pinIconSvg(iconFor(interaction))}</i>
        <span><strong>${escapeHtml(interaction.label)}</strong><small>${interaction.type === 'info' ? 'Info point' : 'Linked hotspot'}</small></span>
        ${icons.chevron}
      </button>
      <button class="interaction-index-delete" data-delete-interaction="${interaction.id}" aria-label="Delete ${escapeHtml(interaction.label)}" title="Delete">
        ${icons.trash}
      </button>
    </div>
  `).join('')
  document.querySelectorAll('[data-inspector-interaction]').forEach((button) => {
    button.addEventListener('click', () => selectHotspot(button.dataset.inspectorInteraction))
  })
  document.querySelectorAll('[data-delete-interaction]').forEach((button) => {
    button.addEventListener('click', () => deleteInteraction(button.dataset.deleteInteraction))
  })
}

// How far visitors may turn in the scene that is open. Shown in the panel
// only while no interaction is selected, so it never competes with a pin's
// own settings.
const lookHints = {
  full: 'Visitors can turn all the way round.',
  half: 'Visitors see only the half of the scene that was in front of you when you chose this. Anything behind stays out of sight. Try it in Preview.',
  fixed: 'The picture stays still, facing the way you were looking when you chose this. Visitors cannot turn or zoom.',
}

function lookModeOf(scene) {
  if (!scene?.viewLimit) return 'full'
  return scene.viewLimit.range ? 'half' : 'fixed'
}

// Pins a visitor could never bring into view. Only worked out for a limit
// with a width, since what a fixed view shows depends on the visitor's screen.
function pinsOutsideLimit(scene) {
  const limit = scene.viewLimit
  if (!limit?.range) return 0
  return scene.hotspots.filter((pin) => Math.abs(((pin.yaw - limit.yaw) % 360 + 540) % 360 - 180) > limit.range / 2).length
}

function renderLookControl() {
  const scene = activeScene()
  const block = $('#scene-look')
  block.hidden = !scene || state.previewMode || Boolean(state.activeHotspotId)
  if (block.hidden) return
  const mode = lookModeOf(scene)
  document.querySelectorAll('[data-look]').forEach((button) => {
    const chosen = button.dataset.look === mode
    button.classList.toggle('selected', chosen)
    button.setAttribute('aria-pressed', chosen)
  })
  $('#look-hint').textContent = lookHints[mode]
  $('#scene-in-menu').checked = !scene.hideFromMenu
  $('#look-recentre').hidden = mode === 'full'
  const outside = pinsOutsideLimit(scene)
  $('#look-warning').hidden = !outside
  $('#look-warning').textContent = outside === 1
    ? '1 interaction in this scene is outside that half, so visitors will not be able to reach it.'
    : `${outside} interactions in this scene are outside that half, so visitors will not be able to reach them.`
}

function setLookMode(mode) {
  const scene = activeScene()
  if (!scene || state.previewMode) return
  if (mode === 'full') {
    delete scene.viewLimit
    notify(`${scene.name} can be viewed all the way round`)
  } else {
    // Changing between half and fixed keeps the direction already chosen.
    // Re-centre is there for choosing a new one.
    const centre = scene.viewLimit || state.renderer.getView()
    scene.viewLimit = { yaw: centre.yaw, pitch: centre.pitch, range: mode === 'half' ? 180 : 0 }
    notify(mode === 'half' ? `${scene.name} is limited to the half you are facing` : `${scene.name} is fixed on this view`)
  }
  renderLookControl()
  renderScenes()
}

function recentreLook() {
  const scene = activeScene()
  if (!scene?.viewLimit || state.previewMode) return
  scene.viewLimit = { ...state.renderer.getView(), range: scene.viewLimit.range }
  renderLookControl()
  notify('Centred on where you are looking')
}

function deleteInteraction(id) {
  const scene = activeScene()
  const interaction = scene?.hotspots.find((item) => item.id === id)
  if (!scene || !interaction) return
  scene.hotspots = scene.hotspots.filter((item) => item.id !== id)
  closeInspector()
  renderScenes()
  notify(`${interaction.type === 'info' ? 'Info point' : 'Hotspot'} deleted`)
}

function entrySceneId() {
  return state.scenes.some((scene) => scene.id === state.entrySceneId) ? state.entrySceneId : state.scenes[0]?.id
}

// The view a scene opens at when nothing more specific was asked for: the
// starting view for the first scene, the default direction for the rest.
function defaultViewFor(sceneId) {
  return sceneId === entrySceneId() ? state.entryView : null
}

function updateStartViewButton() {
  const button = $('#set-start-view')
  button.disabled = !state.scenes.length || state.previewMode || Boolean(state.pickingView)
  button.classList.toggle('is-set', Boolean(state.entryView))
}

function renderArrivalView(hotspot) {
  const set = Boolean(hotspot?.targetView)
  $('#arrival-view-status').textContent = set ? 'Set' : 'Default'
  $('#arrival-view-status').classList.toggle('is-set', set)
  $('#arrival-view-reset').hidden = !set
  $('#arrival-view-choose').disabled = !state.scenes.some((scene) => scene.id === hotspot?.targetSceneId)
}

function enterViewPicker(picking) {
  cancelAddHotspot()
  state.pickingView = picking
  document.body.classList.add('picking-view')
  if (picking.mode === 'entry') {
    selectScene(entrySceneId())
    $('#view-picker-text').textContent = 'Turn the view to where the tour should open, then choose Use this view.'
    $('#view-picker-default').hidden = !state.entryView
  } else {
    const hotspot = findHotspot(picking.sourceSceneId, picking.hotspotId)
    const target = state.scenes.find((scene) => scene.id === hotspot.targetSceneId)
    selectScene(target.id, hotspot.targetView)
    $('#view-picker-text').textContent = `Turn the view to where visitors should face when they arrive in ${target.name}, then choose Use this view.`
    $('#view-picker-default').hidden = !hotspot.targetView
  }
  $('#view-picker').hidden = false
  $('#view-crosshair').hidden = false
  updateStartViewButton()
}

function exitViewPicker(view) {
  const picking = state.pickingView
  if (!picking) return
  state.pickingView = null
  document.body.classList.remove('picking-view')
  $('#view-picker').hidden = true
  $('#view-crosshair').hidden = true

  if (picking.mode === 'entry') {
    if (view !== undefined) {
      state.entryView = view
      notify(view ? 'Starting view saved' : 'Starting view reset to the default')
    }
  } else {
    const hotspot = findHotspot(picking.sourceSceneId, picking.hotspotId)
    if (hotspot && view !== undefined) {
      if (view) hotspot.targetView = view
      else delete hotspot.targetView
      notify(view ? 'Arrival view saved' : 'Arrival view reset to the default')
    }
    selectScene(picking.sourceSceneId)
    if (hotspot) selectHotspot(hotspot.id)
  }
  updateStartViewButton()
}

function findHotspot(sceneId, hotspotId) {
  return state.scenes.find((scene) => scene.id === sceneId)?.hotspots.find((item) => item.id === hotspotId)
}

function playVideo() {
  if (isPhotoScene(activeScene())) return
  video.play().catch(() => {
    notify('Playback was blocked. Select play to continue.')
  })
}

function followHotspot(id) {
  const hotspot = activeScene()?.hotspots.find((item) => item.id === id)
  const target = state.scenes.find((scene) => scene.id === hotspot?.targetSceneId)
  if (!target) {
    notify('This hotspot has no destination scene')
    return
  }

  state.renderer.travel(hotspot, () => {
    selectScene(target.id, hotspot.targetView)
    playVideo()
  })
}

function togglePreview() {
  if (!activeScene()) {
    notify('Add a scene to preview')
    return
  }

  state.previewMode = !state.previewMode
  document.body.classList.toggle('preview-mode', state.previewMode)
  $('#preview-tour').textContent = state.previewMode ? 'Exit preview' : 'Preview'
  $('#preview-tour').classList.toggle('preview-active', state.previewMode)
  $('#add-hotspot').disabled = state.previewMode
  $('#add-info').disabled = state.previewMode
  cancelAddHotspot()
  closeInspector()
  updateStartViewButton()

  if (state.previewMode) {
    // A fixed scene shows its chosen view at the normal zoom.
    if (activeScene()?.viewLimit?.range === 0) state.renderer.resetView(activeScene().viewLimit)
    playVideo()
    notify('Preview mode — select a hotspot to move between scenes')
  } else {
    video.pause()
    notify('Back in editor mode')
  }
}

function populateSceneSelect(select, selectedId = '') {
  const choices = state.scenes.filter((scene) => scene.id !== state.activeSceneId)
  select.innerHTML = choices.length
    ? choices.map((scene) => `<option value="${scene.id}" ${scene.id === selectedId ? 'selected' : ''}>${escapeHtml(scene.name)}</option>`).join('')
    : '<option value="">Add another scene first</option>'
  select.disabled = !choices.length
}

function beginAddHotspot() {
  if (!activeScene()) return
  if (state.scenes.length < 2) {
    notify('Add another scene before creating a link')
    $('#media-input').click()
    return
  }
  beginPlacement('hotspot')
}

function beginAddInfo() {
  if (!activeScene()) return
  beginPlacement('info')
}

function beginPlacement(type) {
  state.addingType = type
  $('#add-instruction').innerHTML = `Click anywhere to place the ${type === 'info' ? 'info point' : 'hotspot'} <kbd>Esc</kbd> to cancel`
  $('#viewer-shell').classList.add('placing')
  $('#add-instruction').classList.add('visible')
}

function cancelAddHotspot() {
  state.addingType = null
  state.pendingPoint = null
  $('#viewer-shell').classList.remove('placing')
  $('#add-instruction').classList.remove('visible')
}

function openHotspotDialog(event) {
  if (!state.addingType || !state.renderer) return
  const bounds = $('#viewer').getBoundingClientRect()
  state.pendingPoint = state.renderer.screenToAngles(event.clientX - bounds.left, event.clientY - bounds.top)
  if (state.addingType === 'info') {
    state.pendingIcon = defaultInfoIcon
    resetIconSearch($('#new-info-icon-picker'))
    renderIconPicker($('#new-info-icon-picker'), state.pendingIcon)
    $('#new-info-title').value = ''
    $('#new-info-description').value = ''
    refreshCharCounts()
    $('#info-dialog').showModal()
  } else {
    state.pendingIcon = defaultHotspotIcon
    resetIconSearch($('#new-hotspot-icon-picker'))
    renderIconPicker($('#new-hotspot-icon-picker'), state.pendingIcon)
    populateSceneSelect($('#new-hotspot-target'))
    $('#new-hotspot-label').value = ''
    $('#hotspot-dialog').showModal()
  }
}

function confirmHotspot(event) {
  event.preventDefault()
  const label = $('#new-hotspot-label').value.trim()
  const targetSceneId = $('#new-hotspot-target').value
  if (!label || !targetSceneId || !state.pendingPoint) {
    notify('Add a label and destination')
    return
  }

  const hotspot = {
    id: uid(),
    type: 'hotspot',
    label,
    targetSceneId,
    time: isPhotoScene(activeScene()) ? 0 : video.currentTime,
    icon: state.pendingIcon || defaultHotspotIcon,
    ...state.pendingPoint,
  }
  activeScene().hotspots.push(hotspot)
  $('#hotspot-dialog').close()
  cancelAddHotspot()
  renderScenes()
  selectHotspot(hotspot.id)
  notify('Hotspot created')
}

function confirmInfo(event) {
  event.preventDefault()
  const label = $('#new-info-title').value.trim()
  const description = $('#new-info-description').value.trim()
  if (!label || !description || !state.pendingPoint) {
    notify('Add a title and some information')
    return
  }

  const infoPoint = {
    id: uid(),
    type: 'info',
    label,
    description,
    icon: state.pendingIcon || defaultInfoIcon,
    time: isPhotoScene(activeScene()) ? 0 : video.currentTime,
    ...state.pendingPoint,
  }
  activeScene().hotspots.push(infoPoint)
  $('#info-dialog').close()
  cancelAddHotspot()
  renderScenes()
  selectHotspot(infoPoint.id)
  notify('Info point created')
}

function updateTimeline() {
  const scene = activeScene()
  const photo = isPhotoScene(scene)
  const duration = photo ? 0 : Number.isFinite(video.duration) ? video.duration : scene?.duration || 0
  const progress = duration ? (video.currentTime / duration) * 100 : 0
  $('#current-time').textContent = photo ? '00:00' : formatTime(video.currentTime)
  $('#duration').textContent = photo ? '00:00' : formatTime(duration)
  $('#scrubber-fill').style.width = `${photo ? 0 : progress}%`
  $('#play').innerHTML = video.paused ? icons.play : icons.pause
  $('#hotspot-count').textContent = `${scene?.hotspots.length || 0} interaction${scene?.hotspots.length === 1 ? '' : 's'}`
  $('#scrubber-markers').innerHTML = (photo ? [] : scene?.hotspots || []).map((hotspot) => {
    const left = duration ? (hotspot.time / duration) * 100 : 0
    return `<i style="left:${left}%" title="${escapeHtml(hotspot.label)}"></i>`
  }).join('')
  positionHotspots()
}

function createViewer() {
  const container = $('#viewer')
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 1100)
  camera.target = new THREE.Vector3(0, 0, 0)
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  container.appendChild(renderer.domElement)

  const geometry = new THREE.SphereGeometry(500, 60, 40)
  geometry.scale(-1, 1, 1)
  const videoTexture = new THREE.VideoTexture(video)
  videoTexture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({ map: videoTexture })
  scene.add(new THREE.Mesh(geometry, material))
  const photoTextures = new Map()

  // Moving between scenes in preview turns towards the hotspot and pushes in,
  // then dissolves from a still of the old scene into the new one as the view
  // widens back out. The still is copied straight after a render, so the
  // WebGL canvas does not need preserveDrawingBuffer.
  const fade = document.createElement('canvas')
  fade.className = 'scene-fade'
  container.after(fade)
  let tween = null
  let travelling = false
  let sceneReady = Promise.resolve()

  let longitude = 0
  let latitude = 0
  let dragging = false
  let startX = 0
  let startY = 0
  let startLongitude = 0
  let startLatitude = 0

  function resize() {
    const { clientWidth, clientHeight } = container
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
  }

  function updateCamera() {
    latitude = Math.max(-85, Math.min(85, latitude))
    const phi = THREE.MathUtils.degToRad(90 - latitude)
    const theta = THREE.MathUtils.degToRad(longitude)
    camera.target.set(500 * Math.sin(phi) * Math.cos(theta), 500 * Math.cos(phi), 500 * Math.sin(phi) * Math.sin(theta))
    camera.lookAt(camera.target)
  }

  function animateTo(to, duration, ease) {
    const from = { longitude, latitude, fov: camera.fov }
    // The shorter way round, so a pin at yaw 170 seen from -170 turns 20 degrees
    // rather than 340.
    const turn = to.yaw === undefined ? 0 : ((to.yaw - longitude) % 360 + 540) % 360 - 180
    return new Promise((resolve) => {
      const start = performance.now()
      tween = (now) => {
        const progress = Math.min(1, (now - start) / duration)
        const eased = ease(progress)
        if (to.yaw !== undefined) longitude = from.longitude + turn * eased
        if (to.pitch !== undefined) latitude = from.latitude + (to.pitch - from.latitude) * eased
        if (to.fov !== undefined) camera.fov = from.fov + (to.fov - from.fov) * eased
        if (progress === 1) {
          tween = null
          resolve()
        }
      }
    })
  }

  function holdStill() {
    renderer.render(scene, camera)
    fade.width = renderer.domElement.width
    fade.height = renderer.domElement.height
    fade.getContext('2d').drawImage(renderer.domElement, 0, 0)
    fade.style.transition = 'none'
    fade.style.opacity = '1'
    fade.style.transform = 'none'
  }

  function releaseStill(duration) {
    // Two frames, so the browser has painted the still at full opacity before
    // the transition to transparent starts.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fade.style.transition = `opacity ${duration}ms ease, transform ${duration + 150}ms cubic-bezier(.2, .7, .2, 1)`
      fade.style.opacity = '0'
      fade.style.transform = 'scale(1.08)'
    }))
    return wait(duration + 150)
  }

  // Keeps the view inside a scene's limit. Only in Preview: while editing, the
  // author has to be able to turn anywhere to place pins. The same sums are in
  // the player script in export-player.js and the two must agree.
  //
  // The limit is on what can be seen, not on where the middle of the screen
  // points, so the turn allowed either way is half the range less half the
  // width of the picture. Looking up or down brings more of the scene into
  // the top or bottom corners, which is what the pitch term accounts for.
  function applyViewLimit() {
    const limit = state.previewMode ? activeScene()?.viewLimit : null
    if (!limit) return
    if (!limit.range) {
      longitude = limit.yaw
      latitude = limit.pitch
      return
    }
    const tanHalfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const pitch = THREE.MathUtils.degToRad(Math.max(-85, Math.min(85, latitude)))
    const forward = Math.cos(pitch) - tanHalfHeight * Math.abs(Math.sin(pitch))
    const halfWidth = forward > 0 ? THREE.MathUtils.radToDeg(Math.atan2(tanHalfHeight * camera.aspect, forward)) : 180
    const room = Math.max(0, limit.range / 2 - halfWidth)
    const offset = ((longitude - limit.yaw) % 360 + 540) % 360 - 180
    longitude = limit.yaw + Math.max(-room, Math.min(room, offset))
  }

  // While editing, says when the author has turned to face the part of a
  // limited scene that visitors will not be able to see.
  const offLimits = $('#off-limits')
  function flagOffLimits() {
    const limit = !state.previewMode && !state.pickingView ? activeScene()?.viewLimit : null
    const outside = Boolean(limit?.range) && Math.abs(((longitude - limit.yaw) % 360 + 540) % 360 - 180) > limit.range / 2
    if (offLimits.hidden === outside) offLimits.hidden = !outside
  }

  function animate() {
    requestAnimationFrame(animate)
    tween?.(performance.now())
    resize()
    applyViewLimit()
    flagOffLimits()
    updateCamera()
    renderer.render(scene, camera)
    positionHotspots()
  }

  renderer.domElement.addEventListener('pointerdown', (event) => {
    if (state.addingType || travelling) return
    dragging = true
    startX = event.clientX
    startY = event.clientY
    startLongitude = longitude
    startLatitude = latitude
    renderer.domElement.setPointerCapture(event.pointerId)
  })
  renderer.domElement.addEventListener('pointermove', (event) => {
    if (!dragging) return
    longitude = startLongitude + (startX - event.clientX) * 0.14
    latitude = startLatitude + (event.clientY - startY) * 0.14
    // Each move starts from where the last one was allowed to reach, so a
    // drag held against a limit turns back the moment it is reversed.
    applyViewLimit()
    startX = event.clientX
    startY = event.clientY
    startLongitude = longitude
    startLatitude = Math.max(-85, Math.min(85, latitude))
  })
  renderer.domElement.addEventListener('pointerup', () => { dragging = false })
  renderer.domElement.addEventListener('wheel', (event) => {
    if (state.previewMode && activeScene()?.viewLimit?.range === 0) return
    camera.fov = Math.max(35, Math.min(90, camera.fov + event.deltaY * 0.04))
    camera.updateProjectionMatrix()
  }, { passive: true })
  renderer.domElement.addEventListener('click', openHotspotDialog)

  const raycaster = new THREE.Raycaster()
  animate()

  return {
    // Settles once the scene has something to draw, which is what a
    // transition waits for before revealing it.
    showScene(target) {
      if (!target) return
      if (target.kind !== 'photo') {
        material.map = videoTexture
        material.needsUpdate = true
        sceneReady = video.readyState >= 2
          ? Promise.resolve()
          : new Promise((resolve) => {
            video.addEventListener('loadeddata', resolve, { once: true })
            video.addEventListener('error', resolve, { once: true })
          })
        return
      }

      const cached = photoTextures.get(target.id)
      if (cached) {
        material.map = cached
        material.needsUpdate = true
        sceneReady = Promise.resolve()
        return
      }

      sceneReady = loadPhotoTexture(target.url, renderer.capabilities.maxTextureSize).then((photoTexture) => {
        photoTextures.set(target.id, photoTexture)
        if (state.activeSceneId !== target.id) return
        material.map = photoTexture
        material.needsUpdate = true
      }).catch(() => notify(`${target.name} could not be displayed`))
    },
    // toward is the pin being followed, or null for a plain dissolve. go swaps
    // the scene in and sets its arrival view.
    async travel(toward, go) {
      if (travelling) return
      travelling = true
      dragging = false
      const shell = container.parentElement
      shell.classList.add('travelling')
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (toward && !calm) {
        // Only part of the way down or up, so a pin on the floor does not
        // leave the visitor staring at the carpet.
        await animateTo({ yaw: toward.yaw, pitch: toward.pitch * 0.5, fov: 50 }, 520, (p) => p * p * (3 - 2 * p))
      }
      holdStill()
      go()
      await Promise.race([sceneReady, wait(2500)])
      if (!calm) camera.fov = toward ? 58 : 66
      const arrival = calm ? null : animateTo({ fov: 72 }, 750, (p) => 1 - Math.pow(1 - p, 3))
      await Promise.all([releaseStill(calm ? 260 : 520), arrival])
      shell.classList.remove('travelling')
      travelling = false
    },
    // Drops the cached picture for a scene that has gone, or whose id is about
    // to be reused by an imported tour.
    forgetScene(id) {
      photoTextures.get(id)?.dispose()
      photoTextures.delete(id)
    },
    resetView(view) {
      longitude = view ? view.yaw : 0
      latitude = view ? view.pitch : 0
      camera.fov = 72
      camera.updateProjectionMatrix()
    },
    // In the same degrees as a pin's yaw and pitch, so a saved view and a pin
    // placed at the centre of the screen agree.
    getView() {
      return viewFrom({ yaw: longitude, pitch: Math.max(-85, Math.min(85, latitude)) })
    },
    screenToAngles(x, y) {
      const rect = renderer.domElement.getBoundingClientRect()
      const pointer = new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const direction = raycaster.ray.direction
      return {
        yaw: THREE.MathUtils.radToDeg(Math.atan2(direction.z, direction.x)),
        pitch: THREE.MathUtils.radToDeg(Math.asin(direction.y)),
      }
    },
    worldToScreen(yaw, pitch) {
      const phi = THREE.MathUtils.degToRad(pitch)
      const theta = THREE.MathUtils.degToRad(yaw)
      const point = new THREE.Vector3(Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta))
      const visible = point.dot(camera.getWorldDirection(new THREE.Vector3())) > 0
      point.project(camera)
      const rect = renderer.domElement.getBoundingClientRect()
      return { x: (point.x * 0.5 + 0.5) * rect.width, y: (-point.y * 0.5 + 0.5) * rect.height, visible }
    },
  }
}

function buildEmbedCode() {
  const base = ($('#embed-base').value.trim() || 'https://example.com/tours/my-tour').replace(/\/+$/, '')
  const width = $('#embed-width').value.trim() || '100%'
  const rawHeight = $('#embed-height').value.trim() || '600'
  const height = /^\d+$/.test(rawHeight) ? rawHeight : rawHeight
  const title = escapeAttr(state.projectName || 'Virtual tour')
  return `<iframe src="${escapeAttr(base)}/embed.html" title="${title}" width="${escapeAttr(width)}" height="${escapeAttr(height)}" style="border:0;border-radius:12px;max-width:100%" loading="lazy" allowfullscreen></iframe>`
}

function refreshEmbedCode() {
  $('#embed-code').value = buildEmbedCode()
}

function openEmbedDialog() {
  if (!state.scenes.length) {
    notify('Add a scene before embedding')
    return
  }
  refreshEmbedCode()
  $('#embed-dialog').showModal()
}

async function copyEmbedCode(event) {
  event.preventDefault()
  try {
    await navigator.clipboard.writeText(buildEmbedCode())
    notify('Embed code copied')
  } catch {
    $('#embed-code').select()
    notify('Press Ctrl+C to copy the selected code')
  }
}

const MIME_BY_EXTENSION = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v', ogv: 'video/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif',
}

function mimeForFile(name) {
  return MIME_BY_EXTENSION[name.split('.').pop()?.toLowerCase()] || ''
}

// The manifest itself is read by tour-format.js, which knows every format the
// editor has ever exported. This only turns its media entries into files.
async function readTourZip(file) {
  const tour = await parseTourZip(await JSZip.loadAsync(file))
  const scenes = []
  for (const scene of tour.scenes) {
    const blob = await scene.entry.async('blob')
    const media = new File([blob], scene.fileName, { type: blob.type || mimeForFile(scene.fileName) })
    scenes.push({
      id: scene.id || uid(),
      ref: scene.ref,
      hideFromMenu: scene.hideFromMenu,
      ...(scene.viewLimit ? { viewLimit: scene.viewLimit } : {}),
      kind: scene.kind,
      name: scene.name,
      fileName: scene.fileName,
      file: media,
      url: URL.createObjectURL(media),
      thumbnail: '',
      duration: scene.duration,
      hotspots: scene.hotspots,
    })
  }
  return { ...tour, scenes }
}

async function applyImportedTour(file) {
  const button = $('#import-tour')
  button.disabled = true
  button.textContent = 'Opening tour…'
  try {
    const tour = await readTourZip(file)
    state.scenes.forEach((scene) => URL.revokeObjectURL(scene.url))
    tour.scenes.concat(state.scenes).forEach((scene) => state.renderer.forgetScene(scene.id))
    video.pause()
    video.removeAttribute('src')
    state.scenes = tour.scenes
    state.activeSceneId = null
    state.activeHotspotId = null
    state.projectName = tour.name || 'Imported tour'
    state.theme = tour.theme
    state.entrySceneId = tour.entrySceneId || null
    state.entryView = tour.entryView
    state.compressed = tour.compressed
    state.showRefs = tour.showRefs
    state.plainBranding = tour.branding === 'minimal'
    state.retiredRefs = tour.retiredRefs
    // An imported tour is a different tour from the one that was published.
    state.publishedId = null
    ensureRefs()
    $('#project-name').value = state.projectName

    for (const scene of state.scenes) {
      scene.thumbnail = scene.kind === 'photo'
        ? await createPhotoThumbnail(scene.url)
        : await createThumbnail(scene.file, scene.url)
    }

    const entry = state.scenes.find((scene) => scene.id === tour.entrySceneId) || state.scenes[0]
    renderScenes()
    selectScene(entry.id)
    notify(tour.compressed ? `Opened ${state.projectName}. This is a compressed copy, not the original photos.` : `Opened ${state.projectName}`)
  } catch (error) {
    notify(error.friendly ? error.message : 'That file is not a Showround tour export')
  } finally {
    button.disabled = false
    button.innerHTML = `${icons.import} Import`
  }
}

function requestImport(file) {
  if (!file) return
  if (!state.scenes.length) {
    applyImportedTour(file)
    return
  }
  state.pendingImport = file
  renderReplaceWarning()
  $('#replace-dialog').showModal()
}

// The tour as it stood when it was last backed up in this visit. A tour that
// has changed since, or was never backed up, exists only in this browser.
let backedUpSnapshot = null

function renderReplaceWarning() {
  const safe = backedUpSnapshot !== null && backedUpSnapshot === projectSnapshot()
  $('#replace-copy').textContent = `Importing opens the tour from the file in place of "${state.projectName || 'Untitled tour'}" and its ${plural(state.scenes.length, 'scene')}. There is no way back.`
  const warning = $('#replace-warning')
  warning.classList.toggle('safe', safe)
  warning.textContent = safe
    ? 'You have backed this tour up and not changed it since, so the backup file has everything.'
    : backedUpSnapshot !== null
      ? 'You have changed this tour since you last backed it up. Those changes are not saved anywhere else and will be lost. Back it up again first.'
      : 'This tour has not been backed up. It is not saved anywhere else, so all of this work will be lost. Back it up first to keep a copy you can open again.'
  $('#backup-before-replace').hidden = safe
  const confirm = $('#confirm-replace')
  confirm.textContent = safe ? 'Import' : 'Replace without backing up'
  confirm.className = `button ${safe ? 'primary' : 'danger'}`
}

// Both exports are the same kind of zip and both can be published or imported
// again. A backup carries the media exactly as it was added. A compressed
// export carries smaller copies of the photos, at the size chosen.
// The top of tour.json: everything about the tour that is not a scene. Shared
// by exporting and publishing so the two cannot drift apart.
function tourManifest(scenes, compressed) {
  // Ink is resolved here rather than in the player, so a published tour does
  // not have to carry the contrast maths just to draw two discs.
  return {
    version: 2,
    name: state.projectName,
    theme: {
      hotspot: { background: state.theme.hotspot, ink: inkFor(state.theme.hotspot) },
      info: { background: state.theme.info, ink: inkFor(state.theme.info) },
    },
    entrySceneId: entrySceneId(),
    ...(state.entryView ? { entryView: state.entryView } : {}),
    ...(compressed ? { compressed } : {}),
    ...(state.showRefs ? { showRefs: true } : {}),
    ...(plainBrandingOn() ? { branding: 'minimal' } : {}),
    ...(state.retiredRefs.length ? { retiredRefs: state.retiredRefs } : {}),
    scenes,
  }
}

async function exportTour(size = null) {
  if (!state.scenes.length) {
    notify('Add scenes before exporting')
    return
  }

  const buttons = [$('#backup-tour'), $('#compress-tour')]
  const busy = size ? buttons[1] : buttons[0]
  const idleLabel = busy.innerHTML
  buttons.forEach((button) => { button.disabled = true })
  busy.textContent = size ? 'Compressing…' : 'Building backup…'

  try {
    const zip = new JSZip()
    const usedNames = new Set()
    const exportedScenes = []
    let reduced = false
    for (const { id, ref, hideFromMenu, viewLimit, kind, name, fileName, file, duration, hotspots } of state.scenes) {
      const smaller = size && kind === 'photo' ? await compressPhoto(file, size) : null
      if (smaller) reduced = true
      const exportFileName = smaller ? jpegNameFor(fileName) : fileName
      const safeName = exportFileName.replace(/[^a-zA-Z0-9._-]+/g, '-')
      let exportName = safeName
      let suffix = 2
      while (usedNames.has(exportName.toLowerCase())) {
        const dot = safeName.lastIndexOf('.')
        exportName = dot > 0 ? `${safeName.slice(0, dot)}-${suffix}${safeName.slice(dot)}` : `${safeName}-${suffix}`
        suffix += 1
      }
      usedNames.add(exportName.toLowerCase())
      zip.file(`media/${exportName}`, smaller || file)
      exportedScenes.push({ id, ...(ref ? { ref } : {}), ...(hideFromMenu ? { hideFromMenu: true } : {}), ...(viewLimit ? { viewLimit } : {}), kind: kind || 'video', name, fileName: exportFileName, src: `./media/${exportName}`, duration, hotspots })
    }

    // A backup of a tour that was opened from a compressed export is still
    // made of reduced photos, so the marker travels with it.
    const compressed = reduced ? { maxWidth: size.maxWidth, quality: size.quality } : state.compressed

    const manifest = tourManifest(exportedScenes, compressed)

    const iconPaths = Object.fromEntries(Object.entries(pinIcons).map(([name, icon]) => [name, icon.path]))
    zip.file('index.html', plainBrandingOn() ? withPlainBranding(playerHtml) : playerHtml)
    zip.file('embed.html', plainBrandingOn() ? withPlainBranding(embedHtml) : embedHtml)
    zip.file('styles.css', playerStyles)
    zip.file('player.js', playerScript.replace('__PIN_ICONS__', JSON.stringify(iconPaths)))
    zip.file('three.module.js', threeSource)
    zip.file('three.core.min.js', threeCoreSource)
    zip.file('tour.json', JSON.stringify(manifest, null, 2))
    zip.file('README.txt', exportReadme)

    busy.textContent = 'Building tour…'
    const blob = await zip.generateAsync({ type: 'blob', streamFiles: true })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    const slug = state.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'showround-tour'
    // Named for what it is, so the two are not mixed up in a downloads folder.
    // A tour whose own name already ends in "tour" is not given the word twice.
    const tourName = /(^|-)tour$/.test(slug) ? slug : `${slug}-tour`
    link.download = size ? `${tourName}.zip` : `${slug}-backup.zip`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    if (!size) backedUpSnapshot = projectSnapshot()
    notify(`${size ? 'Compressed tour' : 'Backup'} exported, ${formatBytes(blob.size)}`)
  } catch {
    notify('The tour could not be exported')
  } finally {
    buttons.forEach((button) => { button.disabled = false })
    busy.innerHTML = idleLabel
  }
}

// ---- Publishing to the hosting server (see src/publish.js and /server) ----

let publishedTours = []
let publishing = false

// The account signed in on this browser, or null.
let account = null
// The plans on offer, and whether sign-up and subscriptions are open.
let offer = null

// Swapping the Showround logo for the plain credit line is the owner's
// choice alone. For everyone else a hosted tour's branding follows the plan,
// and a tour exported to host yourself keeps the logo.
const plainBrandingOn = () => state.plainBranding && account?.owner === true

const daysUntil = (value) => Math.max(0, Math.ceil((new Date(value) - Date.now()) / 86400000))
const longDate = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

// The part of the Publish dialog about the plan: what the account is on,
// and how to subscribe, upgrade or manage it.
function renderPlanPanel() {
  const panel = $('#plan-panel')
  const billing = account?.billing
  panel.hidden = !account || account.owner || !billing?.enabled
  if (panel.hidden) return

  const paying = billing.status === 'active' || billing.status === 'past_due'
  const trialOver = account.trialEndsAt && new Date(account.trialEndsAt) < new Date()
  const toursLine = account.maxTours ? `${account.tours} of ${plural(account.maxTours, 'tour')} published.` : ''
  let headline
  let detail
  if (billing.lapsed) {
    headline = account.plan === 'trial' ? 'Your free trial has ended' : 'Your plan has ended'
    detail = account.tours
      ? `Your published ${account.tours === 1 ? 'tour is' : 'tours are'} offline. Subscribe by ${longDate(billing.deletesOn)} and ${account.tours === 1 ? 'it comes' : 'they come'} straight back at the same ${account.tours === 1 ? 'link' : 'links'}. After that ${account.tours === 1 ? 'it is' : 'they are'} deleted.`
      : 'Choose a plan to publish tours.'
  } else if (billing.pastDue) {
    headline = 'Your last payment did not go through'
    detail = 'Your tours are still online. Update your card within 14 days to keep them that way.'
  } else if (account.plan === 'trial') {
    const days = account.trialEndsAt ? daysUntil(account.trialEndsAt) : 14
    headline = trialOver ? 'Your free trial has ended' : `Free trial: ${days === 1 ? '1 day' : `${days} days`} left`
    detail = `The trial hosts 1 tour of up to ${account.maxScenes} scenes. Subscribe to keep your tour online and publish more.`
  } else {
    headline = `${account.planLabel} plan`
    detail = [toursLine, paying && billing.paidUntil ? `Renews ${longDate(billing.paidUntil)}.` : ''].filter(Boolean).join(' ')
  }
  panel.classList.toggle('urgent', Boolean(billing.lapsed || billing.pastDue || trialOver))
  $('#plan-headline').textContent = headline
  $('#plan-detail').textContent = detail

  const choices = $('#plan-choices')
  const plans = paying ? [] : (offer?.plans || []).filter((plan) => plan.price > 0)
  choices.hidden = !plans.length
  choices.innerHTML = plans.map((plan) => `
    <button class="plan-choice${plan.key === 'studio' ? ' featured' : ''}" type="button" data-plan="${escapeAttr(plan.key)}">
      <span class="plan-name">${escapeHtml(plan.label)}</span>
      <span class="plan-price">£${Number(plan.price)}<small> + VAT a month</small></span>
      <span class="plan-includes">${Number(plan.tours)} hosted tours${plan.plainBranding ? ', no Showround logo' : ''}</span>
    </button>`).join('')
  $('#manage-billing').hidden = !billing.canManage || !paying
  $('#manage-billing').textContent = billing.pastDue ? 'Update your card' : account.plan === 'agency' ? 'Manage billing' : 'Upgrade or manage billing'
  $('#plan-footnote').textContent = plans.length ? 'Payment is taken by Stripe. Cancel at any time.' : ''
  $('#plan-footnote').hidden = !plans.length
}

// Both send the person to a page on Stripe. The tour is saved in this
// browser, so it is here when they come back.
async function leaveForStripe(button, address, problem = publishProblem) {
  button.disabled = true
  try {
    const url = await address()
    if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('That page could not be opened.')
    await saveNow()
    location.href = url
  } catch (error) {
    button.disabled = false
    problem(error)
  }
}

// ---- the account dialog ----
// Signing in and out, and what the account is on, without going through
// Publish. It shows the same account the Publish dialog does.

function setAccountStatus(message, problem = false) {
  const status = $('#account-status')
  status.hidden = !message
  status.textContent = message
  status.classList.toggle('problem', problem)
}

function renderAccountButton() {
  const button = $('#account-button')
  const label = account ? `Account: ${account.email}` : 'Sign in'
  button.classList.toggle('signed-in', Boolean(account))
  button.setAttribute('aria-label', label)
  button.title = label
}

function renderAccountDialog() {
  renderAccountButton()
  const body = $('#account-body')
  $('#account-sign-out').hidden = !account
  if (!account) {
    $('#account-title').textContent = offer?.signupOpen ? 'Sign in or start free' : 'Sign in'
    body.innerHTML = `
      <p>You only need an account to have Showround host your tours. Building and exporting them needs none.</p>
      ${offer?.signupOpen ? '<p class="trial-offer"><strong>Try hosting free for 14 days.</strong> One tour of up to five scenes, and no card needed.</p>' : ''}
      <div class="signin">
        <label>Your email address<input id="account-email" type="email" autocomplete="email" spellcheck="false"></label>
        <button class="button publish" type="button" id="account-send-link">${offer?.signupOpen ? 'Start free, or sign in' : 'Email me a sign-in link'}</button>
        <small class="field-hint">There is no password. You are emailed a link, and opening it on this device signs you in.</small>
      </div>`
    return
  }

  const billing = account.billing || {}
  const paying = billing.status === 'active' || billing.status === 'past_due'
  const trialOver = account.trialEndsAt && new Date(account.trialEndsAt) < new Date()
  const rows = [
    ['Signed in as', account.email],
    ['Plan', account.planLabel + (billing.lapsed ? ' (ended)' : billing.pastDue ? ' (payment failed)' : '')],
    ['Hosted tours', account.maxTours ? `${account.tours} of ${account.maxTours}` : String(account.tours)],
    account.plan === 'trial' && account.trialEndsAt ? ['Trial', trialOver ? 'Ended' : `Ends ${longDate(account.trialEndsAt)}`] : null,
    paying && billing.paidUntil ? ['Next payment', longDate(billing.paidUntil)] : null,
    billing.lapsed && account.tours ? ['Tours deleted on', longDate(billing.deletesOn)] : null,
    account.owner ? null : ['Branding on hosted tours', account.plainBranding ? 'One small credit line' : 'Showround logo'],
  ].filter(Boolean)
  const plans = !account.owner && billing.enabled && !paying ? (offer?.plans || []).filter((plan) => plan.price > 0) : []
  $('#account-title').textContent = 'Your account'
  body.innerHTML = `
    <dl class="account-facts">${rows.map(([name, value]) => `<div><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
    ${plans.length ? `<p class="account-prompt">${billing.lapsed ? 'Choose a plan to bring your tours back online.' : 'Choose a plan to keep your tours online after the trial.'}</p>
      <div class="plan-choices">${plans.map((plan) => `
        <button class="plan-choice${plan.key === 'studio' ? ' featured' : ''}" type="button" data-plan="${escapeAttr(plan.key)}">
          <span class="plan-name">${escapeHtml(plan.label)}</span>
          <span class="plan-price">£${Number(plan.price)}<small> + VAT a month</small></span>
          <span class="plan-includes">${Number(plan.tours)} hosted tours${plan.plainBranding ? ', no Showround logo' : ''}</span>
        </button>`).join('')}</div>
      <small class="field-hint">Payment is taken by Stripe. Cancel at any time.</small>` : ''}
    ${billing.canManage && paying ? `<button class="button secondary" type="button" id="account-billing">${billing.pastDue ? 'Update your card' : 'Change plan, card or cancel'}</button>
      <small class="field-hint">Opens your billing page on Stripe, where you can also download invoices.</small>` : ''}
    ${account.owner ? '<a class="button secondary" href="../admin/" target="_blank" rel="noopener">Manage accounts</a>' : ''}`
}

async function openAccountDialog() {
  setAccountStatus('')
  renderAccountDialog()
  $('#account-dialog').showModal()
  // The offer decides what a signed-out person is shown, so it is waited for.
  if (!offer && publishEnabled) offer = await fetchPlans().catch(() => null)
  await refreshPublishedTours()
  renderAccountDialog()
}

async function accountDialogClick(event) {
  const problem = (error) => setAccountStatus(error.message, true)
  if (event.target.closest('#account-send-link')) {
    const email = $('#account-email').value.trim()
    if (!email) {
      setAccountStatus('Enter your email address.', true)
      $('#account-email').focus()
      return
    }
    const button = event.target.closest('#account-send-link')
    button.disabled = true
    try {
      await requestSignInLink(email)
      setAccountStatus(offer?.signupOpen
        ? `A sign-in link is on its way to ${email}. Open it on this device. It works for 20 minutes.`
        : `If ${email} has a Showround account, a sign-in link is on its way. Open it on this device. It works for 20 minutes.`)
    } catch (error) {
      problem(error)
    } finally {
      button.disabled = false
    }
    return
  }
  const plan = event.target.closest('[data-plan]')
  if (plan) return leaveForStripe(plan, () => startCheckout(plan.dataset.plan), problem)
  const manage = event.target.closest('#account-billing')
  if (manage) return leaveForStripe(manage, openBilling, problem)
}

// Back from paying. Stripe tells the server separately, which can take a
// few seconds, so the account is asked for until it shows the plan.
async function returnFromCheckout() {
  if (!publishEnabled || new URLSearchParams(location.search).get('billing') !== 'done') return
  history.replaceState(null, '', location.pathname + location.hash)
  if (!storedSession()) return
  notify('Thank you. Setting up your plan…')
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try { account = await fetchAccount() } catch { return }
    if (account.billing?.status === 'active') {
      notify(`You are on the ${account.planLabel} plan`)
      if (state.scenes.length) openPublishDialog()
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  notify('Your payment is still being confirmed. Open Publish in a moment to see your plan.')
}

function setPublishStatus(message, problem = false) {
  const status = $('#publish-status')
  status.hidden = !message
  status.textContent = message
  status.classList.toggle('problem', problem)
}

const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

// What the Publish dialog shows depends on who, if anyone, is signed in.
function renderAccount() {
  const signedIn = Boolean(account)
  $('#publish-signin').hidden = signedIn
  $('#publish-account').hidden = !signedIn
  $('#publish-fields').hidden = !signedIn
  $('#published-tours').hidden = !signedIn
  $('#manage-accounts').hidden = !account?.owner
  renderAccountButton()
  $('#confirm-publish').hidden = !signedIn
  document.querySelectorAll('[data-owner-only]').forEach((element) => { element.hidden = !account?.owner })
  $('#trial-offer').hidden = !offer?.signupOpen
  $('#send-signin-link').textContent = offer?.signupOpen ? 'Start free, or sign in' : 'Email me a sign-in link'
  const cheapest = (offer?.plans || []).filter((plan) => plan.price > 0).sort((a, b) => a.price - b.price)[0]
  $('#plans-from').hidden = !offer?.billing || !cheapest
  if (cheapest) $('#plans-from').textContent = `Plans from £${cheapest.price} + VAT a month after the trial. Building and exporting tours stays free.`
  renderPlanPanel()
  if (!signedIn) {
    $('#publish-result').hidden = true
    return
  }

  const trialOver = account.trialEndsAt && new Date(account.trialEndsAt) < new Date()
  $('#account-summary').textContent = [
    account.email,
    account.planLabel,
    account.maxTours ? `${account.tours} of ${plural(account.maxTours, 'tour')}` : '',
    account.plan === 'trial' ? `up to ${account.maxScenes} scenes a tour` : '',
    account.trialEndsAt ? (trialOver ? 'trial ended' : `ends ${shortDate(account.trialEndsAt)}`) : '',
  ].filter(Boolean).join(' · ')

  const hint = $('#publish-branding-hint')
  hint.hidden = account.owner
  hint.textContent = account.plainBranding
    ? `Your plan swaps the Showround logo on hosted tours for one small line: ${plainCredit.replace(/<[^>]+>/g, '')}.`
    : 'Hosted tours carry the Showround logo. The Studio and Agency plans swap it for one small credit line.'
  updatePublishNote()
}

// Says why the tour cannot be published as it is, or what will be published.
function updatePublishNote() {
  const videos = state.scenes.filter((scene) => !isPhotoScene(scene))
  const tooMany = account && state.scenes.length > account.maxScenes
  const trialOver = account?.trialEndsAt && new Date(account.trialEndsAt) < new Date()
  $('#publish-size-note').textContent = videos.length
    ? `Hosted tours are photos only for now. Remove the ${videos.length === 1 ? 'video scene' : `${videos.length} video scenes`} to publish this tour, or export it and host it yourself.`
    : account?.billing?.lapsed ? 'Choose a plan above to publish and to bring your tours back online.'
    : trialOver ? 'Your free trial has ended, so nothing more can be published with it.'
      : tooMany ? `${account.planLabel === 'Free trial' ? 'The free trial' : 'Your plan'} hosts tours of up to ${account.maxScenes} scenes. This tour has ${state.scenes.length}.`
        : `Photos are published at the ${exportSizes[state.exportSize].label} size, ${exportSizes[state.exportSize].maxWidth} pixels wide. Choose the size under Compress and export.`
  $('#confirm-publish').disabled = Boolean(videos.length) || Boolean(tooMany) || Boolean(trialOver) || Boolean(account?.billing?.lapsed) || publishing
}

async function sendSignInLink() {
  const email = $('#signin-email').value.trim()
  if (!email) {
    setPublishStatus('Enter your email address.', true)
    $('#signin-email').focus()
    return
  }
  const button = $('#send-signin-link')
  button.disabled = true
  try {
    await requestSignInLink(email)
    setPublishStatus(offer?.signupOpen
      ? `A sign-in link is on its way to ${email}. Open it on this device. It works for 20 minutes.`
      : `If ${email} has a Showround account, a sign-in link is on its way. Open it on this device. It works for 20 minutes.`)
  } catch (error) {
    setPublishStatus(error.message, true)
  } finally {
    button.disabled = false
  }
}

// A sign-in link opens the editor with its token after the #. The token is
// taken out of the address at once, so it is not left in the address bar or
// the browser's history, and then exchanged for a session.
async function signInFromLink() {
  const match = /^#signin=([A-Za-z0-9_-]{20,100})$/.exec(location.hash)
  if (!match || !publishEnabled) return
  history.replaceState(null, '', location.pathname + location.search)
  try {
    account = await signInWithLink(match[1])
    notify(`Signed in as ${account.email}`)
  } catch (error) {
    notify(error.message)
  }
}

function publishedDate(value) {
  const date = new Date(value)
  // With the time, because two tours published on one day can share a name.
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function embedCodeFor(tour) {
  return `<iframe src="${escapeAttr(tour.embedUrl)}" title="${escapeAttr(tour.name || 'Virtual tour')}" width="100%" height="600" style="border:0;border-radius:12px;max-width:100%" loading="lazy" allowfullscreen></iframe>`
}

function updatePublishTarget() {
  const replacing = publishedTours.find((tour) => tour.id === $('#publish-target').value)
  $('#publish-target-hint').textContent = replacing
    ? `Replaces what is at that tour's link. The link stays the same, so anywhere it is already shared or embedded shows the new version.`
    : 'Gets a link of its own.'
  $('#confirm-publish').textContent = replacing ? 'Publish update' : 'Publish'
}

function renderPublishedTours() {
  const target = $('#publish-target')
  const wanted = publishedTours.some((tour) => tour.id === target.value) ? target.value
    : publishedTours.some((tour) => tour.id === state.publishedId) ? state.publishedId : ''
  target.innerHTML = '<option value="">A new tour</option>' + publishedTours.map((tour) => (
    `<option value="${escapeAttr(tour.id)}">Update: ${escapeHtml(tour.name)} (${escapeHtml(publishedDate(tour.updatedAt))})</option>`
  )).join('')
  target.value = wanted
  updatePublishTarget()

  $('#published-count').textContent = publishedTours.length ? `(${publishedTours.length})` : ''
  $('#published-list').innerHTML = publishedTours.length ? publishedTours.map((tour) => `
    <div class="published-tour">
      <div>
        <strong>${escapeHtml(tour.name)}</strong>
        <small>${plural(tour.scenes, 'scene')} · ${formatBytes(tour.bytes)} · updated ${escapeHtml(publishedDate(tour.updatedAt))}</small>
      </div>
      <button class="text-button" type="button" data-share-tour="${escapeAttr(tour.id)}">Share</button>
      <button class="text-button" type="button" data-delete-tour="${escapeAttr(tour.id)}">Delete</button>
    </div>`).join('') : '<p class="published-empty">Nothing published yet.</p>'
}

// When the server no longer accepts the session, the dialog goes back to
// asking the person to sign in.
function publishProblem(error) {
  if (error.status === 401) {
    account = null
    publishedTours = []
    renderPublishedTours()
    renderAccount()
    setPublishStatus('Sign in to publish.', true)
    return
  }
  setPublishStatus(error.message, true)
}

async function refreshPublishedTours() {
  if (!offer && publishEnabled) fetchPlans().then((value) => { offer = value; renderAccount() }).catch(() => {})
  if (!storedSession()) {
    account = null
    publishedTours = []
    renderPublishedTours()
    renderAccount()
    return
  }
  try {
    ;[account, publishedTours] = await Promise.all([fetchAccount(), listTours()])
    if ($('#publish-status').classList.contains('problem')) setPublishStatus('')
  } catch (error) {
    publishedTours = []
    if (error.status === 401) account = null
    if (error.status !== 401 || $('#publish-dialog').open) publishProblem(error)
  }
  renderPublishedTours()
  renderAccount()
}

function openPublishDialog() {
  if (!state.scenes.length) {
    notify('Add scenes before publishing')
    return
  }
  syncBrandingToggles()
  updatePublishNote()
  $('#publish-result').hidden = true
  renderCardSources()
  if (!publishing) setPublishStatus('')
  renderAccount()
  $('#publish-dialog').showModal()
  refreshPublishedTours()
}

async function runPublish() {
  if (publishing || !account) return

  publishing = true
  const button = $('#confirm-publish')
  button.disabled = true
  $('#publish-result').hidden = true
  setPublishStatus('Preparing photos…')
  const size = exportSizes[state.exportSize]
  const scenes = [...state.scenes]
  try {
    const manifest = tourManifest(scenes.map(({ id, ref, hideFromMenu, viewLimit, kind, name, fileName, hotspots }) => ({
      id, ...(ref ? { ref } : {}), ...(hideFromMenu ? { hideFromMenu: true } : {}), ...(viewLimit ? { viewLimit } : {}), kind, name, fileName, duration: 0, hotspots,
    })), null)
    const from = cardSource($('#card-source').value)
    state.cardView = from.keep
    const cards = from.scene ? await renderTourCards(from.scene.file, from.view) : {}
    const strip = from.scene ? await renderTourStrip(from.scene.file, from.view, from.scene.viewLimit) : null
    if (strip) cards.strip = strip.blob
    const tour = await publishTour({
      manifest,
      cards,
      teaser: strip?.mode,
      tourId: $('#publish-target').value || null,
      async photoFor(sceneId) {
        const scene = scenes.find((item) => item.id === sceneId)
        const photo = scene && await republishedPhoto(scene.file, size)
        if (!photo) throw new Error(`${scene?.name || 'A scene'} could not be read as a photo, so the tour was not published.`)
        return photo
      },
      onProgress(sent, total) {
        setPublishStatus(sent < total ? `Uploading photo ${sent + 1} of ${total}…` : 'Finishing…')
      },
    })
    state.publishedId = tour.id
    showShare(tour)
    setPublishStatus(`Published. ${plural(tour.scenes, 'scene')}, ${formatBytes(tour.bytes)}.`)
    notify('Tour published')
    await refreshPublishedTours()
  } catch (error) {
    publishProblem(error)
  } finally {
    publishing = false
    updatePublishNote()
  }
}

// ---- The photo card, and the code for linking to a hosted tour -------------

// Where the tour's picture is taken from. "start" is where visitors begin,
// "now" is what the editor is showing, and "kept" is the view chosen the last
// time, so that publishing an update does not quietly change the picture.
function cardSource(choice) {
  const photo = (scene) => (scene && isPhotoScene(scene) ? scene : null)
  const kept = state.cardView && photo(state.scenes.find((scene) => scene.id === state.cardView.sceneId))
  if (choice === 'kept' && kept) return { scene: kept, view: state.cardView, keep: state.cardView }
  const active = photo(state.scenes.find((scene) => scene.id === state.activeSceneId))
  if (choice === 'now' && active) {
    const view = state.renderer.getView()
    return { scene: active, view, keep: { sceneId: active.id, ...view } }
  }
  const entry = photo(state.scenes.find((scene) => scene.id === entrySceneId())) || state.scenes.find(isPhotoScene)
  return { scene: entry || null, view: entry?.id === entrySceneId() ? state.entryView : null, keep: null }
}

function renderCardSources() {
  const kept = cardSource('kept').keep
  const active = state.scenes.find((scene) => scene.id === state.activeSceneId)
  const options = [
    ...(kept ? [['kept', `The view chosen before (${cardSource('kept').scene.name})`]] : []),
    ['start', 'The start of the tour'],
    ...(active && isPhotoScene(active) ? [['now', `What the editor is showing now (${active.name})`]] : []),
  ]
  $('#card-source').innerHTML = options.map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`).join('')
}

let sharedTour = null
let shareKind = 'button'

function showShare(tour) {
  sharedTour = tour
  $('#publish-link').value = tour.url
  $('#open-publish-link').href = tour.url
  $('#share-label').value = state.share.label
  $('#share-style').value = state.share.style
  $('#share-color').value = state.share.color
  $('#share-shape').value = state.share.shape
  $('#share-name').checked = state.share.showName
  $('#publish-result').hidden = false
  renderShare()
}

function renderShare() {
  if (!sharedTour) return
  const options = state.share
  const card = shareKind === 'card'
  const teaser = shareKind === 'teaser'
  const picture = teaser ? sharedTour.teaserUrl : sharedTour.cards?.[options.shape]
  document.querySelectorAll('#share-kinds [data-share]').forEach((button) => button.classList.toggle('selected', button.dataset.share === shareKind))
  $('#share-options').hidden = shareKind === 'embed' || ((card || teaser) && !picture && !Object.keys(sharedTour.cards || {}).length)
  $('#share-shape-field').hidden = !card && !teaser
  $('#share-name-field').hidden = !card && !teaser
  $('#share-hint').textContent = shareKind === 'button' ? 'A button that opens the tour in a new tab.'
    : shareKind === 'embed' ? 'The tour itself, inside your page.'
      : teaser && picture ? (sharedTour.teaser ? 'A moving view that pans slowly across the scene and opens the tour in a new tab. It is much lighter than the whole tour, so it suits a home page.' : 'This teaser shows a still photo, because its scene is fixed in place or the tour was last published before teasers could move. Publish an update from a scene that can turn to make it move.')
      : teaser ? 'This tour has no teaser yet. Publish an update to make one.'
      : picture ? 'A photo from the tour that opens it in a new tab. Publishing an update refreshes the photo wherever the card is used.'
        : 'This tour has no photo for its card yet. Publish an update to make one.'

  const code = shareKind === 'button' ? buttonCode(sharedTour, options)
    : shareKind === 'embed' ? embedCodeFor(sharedTour)
      : teaser ? (picture ? teaserCode(sharedTour, options) : '')
        : picture ? cardCode(sharedTour, options, picture) : ''
  $('#share-code').value = code
  $('#share-code-field').hidden = !code
  $('#copy-share-code').hidden = !code

  // Shown as it will look on a website. Drawn in a shadow root so that none
  // of the editor's own styles reach it, and with the picture's address
  // marked with the version so the editor never shows the previous one.
  const preview = $('#share-preview')
  const root = preview.shadowRoot || preview.attachShadow({ mode: 'open' })
  preview.hidden = shareKind === 'embed' || !code
  root.innerHTML = preview.hidden ? '' : card ? cardCode(sharedTour, options, `${picture}?v=${encodeURIComponent(sharedTour.version)}`)
    : teaser ? teaserCode(sharedTour, options, `${teaserAddress(sharedTour, options)}&v=${encodeURIComponent(sharedTour.version)}`) : code
}

function updateShare() {
  state.share = shareOptions({
    ...state.share,
    label: $('#share-label').value,
    style: $('#share-style').value,
    color: $('#share-color').value,
    shape: $('#share-shape').value,
    showName: $('#share-name').checked,
  })
  renderShare()
}

async function copyText(text, done) {
  try {
    await navigator.clipboard.writeText(text)
    notify(done)
  } catch {
    notify('Copying was blocked. Select the text and copy it by hand.')
  }
}

function requestDeletePublished(id) {
  const tour = publishedTours.find((item) => item.id === id)
  if (!tour) return
  askConfirm({
    title: `Delete the published "${tour.name}"?`,
    copy: 'Its link and any embeds of it will stop working straight away. The tour in this editor is not affected.',
    action: 'Delete published tour',
    async onConfirm() {
      try {
        await deleteTour(id)
        if (state.publishedId === id) state.publishedId = null
        notify('Published tour deleted')
      } catch (error) {
        publishProblem(error)
      }
      refreshPublishedTours()
    },
  })
}

function openCompressDialog() {
  if (!state.scenes.length) {
    notify('Add scenes before exporting')
    return
  }
  const videos = state.scenes.filter((scene) => !isPhotoScene(scene))
  const videoBytes = videos.reduce((total, scene) => total + scene.file.size, 0)
  const note = $('#compress-video-note')
  note.hidden = !videos.length
  if (videos.length) {
    note.textContent = videos.length === state.scenes.length
      ? `This tour is all video, which Showround cannot compress yet, so this export will be the same size as a backup.`
      : `The ${videos.length === 1 ? 'video in this tour is' : `${videos.length} videos in this tour are`} included as ${videos.length === 1 ? 'it is' : 'they are'} (${formatBytes(videoBytes)}). Showround cannot compress video yet.`
  }
  $('#compress-source-note').hidden = !state.compressed
  syncBrandingToggles()
  $('#compress-dialog').showModal()
  refreshCompressSummary()
}

// Counts the media only. The player that travels with every tour adds about
// the same megabyte to either kind of export.
async function refreshCompressSummary() {
  const size = exportSizes[state.exportSize]
  document.querySelectorAll('[data-size]').forEach((button) => {
    const chosen = button.dataset.size === size.key
    button.classList.toggle('selected', chosen)
    button.setAttribute('aria-pressed', chosen)
  })
  const scenes = [...state.scenes]
  const full = scenes.reduce((total, scene) => total + scene.file.size, 0)
  $('#size-full').textContent = formatBytes(full)
  $('#size-compressed').textContent = 'Working it out…'
  const sizes = await Promise.all(scenes.map(async (scene) => (
    (isPhotoScene(scene) && await compressPhoto(scene.file, size))?.size ?? scene.file.size
  )))
  // The author may have picked the other size while this one was measured.
  if (exportSizes[state.exportSize] !== size || !$('#compress-dialog').open) return
  const total = sizes.reduce((sum, bytes) => sum + bytes, 0)
  const saving = full ? Math.round((1 - total / full) * 100) : 0
  $('#size-compressed').textContent = saving > 0 ? `${formatBytes(total)}, ${saving}% smaller` : `${formatBytes(total)}, no smaller`
}

// Autosave. Rather than ask every edit to remember to save, the tour is
// compared with what was last stored about once a second and written when it
// differs. Edits happen in dozens of places, and this cannot miss one.
const SAVE_INTERVAL = 1000
const SAVE_RETRY_DELAY = 15000
// Scene id to the file last stored for it. Compared by identity, so an
// imported tour that reuses a scene id still gets its own media written.
const storedMedia = new Map()
let storedProject = null
let saving = false
let autosaveReady = false
let nextSaveAttempt = 0

const saveStates = {
  saved: ['Saved in this browser', ''],
  saving: ['Saving…', 'is-saving'],
  full: ['Not saved, this browser is out of storage space', 'is-unsaved'],
  failed: ['Not saved, this browser is blocking storage', 'is-unsaved'],
}

function setSaveState(name) {
  const [text, className] = saveStates[name]
  $('#save-state-text').textContent = text
  $('#save-state').className = `save-state ${className}`
}

function projectSnapshot() {
  return JSON.stringify({
    format: 1,
    name: state.projectName,
    theme: state.theme,
    entrySceneId: state.entrySceneId,
    entryView: state.entryView,
    compressed: state.compressed,
    showRefs: state.showRefs,
    plainBranding: state.plainBranding,
    retiredRefs: state.retiredRefs,
    publishedId: state.publishedId,
    cardView: state.cardView,
    share: state.share,
    activeSceneId: state.activeSceneId,
    scenes: state.scenes.map(({ id, ref, hideFromMenu, viewLimit, kind, name, fileName, thumbnail, duration, hotspots }) => (
      { id, ref, hideFromMenu: hideFromMenu === true, viewLimit: viewLimit || null, kind, name, fileName, thumbnail, duration, hotspots }
    )),
  })
}

async function saveNow() {
  if (!autosaveReady || saving || performance.now() < nextSaveAttempt) return
  const project = projectSnapshot()
  const scenes = [...state.scenes]
  const unsaved = scenes.filter((scene) => storedMedia.get(scene.id) !== scene.file)
  const keep = new Set(scenes.map((scene) => scene.id))
  const gone = [...storedMedia.keys()].filter((id) => !keep.has(id))
  if (project === storedProject && !unsaved.length && !gone.length) return

  saving = true
  // Only shown for media, which can take a moment. Details save too quickly
  // for the label to do anything but flicker.
  if (unsaved.length) setSaveState('saving')
  try {
    for (const scene of unsaved) {
      await putMedia(scene.id, scene.file)
      storedMedia.set(scene.id, scene.file)
    }
    await saveProject(project)
    if (gone.length) {
      await deleteMedia(gone)
      gone.forEach((id) => storedMedia.delete(id))
    }
    storedProject = project
    setSaveState('saved')
    // Asks the browser not to clear the tour when the disk runs low.
    if (scenes.length) navigator.storage?.persist?.().catch(() => {})
  } catch (error) {
    setSaveState(error?.name === 'QuotaExceededError' ? 'full' : 'failed')
    nextSaveAttempt = performance.now() + SAVE_RETRY_DELAY
  } finally {
    saving = false
  }
}

async function restoreProject() {
  try {
    const saved = await loadProject()
    // Anything added while the saved tour was being read wins over it.
    if (saved && !state.scenes.length) {
      const project = JSON.parse(saved.project)
      const scenes = []
      for (const scene of Array.isArray(project.scenes) ? project.scenes : []) {
        const stored = saved.media.get(scene.id)
        if (!stored) continue
        const file = stored instanceof File ? stored : new File([stored], scene.fileName, { type: stored.type || mimeForFile(scene.fileName) })
        scenes.push({
          ...scene,
          hotspots: Array.isArray(scene.hotspots) ? scene.hotspots : [],
          viewLimit: viewLimitFrom(scene.viewLimit) || undefined,
          file,
          url: URL.createObjectURL(file),
        })
        storedMedia.set(scene.id, file)
      }
      // Media left behind by a save that was cut short is cleared on the next
      // save, because storedMedia only lists what the tour still uses.
      const orphans = [...saved.media.keys()].filter((id) => !storedMedia.has(id))
      if (orphans.length) deleteMedia(orphans).catch(() => {})

      state.scenes = scenes
      state.projectName = typeof project.name === 'string' ? project.name : 'Untitled tour'
      state.theme = themeFrom(project.theme)
      state.entrySceneId = project.entrySceneId || null
      state.entryView = viewFrom(project.entryView)
      state.compressed = compressedFrom(project.compressed)
      state.showRefs = project.showRefs === true
      state.plainBranding = project.plainBranding === true
      state.retiredRefs = refsFrom(project.retiredRefs)
      state.publishedId = typeof project.publishedId === 'string' ? project.publishedId : null
      const cardView = viewFrom(project.cardView)
      state.cardView = cardView && typeof project.cardView.sceneId === 'string' ? { sceneId: project.cardView.sceneId, ...cardView } : null
      state.share = shareOptions(project.share || {})
      ensureRefs()
      $('#project-name').value = state.projectName
      renderScenes()
      const open = scenes.find((scene) => scene.id === project.activeSceneId) || scenes.find((scene) => scene.id === entrySceneId())
      if (open) selectScene(open.id)
    }
  } catch (error) {
    // An unreadable save is not restored in part. The next save replaces it.
    console.warn('Showround could not reopen the saved tour', error)
  }
  autosaveReady = true
  setInterval(saveNow, SAVE_INTERVAL)
  // A last chance to catch an edit made in the second before the tab goes.
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow() })
  window.addEventListener('pagehide', saveNow)
}

function bindEvents() {
  const sceneList = $('#scene-list')
  // Double-clicking a name renames it. The first click re-renders the list,
  // which stops the browser seeing a dblclick, so the pair is timed here.
  let lastNameClick = { id: null, at: 0 }
  sceneList.addEventListener('click', (event) => {
    const rename = event.target.closest('[data-rename-scene]')
    if (rename) return startRenameScene(rename.dataset.renameScene)
    const menu = event.target.closest('[data-menu-scene]')
    if (menu) return toggleSceneInMenu(menu.dataset.menuScene)
    const remove = event.target.closest('[data-delete-scene]')
    if (remove) return requestDeleteScene(remove.dataset.deleteScene)
    const open = event.target.closest('[data-scene]')
    if (!open) return
    const id = open.dataset.scene
    if (event.target.closest('.scene-copy strong')) {
      const now = performance.now()
      if (lastNameClick.id === id && now - lastNameClick.at < 450) {
        lastNameClick = { id: null, at: 0 }
        return startRenameScene(id)
      }
      lastNameClick = { id, at: now }
    }
    selectScene(id)
  })
  sceneList.addEventListener('keydown', (event) => {
    if (!event.target.matches('[data-rename-input]')) return
    if (event.key === 'Enter') { event.preventDefault(); finishRenameScene(true) }
    if (event.key === 'Escape') { event.stopPropagation(); finishRenameScene(false) }
  })
  sceneList.addEventListener('focusout', (event) => {
    if (event.target.matches('[data-rename-input]')) finishRenameScene(true)
  })

  const input = $('#media-input')
  ;['#add-scenes', '#upload-card', '#empty-upload'].forEach((selector) => {
    $(selector).addEventListener('click', () => input.click())
  })
  input.addEventListener('change', () => {
    addFiles(input.files)
    input.value = ''
  })
  $('#add-hotspot').addEventListener('click', beginAddHotspot)
  $('#add-info').addEventListener('click', beginAddInfo)
  $('#confirm-hotspot').addEventListener('click', confirmHotspot)
  $('#confirm-info').addEventListener('click', confirmInfo)
  $('#hotspot-dialog').addEventListener('close', cancelAddHotspot)
  $('#info-dialog').addEventListener('close', cancelAddHotspot)
  $('#close-inspector').addEventListener('click', closeInspector)
  $('#play').addEventListener('click', () => {
    if (isPhotoScene(activeScene())) return
    video.paused ? playVideo() : video.pause()
  })
  $('#scrubber').addEventListener('click', (event) => {
    if (isPhotoScene(activeScene()) || !Number.isFinite(video.duration)) return
    const rect = event.currentTarget.getBoundingClientRect()
    video.currentTime = ((event.clientX - rect.left) / rect.width) * video.duration
  })
  $('#project-name').addEventListener('input', (event) => { state.projectName = event.target.value })
  $('#backup-tour').addEventListener('click', () => exportTour())
  $('#compress-tour').addEventListener('click', openCompressDialog)
  $('#publish-tour').addEventListener('click', openPublishDialog)
  $('#confirm-publish').addEventListener('click', runPublish)
  $('#publish-target').addEventListener('change', updatePublishTarget)
  $('#send-signin-link').addEventListener('click', sendSignInLink)
  $('#plan-choices').addEventListener('click', (event) => {
    const button = event.target.closest('[data-plan]')
    if (button) leaveForStripe(button, () => startCheckout(button.dataset.plan))
  })
  $('#manage-billing').addEventListener('click', (event) => leaveForStripe(event.currentTarget, openBilling))
  // Enter in this field would otherwise close the dialog.
  $('#signin-email').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    $('#send-signin-link').click()
  })
  $('#account-button').addEventListener('click', openAccountDialog)
  $('#account-body').addEventListener('click', accountDialogClick)
  $('#account-body').addEventListener('keydown', (event) => {
    // Enter in the email box asks for the link, and does not close the dialog.
    if (event.key === 'Enter' && event.target.id === 'account-email') {
      event.preventDefault()
      $('#account-send-link').click()
    }
  })
  $('#account-sign-out').addEventListener('click', async () => {
    await signOut()
    notify('Signed out')
    await refreshPublishedTours()
    setAccountStatus('')
    renderAccountDialog()
  })
  $('#sign-out').addEventListener('click', async () => {
    await signOut()
    setPublishStatus('')
    notify('Signed out')
    refreshPublishedTours()
  })
  $('#copy-publish-link').addEventListener('click', () => copyText($('#publish-link').value, 'Link copied'))
  $('#copy-share-code').addEventListener('click', () => copyText($('#share-code').value, 'Code copied'))
  $('#share-kinds').addEventListener('click', (event) => {
    const choice = event.target.closest('[data-share]')
    if (!choice) return
    shareKind = choice.dataset.share
    renderShare()
  })
  $('#share-options').addEventListener('input', updateShare)
  $('#published-list').addEventListener('click', (event) => {
    const share = event.target.closest('[data-share-tour]')
    const tour = share && publishedTours.find((item) => item.id === share.dataset.shareTour)
    if (tour) {
      showShare(tour)
      $('#publish-result').scrollIntoView({ block: 'nearest' })
      return
    }
    const remove = event.target.closest('[data-delete-tour]')
    if (remove) requestDeletePublished(remove.dataset.deleteTour)
  })
  $('#size-choices').addEventListener('click', (event) => {
    const choice = event.target.closest('[data-size]')
    if (!choice) return
    state.exportSize = choice.dataset.size
    refreshCompressSummary()
  })
  $('#confirm-compress').addEventListener('click', () => exportTour(exportSizes[state.exportSize]))
  const importInput = $('#import-input')
  $('#import-tour').addEventListener('click', () => importInput.click())
  importInput.addEventListener('change', () => {
    requestImport(importInput.files[0])
    importInput.value = ''
  })
  $('#backup-before-replace').addEventListener('click', async (event) => {
    event.currentTarget.disabled = true
    await exportTour()
    event.currentTarget.disabled = false
    renderReplaceWarning()
  })
  $('#confirm-replace').addEventListener('click', () => {
    const file = state.pendingImport
    state.pendingImport = null
    if (file) applyImportedTour(file)
  })
  $('#replace-dialog').addEventListener('close', () => { state.pendingImport = null })
  $('#preview-tour').addEventListener('click', togglePreview)

  $('#hotspot-label').addEventListener('input', (event) => {
    activeHotspot().label = event.target.value
    renderInspectorOverview()
    renderHotspots()
    renderScenes()
  })
  $('#hotspot-description').addEventListener('input', (event) => {
    activeHotspot().description = event.target.value
    renderHotspots()
  })
  $('#hotspot-target').addEventListener('change', (event) => {
    const hotspot = activeHotspot()
    hotspot.targetSceneId = event.target.value
    // An arrival view belongs to the scene it was chosen in.
    delete hotspot.targetView
    renderArrivalView(hotspot)
  })
  $('#arrival-view-choose').addEventListener('click', () => {
    const hotspot = activeHotspot()
    if (hotspot) enterViewPicker({ mode: 'arrival', sourceSceneId: state.activeSceneId, hotspotId: hotspot.id })
  })
  $('#arrival-view-reset').addEventListener('click', () => {
    const hotspot = activeHotspot()
    if (!hotspot) return
    delete hotspot.targetView
    renderArrivalView(hotspot)
    notify('Arrival view reset to the default')
  })
  $('#set-start-view').addEventListener('click', () => enterViewPicker({ mode: 'entry' }))
  $('#view-picker-use').addEventListener('click', () => exitViewPicker(state.renderer.getView()))
  $('#view-picker-default').addEventListener('click', () => exitViewPicker(null))
  $('#view-picker-cancel').addEventListener('click', () => exitViewPicker())
  document.querySelectorAll('[data-icon-search]').forEach((field) => {
    field.addEventListener('input', () => {
      const container = document.getElementById(field.dataset.iconSearch)
      container.dataset.query = field.value
      filterIconPicker(container)
    })
    // Enter in a search box inside a dialog form would otherwise submit it.
    field.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault() })
  })
  bindIconPicker($('#hotspot-icon-picker'), (icon) => {
    activeHotspot().icon = icon
    renderHotspots()
    renderInspectorOverview()
  })
  bindIconPicker($('#new-hotspot-icon-picker'), (icon) => { state.pendingIcon = icon })
  bindIconPicker($('#new-info-icon-picker'), (icon) => { state.pendingIcon = icon })
  bindCharCount('#hotspot-description', '#hotspot-description-count')
  bindCharCount('#new-info-description', '#new-info-description-count')
  $('#tour-settings').addEventListener('click', openSettings)
  $('#new-tour').addEventListener('click', requestNewTour)
  $('#look-choices').addEventListener('click', (event) => {
    const choice = event.target.closest('[data-look]')
    if (choice) setLookMode(choice.dataset.look)
  })
  $('#look-recentre').addEventListener('click', recentreLook)
  $('#scene-in-menu').addEventListener('change', () => toggleSceneInMenu(state.activeSceneId))
  document.querySelectorAll('[data-plain-branding]').forEach((input) => {
    input.addEventListener('change', () => {
      state.plainBranding = input.checked
      syncBrandingToggles()
    })
  })
  $('#show-refs').addEventListener('change', (event) => {
    state.showRefs = event.target.checked
    renderScenes()
  })
  $('#confirm-action').addEventListener('click', () => {
    const run = pendingConfirm
    pendingConfirm = null
    run?.()
  })
  $('#confirm-dialog').addEventListener('close', () => { pendingConfirm = null })
  ;['hotspot', 'info'].forEach((kind) => {
    $(`#${kind}-swatches`).addEventListener('click', (event) => {
      const choice = event.target.closest('[data-color]')
      if (!choice) return
      event.preventDefault()
      applyThemeColor(kind, choice.dataset.color)
    })
    $(`#${kind}-hex`).addEventListener('input', (event) => {
      const applied = applyThemeColor(kind, event.target.value)
      event.target.classList.toggle('invalid', !applied && event.target.value.trim() !== '')
    })
    $(`#${kind}-hex`).addEventListener('blur', renderThemeControls)
  })
  $('#embed-tour').addEventListener('click', openEmbedDialog)
  $('#whats-new').addEventListener('click', openWhatsNew)
  $('#copy-embed').addEventListener('click', copyEmbedCode)
  ;['#embed-base', '#embed-width', '#embed-height'].forEach((selector) => {
    $(selector).addEventListener('input', refreshEmbedCode)
  })
  $('#delete-hotspot').addEventListener('click', () => deleteInteraction(state.activeHotspotId))

  video.addEventListener('loadedmetadata', () => {
    const scene = activeScene()
    if (scene && !isPhotoScene(scene)) scene.duration = video.duration
    renderScenes()
    updateTimeline()
  })
  video.addEventListener('timeupdate', updateTimeline)
  video.addEventListener('play', updateTimeline)
  video.addEventListener('pause', updateTimeline)

  const shell = $('#viewer-shell')
  ;['dragenter', 'dragover'].forEach((name) => shell.addEventListener(name, (event) => {
    event.preventDefault()
    $('#drop-overlay').classList.add('visible')
  }))
  ;['dragleave', 'drop'].forEach((name) => shell.addEventListener(name, (event) => {
    event.preventDefault()
    $('#drop-overlay').classList.remove('visible')
  }))
  shell.addEventListener('drop', (event) => addFiles(event.dataTransfer.files))
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      cancelAddHotspot()
      if (state.pickingView) exitViewPicker()
    }
    const isFormControl = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(event.target.tagName) || event.target.isContentEditable
    if (event.code === 'Space' && !isFormControl) {
      event.preventDefault()
      if (activeScene() && !isPhotoScene(activeScene())) video.paused ? playVideo() : video.pause()
    }
  })
  window.addEventListener('beforeunload', () => state.scenes.forEach((scene) => URL.revokeObjectURL(scene.url)))
}

state.renderer = createViewer()
bindEvents()
refreshWhatsNewBadge()
renderScenes()
renderInspectorOverview()
// The tour is restored first, so that signing in or coming back from paying
// finds it open. Then who is signed in, which decides what Settings offers.
restoreProject()
signInFromLink()
  .then(() => returnFromCheckout())
  .then(() => { if (publishEnabled && storedSession() && !account) return refreshPublishedTours() })
  .then(() => renderAccount())
  .catch(() => {})
