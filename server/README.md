# Showround publishing server

Hosts tours so they do not have to be exported and uploaded by hand. The
editor sends a tour here, and visitors open it at a link.

This is stage one: it is for the owner's own tours. There are no accounts and
no payments. One key allows publishing, and whoever holds it can publish,
replace and delete every tour.

## What it does

- The editor's **Publish** button sends the tour's details and its photos.
- The server rebuilds the tour from values it has checked (`manifest.js`),
  checks each photo is a real JPEG and removes its camera and location details
  (`jpeg.js`), and stores the result.
- Visitors open `/t/<id>/`. The link is 16 random characters, cannot be guessed,
  and is not offered to search engines.
- Publishing again to the same tour keeps its link. The new version is uploaded
  beside the old one and goes live only when every photo has arrived.

- A tour can carry up to three pictures of itself (`card-wide.jpg`,
  `card-square.jpg`, `card-tall.jpg`), which the editor takes from one of its
  scenes. They are checked like any other photo. A website can show one as a
  link to the tour, and the wide one is the preview when the tour's link is
  shared. Their addresses stay the same when the tour is published again.
- A tour can also carry `card-strip.jpg`, a long band of one scene. With it,
  `/t/<id>/teaser.html` is a small page for a website to show in a frame: it
  pans across the scene and opens the tour when clicked (`teaser.js`). The
  page has no script. Its wording, colour and style come from its address
  and are checked and escaped before they are written into it.

Photos only for now. A tour with a video scene is refused with a message that
says so.

## Running it on your own computer

```
cd server
npm install
copy .env.example .env      (then put a long random PUBLISH_KEY in .env)
npm run dev
```

It listens on port 8787 and keeps tours in `server/.data`. To make the editor
show its Publish button, create `.env.development.local` in the repository root
containing:

```
VITE_PUBLISH_API=http://localhost:8787
```

and run `npm run dev` in the repository root as usual.

`npm test` in `/server` publishes tours to a temporary copy of the server and
checks what it accepts and what it refuses.

## Putting it on Sevalla

1. **Create a bucket.** Object storage, any location near your visitors. Leave
   public access off: the server reads the bucket with its keys and visitors
   never reach it directly. Note the bucket name (the generated one, such as
   `tours-x7k2m`, not the display name), the endpoint and the two keys.

2. **Create an application** from this repository.
   - Build strategy: Dockerfile
   - Dockerfile path: `server/Dockerfile`
   - Docker context: `.`

3. **Set its environment variables**, available at runtime:

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `PUBLISH_KEY` | A long random key of your own, at least 32 characters |
   | `ALLOWED_ORIGINS` | The editor's address, for example `https://showround.app` |
   | `TOURS_ORIGIN` | The address tour links should use, for example `https://tours.showround.app` |
   | `S3_BUCKET` | The bucket name |
   | `S3_ENDPOINT` | The bucket's endpoint |
   | `S3_ACCESS_KEY_ID` | The bucket's access key |
   | `S3_SECRET_ACCESS_KEY` | The bucket's secret key |

   To make a key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`

4. **Add the tours domain** to the application (for example
   `tours.showround.app`) and point its DNS record where Sevalla says.

5. **Tell the editor where the server is.** On the static site, add the build
   environment variable `VITE_PUBLISH_API` with the application's address (the
   tours domain works), then redeploy the static site. The Publish button
   appears once that build is live.

6. **Publish a tour.** The first time, the editor asks for the publishing key
   and remembers it in that browser.

The server refuses to start in production if the key is short, or the editor
address or bucket settings are missing, and says which.

Optional settings: `API_HOST` makes the API answer on one host only and tours
on the `TOURS_ORIGIN` host only, for when the two are given separate domains.
`MAX_PHOTO_MB` (default 40) and `MAX_SCENES` (default 150) change the limits.

## Security notes

- **The key is the only lock in stage one.** Treat it like a password. To
  change it, change `PUBLISH_KEY` on Sevalla and enter the new one in the
  editor. Ten wrong keys from one address lock that address out for ten
  minutes.
- **Nothing uploaded is served as a page or script.** The player's files come
  from this repository. The only uploaded files ever served are JPEGs, as
  `image/jpeg`, and a `tour.json` the server wrote itself.
- **Tour pages can run scripts only from their own address**, set by a content
  security policy, so markup that reached a page could not run.
- **The editor keeps the key in the browser's local storage.** Anyone with
  access to that browser profile can publish. Stage two replaces the key with
  accounts and sign-in.
- **Tours are unlisted, not private.** Anyone with the link can open one.
- **Deleting a tour removes its files** from the bucket straight away.

`test/bucket.test.mjs` runs the bucket code against a stand-in on the same
machine. Publishing to a real Sevalla bucket was checked by hand on 1 January
2027, when the server first went live at `tours.showround.app`.
