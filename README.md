# Shakur Ink — studio website

An immersive, scroll-driven panorama tour with four artist stations, drag-to-look
controls and one-tap WhatsApp booking. This is a spherical photo viewer, not a
geometrically reconstructed room: it rotates the view without inventing parallax.

On phones, **Menu** jumps to a section without walking every station. Tap a
station’s work preview to land on that artist’s gallery, then swipe across the
pieces. Booking keeps the close control in view on small screens.
Gallery previews and enquiry sheets use short, consistent entrances; reduced
motion removes their delays. Supply quantity controls keep keyboard focus while
editing or removing items and have 44px touch targets.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static files in dist/ — host on Netlify, Vercel, Cloudflare Pages, etc.
npm test
npm run test:e2e # Chromium desktop + phone viewport; requires ffmpeg
```

If browser tests report that Chromium is missing, run `npx playwright install chromium`.
End-to-end tests intercept WhatsApp destinations locally: they never send a message.

## Before publishing

Edit `src/config.js`:
- Each `ARTISTS` entry has its own WhatsApp/phone number (international digits only)
  and Instagram handle. Every **Book** button opens that artist's WhatsApp with a
  friendly pre-written opener that asks whether they're taking bookings and what
  the next step is, so the artist has an easy reply — there is no form
  to fill in. General **Book a session** buttons open a one-tap artist picker,
  because there is no shared studio inbox; leave `SHOP.whatsapp` empty unless one
  exists. **Book something similar** in the portfolio lightbox sends the piece's
  Instagram link as the reference.
- The **Visit** section (`#location`) shows Commonwealth House, Moi Avenue,
  Nairobi, 4th floor, Room 403. `SHOP.address`, `SHOP.geo` and `SHOP.maps` supply
  the address, lazy-loaded map, directions, footer and local-business metadata.
  The address and links work without JavaScript or the map embed.
- Opening hours are Monday – Saturday, 8:00 am – 6:00 pm (`SHOP.hours`,
  `SHOP.hoursShort` and `SHOP.openingHours` for local-business data). Confirm the
  public site URL. `SHOP.url` (currently `https://shakur-ink.github.io/`) makes
  canonical and social-image URLs absolute. When a custom domain is bought, update
  it and add `public/CNAME`.
- Search: the build writes `robots.txt` and `sitemap.xml` from `SHOP.url`
  (see `vite.config.js`). The page carries `TattooParlor` data (address, map
  pin, hours, the four artists with their Instagram profiles) and `FAQPage`
  data mirroring the visible FAQ. Submit the sitemap in Google Search Console
  and Bing Webmaster Tools, and link the site from the studio's Google
  Business Profile and Instagram bios.
- Hosting: `.github/workflows/pages.yml` tests, builds and deploys `dist` to
  GitHub Pages on every push to `main`. The site is served from the root of the
  `shakur-ink` GitHub account (repo `shakur-ink.github.io`), so asset paths stay
  root-relative.
- Confirm all artist specialities, bios and station positions with the studio.
  The current artist copy is draft content, not a verified portfolio.
- “See the work” displays the first six posts from each artist's public
  Instagram grid (pinned posts included) as local preview images, with dates
  and links to the originals. The images were fetched from the public post
  pages in November 2026; this is a curated snapshot, not an automatically
  refreshed Instagram feed. Each piece uses the full posted photo, not
  Instagram's square grid crop: `public/media/work/{name}.jpg` is the full image
  (longest edge 1440px, used by the lightbox) and
  `public/media/work/thumbs/{name}.jpg` is a 720px copy for tiles and previews.
  Refresh by adding both files and updating each artist's `work` entries with
  `src`, `size` (`[width, height]` of the full image), `post`, `posted` and
  descriptive `alt` text. Gallery tiles take each piece's own proportions
  (masonry columns on desktop, equal-height swipe slides on phones), so nothing
  is cropped. While photos load, each tile and store card shows a blurred 16px
  preview (embedded from `src/placeholders.json`) with a soft shimmer, then fades
  the photo in; the lightbox shows the cached tile copy with a small ring loader
  until the full-size photo arrives and preloads the neighbouring pieces. After
  adding or replacing portfolio or store photos, run
  `python3 scripts/placeholders.py` (needs Pillow) to refresh the previews.
  Each station card previews three
  pieces and links to `#work-{id}`, which opens that artist's tab in the
  portfolio section. Without JavaScript, all portfolios show stacked.
- **Studio supplies (`STORE` in `src/config.js`):** powers the 360° Supply
  Cabinet stop (`#store-stop`, `lon: 335, lat: -8`), the glowing Supplies
  hotspot and Explore chip, and the `#store` catalog. Product photos live under
  `public/media/store/`. Add new categories or product entries to `STORE` and
  rebuild; all supply-list and single-item WhatsApp enquiries route straight to
  Shakur (`STORE.ownerId`). The supply list needs no name or contact details:
  review quantities, pick pickup or delivery, add an optional note, and **Send
  list to Shakur on WhatsApp** opens the pre-written order. Notes are included
  as written. The list stays on the page if the handoff fails; nothing is sent
  until the visitor presses Send in WhatsApp.
- **Private suite (`PRIVATE` in `src/config.js`):** chapter 05 (`#private-stop`)
  between Braxy and Supplies. Scrolling into it draws a black pleated curtain
  along a ceiling track around Shakur's and Braxy's stations, then reopens it
  when you scroll on; **Peek inside** pulls it back on request. The track
  follows the two visible rod segments in the panorama (lon 196–214 and
  291–311) and is continued across the blurred span over Shakur's station by a
  tangent-matched curve; the fitted polynomials live in `CURTAIN` in
  `src/main.js`. The curtain, rod, glider hooks and the two ring lights glowing
  through the fabric are drawn in the panorama shader, so there is no extra
  download and both Day and Night modes keep working. **Request a private
  session** opens a one-tap picker for the chosen artist's WhatsApp
  (`PRIVATE.artists`) with a discreet pre-written message. The copy
  only invites visitors to ask about privacy arrangements; confirm what each
  artist actually offers before publishing.
- **Tour order:** hero → lounge (“Sit down. Talk it through.”) → four stations
  → private suite → supplies → TV → back in the lounge (“Walk the floor
  yourself.”), where visitors drag to look around and use the look chips.
- **Lounge TV (`TV` in `src/config.js`):** chapter `#tv-stop` after Supplies.
  An official Ink Master YouTube clip (one of `TV.videos`, picked at random,
  starting at a random point) is projected onto the TV glass with a CSS
  `matrix3d`, using the screen corners in `TV.screen` (panorama lon/lat). It
  loads one screen ahead on desktop and only once in view on phones, plays
  muted while the TV is in view, and is removed once the visitor leaves the
  supplies/TV/lounge chapters. **Tap for sound** unmutes it. The clip's
  thumbnail shows while it loads, covers YouTube's start-up controls, and stays
  as a still (with the credit link) if YouTube is blocked, motion is reduced
  or data saver is on. Embeds use `youtube-nocookie.com`.
- Review the FAQ, age requirement and session copy with the studio. No price,
  deposit amount, hygiene certification or free touch-up promise is invented.

Booking is an **enquiry**, not an appointment reservation or payment. The visitor
writes and sends the message in WhatsApp; the page collects and stores nothing.

`src/content.js` renders artists, FAQs, navigation and metadata into HTML at build
time. Rebuild after changing config. Without JavaScript, visitors can still read
the page and follow a configured WhatsApp link.

## Add the Higgsfield film (optional)

Paste `higgsfield/PROMPT.txt` into the supported Higgsfield chat integration and
attach the matching images in `higgsfield/refs/`. No generation or credits are
included in this project. Confirm that each generation costs **zero credits**
before proceeding. Download the two clips, then:

```bash
npm run film -- ~/Downloads/film_desktop.mp4 ~/Downloads/film_mobile.mp4
```

The desktop and phone films are independent: `public/media/film.mp4` (16:9) and
`public/media/film-mobile.mp4` (9:16). They appear **after the hero**, before the
lounge. Missing, slow or invalid media removes that chapter; there is no blank
scroll gap. The visitor's initial viewport selects the film. Reload after
switching between desktop and phone layouts to select the other asset.

Optional `public/media/ambience.mp3` adds an explicit sound toggle; sound is off
by default and pauses when the page is hidden. Save-data / 2G visitors skip media
and high-resolution upgrades. Reduced-motion visitors skip the film and
decorative motion.

First load: an inline head script shows the loader from the first paint, so the
hero is never seen in fallback fonts. The loader stays until the 2k panorama and
the display fonts are ready (fonts capped at 3 s), then fades into a gentle
push-in. If the app script fails to load, the loader steps aside after 15 s.

## Sharper studio

The 2K JPG loads first with real download progress; a 4K (phone) or 6K (desktop)
WebP fades in afterward. DPR is capped at 1.5. The cleaned master is kept in
`source-media/`, outside the public download. Preserve the 2:1 framing when
replacing assets. Station coordinates use `lon = x / width * 360` and
`lat = 90 - y / height * 180`.

The Mandela portrait (from a studio reference photo), the TV, the TV-corner
shelves and the lounge's framed art were sharpened in both masters (Real-ESRGAN
detail pass, tone-matched for Day and Night). The TV glass was redrawn
switched-off with straight edges so the YouTube overlay sits on it cleanly; if
the masters are re-exported or the TV moves, re-measure `TV.screen`.

The retouched chandelier was composited upright for the angled desktop hero
view, so on phones—where the camera faces it more directly—it would otherwise
appear tilted. Phone layouts (`mobile()`) alone load a small equirectangular
`public/media/studio-360-chandelier-mobile.webp` (Dark Mode) and
`public/media/studio-360-chandelier-mobile-light.webp` (Light Mode), configured
in `PANORAMA` in `src/config.js`, blend seamlessly in the shader only on
`mobile()` layouts. Desktop and 1024px+ tablet views do not fetch or apply
those patches.

**Day / Night studio lighting:** the site defaults to Dark Mode (semi-dark
studio ambience, lowered zebra blinds, glowing chandelier, pendants and ring
lights). Toggling the header Day/Night switch lazily loads the Daylight studio
panorama (`studio-360-light-{4k,6k}.webp`) and RGBA control map
(`studio-360-lightmap.webp`: R window/blind mask, G blind height, B ignition
delay, A evening light pools), smoothly animating the zebra blinds rolling
up/down behind the chairs and staging fixture/ring-light ignition while coupling
the page UI between Obsidian Dark and Daylight Limestone themes. The page theme
flips when the blinds start moving; its colour transitions are paused and
scrubbed each frame to the blind coverage (as is the hero veil crossfade), so the
UI and blinds finish together. Both masters are
full-resolution photographic retouches of the original studio (real fabric
blinds, switched-off ring lights and pendants, real window view); the lounge
blind stays closed in both modes. The evening mood is applied in the shader from
the alpha pool map, so dark mode keeps the photo's native sharpness. In Daylight,
the hero headline and desktop navigation sit directly over the chandelier photo.
A soft limestone gradient scrolls away with the hero; the stations and final
booking CTA keep their frosted cards without washing out the panorama.

WebGL or texture failure leaves a static studio background with working content
and booking. Context restoration recovers the interactive view.

## Reference exports

With `npm run dev` running, `node scripts/export-refs.mjs` saves clean start/end,
lounge and station frames plus `public/media/og.jpg`. `STUDIO_URL` can override
the default `http://127.0.0.1:5173`. The development-only `window.__studio.shot()`
hook freezes motion and hides overlays for captures; it is absent in production.

The tests cover pre-written WhatsApp messages, opening hours, navigation, canvas drag,
hotspot booking, the private-suite curtain and picker, intercepted WhatsApp handoff, no-JavaScript and reduced-motion modes,
texture failures, WebGL restoration, and synthetic video/audio. A phone viewport
in Chromium does not replace final testing on a physical iPhone/Safari.
