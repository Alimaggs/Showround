# Showround

_by Chaos Created_

Showround is a browser-based editor for turning 360-degree videos and photos into interactive tours. Upload scenes, connect them with hotspots, add information points, preview the journey, and export a self-contained tour package.

## Media

New scenes are 360-degree stills (JPG, PNG, WebP) only for now: `VIDEO_UPLOADS` in `src/main.js` is off, so the editor turns away videos that are chosen or dropped. Everything else about video is still in place, so tours that already contain 360-degree video (MP4, WebM, MOV) open, play, import and export as before, and a tour can mix both. Stills are shown without the playback transport, and their interactions stay on screen for as long as the scene is open. Equirectangular source images larger than the GPU texture limit are downscaled to fit before they are uploaded to the sphere.

## Interactions

Hotspots move a visitor to another scene; info points reveal a note in place.
Both carry an icon chosen from a shared set of forty (defined in
`src/pin-icons.js`), picked when the interaction is created and changeable
later in the inspector. Each picker has a search box that matches the icon's
name and label. The same definitions are injected into the exported player, so
a published tour draws the identical icons.

Icon keys are stored in exported tours, so a key that has shipped must never be
renamed or removed. New icons can go anywhere in the list.

## Views

**Starting view** sets which way a visitor faces when the tour opens. Press the
button above the viewer, drag the scene to the angle you want and choose Use
this view. It is stored as `entryView` and applies to the first scene only.

**Arrival view** belongs to a hotspot: which way the visitor faces when that
hotspot takes them to the next scene. Choose it in the hotspot's inspector and
the editor opens the target scene for you to aim. Two hotspots into the same
room can arrive facing different ways, so the door from the hall can face into
the room while the door from the garden faces the window. It is stored on the
hotspot as `targetView`, and changing the hotspot's target clears it.

Both are `{ "yaw": degrees, "pitch": degrees }`. Opening a scene any other
way, from the scene list or the location menu, uses the default view.

## Limiting the view

A scene normally turns all the way round. **Look around**, in the panel on
the right while no interaction is selected, can hold it to **Half** or
**Fixed**. Half keeps a visitor to 180 degrees of the scene, for hiding
whatever is behind the camera. Fixed holds the view still, with no turning
and no zoom.

The author turns to face the middle of what should be shown and then chooses.
That direction and the width are stored on the scene as
`viewLimit: { yaw, pitch, range }`, with a range of 0 for Fixed. Changing
between Half and Fixed keeps the direction; Re-centre takes a new one.

The limit is on what can be seen, not on where the middle of the screen
points. The turn allowed either way is half the range less half the width of
the picture, so the edge of the picture stops at the limit whatever the
screen shape or zoom. Looking up or down brings more of the scene into the
corners, so the allowed turn narrows as the view tilts.

It applies in Preview and in published tours, not while editing, because the
author has to be able to place pins anywhere. A pill over the viewer says
when the author is facing the part visitors cannot see, and the panel counts
any pins that lie outside the half. A starting or arrival view that points
outside the limit is brought back to the nearest allowed direction.

The sums are in `applyViewLimit`, once in the editor's `createViewer`
(`src/main.js`) and once in the player script (`src/export-player.js`), and
the two must be kept in step.

## Moving between scenes

Following a hotspot in Preview or in a published tour turns the camera
towards the pin and narrows the field of view over about half a second, as
if stepping towards it. A still of that last frame is then laid over the
viewer, the next scene loads underneath, and the still fades and grows while
the new scene widens back out. Choosing a scene from the menu skips the turn
and just dissolves. Visitors with reduced motion set get a short fade only.

The camera only looks halfway down or up towards the pin, so following a pin
placed on the floor does not end with a view of the carpet. The still waits
for the next scene to be drawable (the photo decoded or the video's first
frame), up to two and a half seconds, so a slow connection shows the old room
rather than a black sphere.

It lives in two places that must be kept in step: `travel` in the editor's
`createViewer` (`src/main.js`) and in the player script in
`src/export-player.js`. Published tours carry their own copy of the player,
so a tour picks up a change here when it is exported again. Nothing is added
to the manifest.

## Scene names

A scene starts out named after the file it was made from. The pencil on its
row in the Scenes list, or a double-click on the name, renames it. The file
name follows: the scene name is turned into a lower-case, hyphenated file name
with the original extension, so "Main bedroom & ensuite" exports as
`media/main-bedroom-and-ensuite.jpg`. Hotspots link by scene id rather than
by name, so renaming never breaks a link.

## Reference numbers

Every scene has a reference: one letter and two digits, such as `K47`. It is
there for review. An author publishes a tour for a client to look over, and
the client quotes the reference in their notes instead of describing which
room they mean.

A reference is picked at random when the scene is added and never changes,
through renaming and re-exporting alike. I and O are not used, since they
read as 1 and 0. The reference of a deleted scene is kept in `retiredRefs`
and not issued again, so an old note can never point at a different scene.
Tours from before references get them when they are opened or imported.

**Show reference numbers** in Tour settings decides whether they are on
display. When it is on, each row in the Scenes list carries its reference,
and a tour exported in that state shows it in the corner of the picture and
in the scene menu. The references are written to the manifest either way, as
`ref` on each scene, so a review copy and the finished copy agree. Only
`showRefs` differs between them.

## The scene menu

A published tour has a menu of its scenes. The eye button on a scene's row
takes that scene off the menu, for the corridors and landings that join the
rooms a visitor actually wants to jump to. It is stored on the scene as
`hideFromMenu`.

A scene that is off the menu is still in the tour and is reached through
hotspots. While a visitor is in one, the menu shows its name so they can see
where they are, as an entry that is not offered in the opened list. Hiding a
scene that no hotspot leads to, and that is not the one the tour opens on,
leaves it unreachable, and the editor says so when it happens.

## Hosted publishing

`/server` is a small publishing server that hosts tours, so a tour can be
shared by a link without exporting it and uploading the folder by hand. It is
separate from the editor, which stays a static site. See
[server/README.md](server/README.md) for what it does, how to run it and how
to put it on Sevalla.

The editor shows a **Publish** button only when it is built with
`VITE_PUBLISH_API` set to the server's address (`src/publish.js`). Without it
nothing about the editor changes. Publishing needs an account: people sign in
from the Publish dialog with a link sent to their email address, and each
account's plan limits how many tours and scenes it can host. The person icon
in the editor's top bar opens the account: sign in or out, the plan, and the
way to Stripe's billing page. The owner manages
accounts at `/admin/`, a third page in the same build. Publishing saves every photo again through a
canvas, at the size chosen under Compress and export, so what is uploaded is
always a JPEG with no camera or location details, and the server removes them
again in case.

After publishing, the dialog offers code for the person's own website: a
styled button, a photo card, or the whole tour embedded. The button and card
are a single link with its styling written inline (`src/share-code.js`), so
they paste into any site builder that accepts HTML. The card's photo is a flat
picture taken from a scene at publish time (`src/tour-card.js`): the start of
the tour by default, or whatever the editor is showing. The same picture is
the preview when the tour's link is shared.

A fourth choice, the live teaser, is a frame showing a small page from the
tours server that pans across the scene. The editor cuts a band around the
horizon out of the 360° photo for it (`renderTourStrip` in
`src/tour-card.js`). A scene limited to part of a circle gives only that part,
so a teaser never shows what the tour keeps out of sight, and a scene fixed in
place gives a still picture.

This is stage one, for the owner's own tours: one key allows publishing, and
hosted tours are photos only. `npm run test:server` runs the server's tests.

## Deleting scenes

The bin on a scene's row deletes it, after a confirmation. Its interactions go
with it, and so do hotspots in other scenes that linked to it, since a hotspot
with no destination is no use to a visitor. If the deleted scene was the one
the tour opens on, the starting view is cleared, because it was chosen for
that scene. The buttons are hidden in Preview.

## Saving

The tour is saved in the browser as it is edited, in IndexedDB
(`src/project-store.js`), and restored when the editor is next opened. Nothing
is uploaded. There is one saved tour per browser: it does not follow the
author to another browser or computer, and exporting is still how a tour is
moved, backed up or published.

Edits do not call a save. Once a second `saveNow` in `src/main.js` compares
the tour with what was last stored and writes it if it differs, so a new
feature that changes the tour is saved without doing anything. A field added
to `state` that should survive a refresh does need adding to
`projectSnapshot` and `restoreProject`.

Media is stored once per scene, keyed by scene id, and the tour's details are
a separate small record. Media is written before the record that refers to
it, and removed only after the record that stopped referring to it.

The label beside the tour name reports the result. If the browser refuses the
write, usually because it is out of space or in a private window that blocks
storage, the label says so and the save is retried every fifteen seconds.

**Start a new tour** in Tour settings clears the saved tour.

## Pin colours

Colour is a property of the tour rather than of each interaction: one colour
for hotspots, one for info points, set in Tour settings. That keeps a tour
looking like a set rather than a bag of differently coloured markers, and it
means recolouring is one decision instead of one per pin.

`src/pin-colors.js` holds eight presets, but any hex code is accepted, so the
icon's colour is calculated rather than chosen: `inkFor` picks whichever of
near-black or white contrasts better against the background. It compares
contrast ratios rather than using a brightness threshold, because a threshold
gets the brand orange wrong. Orange is bright enough to look light, yet white
on it reaches only about 3:1 where near-black reaches 6:1.

The editor resolves both background and ink into the manifest at export:

```json
"theme": {
  "hotspot": { "background": "#eeff66", "ink": "#171b1c" },
  "info":    { "background": "#62c2cc", "ink": "#171b1c" }
}
```

A published tour then only has to apply those values, with no contrast maths
of its own. Manifests without a `theme`, which is every export made before
this, fall back to the original lime and aqua.

## Exporting

There are two exports, and both produce the same kind of zip. Either can be
published, and either can be imported again.

**Back up** exports the media exactly as it was added. The file is named
`<tour>-backup.zip`, where a compressed export is `<tour>-tour.zip`. This
is the one to keep, and the one to import when
carrying on with a tour on another computer.

**Compress and export** is for putting a tour online. Photos wider than the
chosen limit are scaled down and saved as JPEG: Standard is 4096 pixels wide,
High is 6144. A JPEG already inside the limit is left alone, and a copy that
would not come out smaller is dropped in favour of the original. Videos are
not compressed. The dialog shows the size of the media either way before
anything is exported; working that out compresses the photos, and the export
reuses the result. The code is in `src/compress-photo.js`.

Nothing in the editor is reduced. A compressed export writes a `compressed`
entry in the manifest, and importing such a tour says it is the smaller
copy. That marker stays with the tour, so a backup made from it is still
labelled as reduced.

## Tour format and old tours

Every tour anyone has exported must keep importing, so the manifest only ever
gains optional fields whose absence means the old behaviour. A field is never
renamed, removed or given a new meaning; that would need a new manifest
version and a migration. The history is written up at the top of
`src/tour-format.js`, which holds the import parsing and has no DOM, so it
runs under Node too.

```sh
npm test
```

runs `scripts/check-compat.mjs`, which builds a sample zip in each format
that has shipped (Chaos360, 0.1 to 0.4, 0.5 with colours, 0.6 with views, 0.10 compressed, 0.11 references, 0.12 branding, 0.14 scenes off the menu, 0.15 view limits),
imports each one, and checks that zips which are not tours are refused with a
readable message. Pass `--write <dir>` to keep the sample zips for importing
by hand. When the format changes, add a fixture that mirrors the new export
code.

## Embedding

Every export contains `embed.html` alongside `index.html`. It is the same
tour with the page chrome removed: the scene picker floats over the top right
of the image, the transport bar appears only for video scenes, and a small
credit links back to showround.app. It fills whatever iframe it is given.

The Embed button in the editor writes the iframe snippet for you. Enter the
URL the uploaded tour folder will live at, adjust the size if you want, then
copy the code.

An embedded tour has a full screen button beside the scene picker. The
snippet carries `allowfullscreen`, which is what permits the frame to fill
the screen. Where that is not possible, on an iPhone or on a page whose
author removed the attribute, the button opens `embed.html` in a tab of its
own instead. The button is added by the player script, so it needs no change
to the snippet, and it is left out when the tour is already in its own tab
and cannot go full screen.

## Updating the player's look after export

Exported tours are self-contained, which means a design change would normally
never reach a tour someone already published. To get around that, both player
pages load a small theme stylesheet from this site immediately after their own
bundled `styles.css`:

```html
<link rel="stylesheet" href="./styles.css">
<link rel="stylesheet" href="https://showround.app/player/v1/theme.css">
```

That file lives at `public/player/v1/theme.css`. Because it loads second it
wins on the cascade, so editing it restyles every tour already pointing at
that version.

Three constraints keep this safe:

- **It has to stay optional.** `styles.css` always carries the complete
  design, and the theme layer only adjusts it. A tour whose copy fails to
  load still renders correctly, so a published tour cannot be broken by this
  site going down, and exports still work on a private network.
- **CSS only restyles markup that already exists.** Older exports have older
  markup, so anything structural needs a new player version instead.
- **Breaking changes get a new version directory.** `playerThemeVersion` in
  `src/export-player.js` sets what new exports point at. Old tours keep the
  version they shipped with, so `v1` has to keep working indefinitely.

To confirm the layer loaded on a given tour:

```js
getComputedStyle(document.documentElement).getPropertyValue('--showround-theme')
```

## Branding

The wordmark uses the `--brand-font` custom property in `src/style.css`, which defaults to Bungee, the closest freely licensed face to the Chaos Created wordmark. To use the licensed Chaos Created display face instead, drop the web font files into `public/fonts`, uncomment the `@font-face` block at the top of that file, and point `--brand-font` at the family name.

### Hiding it on exported tours

An exported tour normally carries the Showround logo in the header of
`index.html`, and a "Create your own virtual tours at showround.app" link in
the corner of `embed.html`. **Hide Showround branding** is a switch only the
owner's account sees (signed in, in Tour settings, Compress and export, and
Publish). For everyone else a hosted tour's branding follows their plan, and
a tour exported to host yourself keeps the logo. The switch replaces both with one small line, "360°
Tours by Chaos Created", linking to the 360° photography page on
chaoscreated.com, and drops "Showround"
from the browser tab title.

The swap is made when the tour is exported, by `withPlainBranding` in
`src/export-player.js`, which rewrites the two pages. Doing it in the player
at run time would show the full branding for a moment while `tour.json`
loaded. The manifest records `branding: "minimal"` so the choice survives an
import. `npm test` checks the rewrite still finds the markup it replaces.

## Pages

The build has two entry points, wired up in `vite.config.js`:

| Path | Source | What it is |
| --- | --- | --- |
| `/` | `index.html`, `src/landing.css`, `src/landing.js` | Marketing landing page |
| `/demo/` | `demo/` plus the export modules | The live demo tour embedded in the landing page |
| `/app/` | `app/index.html` plus `src/main.js` | The editor |

They are one project on purpose. It stays a single build and a single deploy,
sessions will not have to cross an origin once accounts exist, and it keeps
the root path free for published tour URLs such as `/t/<slug>`.

The landing page works without JavaScript. `src/landing.js` only adds the
rotating audience line, the scroll reveals and the deferred loading of the
demo, and a `noscript` link opens the demo directly.

The landing page repeats the design tokens rather than importing the editor's
stylesheet, so that a 1.4MB app bundle is not pulled onto a static page. If
they drift, lift the `:root` block into a file both stylesheets import.

## Live demo

The tour at the top of the landing page is a real published tour, not a mock.
`scripts/build-demo.mjs` assembles it into `public/demo` from two things: the
manifest and panoramas in `demo/`, and the same player files the editor writes
into an export (`src/export-player.js`). Building it this way, instead of
committing a copy of the player, means the demo cannot drift from what the
editor produces. `public/demo` is gitignored and regenerated by `npm run dev`
and `npm run build`.

To change the demo, edit `demo/tour.json`. Pin positions are `yaw` and
`pitch` in degrees. The two panoramas are licensed stock photographs, resized
to 4096 pixels wide and rotated by half a turn, because the player opens each
scene facing the left and right edges of the image and the best view of both
rooms is in the middle.

## Releases

The megaphone button in the top bar shows the version and what changed in it.
An orange dot appears on that button until the current version has been
opened, remembered per browser in `localStorage`.

`src/changelog.js` is the source of truth. Every push that users would notice
gets a new entry at the top:

```js
{
  version: '0.2.0',
  date: '2026-09-17',
  title: 'Short headline',
  notes: ['One sentence per change, written for the person using Showround.'],
}
```

Then set the same version in `package.json` so the two agree. Write the notes
in terms of what someone can now do rather than which files moved, and skip
releases that only contain refactoring or docs, since a what's new box with
nothing in it for the reader is worse than no box.

## Development

```sh
npm install
npm run dev
```

## Production

```sh
npm run build
```

## Deployment

The editor is a static build, so it is hosted on Sevalla as a **Static Site**
rather than an Application. Applications run a server process, which this
project does not need.

Sevalla settings:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Publish directory | `dist` |
| Root directory | leave empty (the project is at the repo root) |
| Node version | 22 |

Static sites take the Node version from a dropdown on the Sevalla form, not
from `package.json`. The `engines` field is kept anyway so the expected
version is recorded in the repo and npm warns on a mismatch locally, but it
is the dropdown that decides the build image. Pick the same major version.

Connect the repository in the Sevalla dashboard and pick the branch to
deploy. Pushes to that branch then rebuild automatically.

`vite.config.js` sets `base: './'`, which keeps every asset path relative.
That works whether the site is served from a domain root or a subpath, and
it is also what lets an exported tour run from any folder.
