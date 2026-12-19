# KANAM

**கணம்**: Tamil for *a moment*. A fraction of time. A lifetime of stories.

The photography of Kondasamy Jayaraman, live at [kanam.kondasamy.com](https://kanam.kondasamy.com).

It is also a template. Fork it, put in your own photographs, and publish your own portfolio. You don't need a server, a database or a CMS. It is a static Astro site, with your photos held in the repo or in a Cloudflare R2 bucket.

- **Home:** a full-screen slideshow of your featured photographs.
- **Explore:** every photograph in an asymmetric grid, with category filters, three views (grid, list, immersive) and a full-screen lightbox with swipe, zoom and keyboard controls.
- **Collections:** series you write, told on a scrolling page with camera, lens and exposure under each frame.
- **About** and **Contact** pages.
- **Phones** get their own layout: a full-screen menu, a swipeable row of filters, and crops centred on each photo's subject.

Images are served as responsive AVIF and WebP with blurred placeholders. Motion is Lenis smooth scrolling plus GSAP, loaded only on pages that use it. When the visitor asks for reduced motion, the site stops moving.

## Make it yours

You need Node 22.12 or newer and pnpm (`corepack enable` gives you the right version).

```bash
pnpm install
pnpm content:example   # six sample photos and a collection, so there is something to see
pnpm dev               # http://localhost:4321
```

1. **Edit `site.config.ts`** and the domain in `wrangler.json`. The config holds your name, the site address, the tagline, your email, your social links and the accent colour. Set `brandNative` to `null` if you don't want a second-script wordmark.
2. **Replace the samples.** My photographs are not under the MIT license (see [License](#license)), so swap out:
   - the sample photos and collection: delete `src/content/photos/` and `src/content/collections/` once you have added your own. The site won't build with no photographs.
   - the signature: replace `src/assets/signature-white.png`, or remove the `<Image>` from `src/components/Signature.astro` to show none.
   - the about text in `src/pages/about.astro`.
   - the mark: draw yours in `public/favicon.svg` and `src/components/Mark.astro`, then run `pnpm icons` for the PNG and ICO icons.
3. **Add your photographs** (next section).
4. **Deploy** ([docs/cloudflare.md](docs/cloudflare.md) has the full guide).

## Adding photographs

Put your JPEGs in a folder called `photos-inbox/` (it is gitignored), then run:

```bash
pnpm photos                 # reads photos-inbox/
pnpm photos ~/Pictures/best # or any folder you name
```

For each photo, the script:

- reads the EXIF: camera, lens, aperture, shutter, ISO and date. A lens that reports only a focal length, such as `12mm`, is shown as a manual lens; name your own manual lenses in `MANUAL_LENSES` in `scripts/lib/photo-utils.mjs`.
- writes AVIF and WebP copies at 640, 1024, 1600, 2400 and 3200 pixels wide, never wider than the original, plus a tiny blurred placeholder.
- creates `src/content/photos/<id>.yaml`. The id comes from the file's contents, so renaming a file doesn't change it.
- measures how bright the top and bottom of the frame are, so the home page can shade just enough behind the nav and captions.
- skips photos under 1000 px on the long edge, and near-duplicates of a photo it already has.

Running it again is safe. Photos it already processed are left alone, and so are your edits.

Open the YAML file to give a photo a title, alt text, tags and a location:

```yaml
title: After the rain
alt: A woman in a mask carries a child under a turquoise umbrella down a wet, neon-lit street at night.
tags: [Streets]
location: Bangkok
featured: true   # shown in the home slideshow
order: 1         # its position there
rank: 1          # 1 is your best; Explore lists ranked photos first, then the rest newest first
focus: { x: 0.7, y: 0.5 }  # where the subject is (0–1 from left and top); phones crop around it
```

Tags become the category filters on Explore. Set `focus` on any photo whose subject is off-centre: a phone shows only a narrow strip of a landscape photo, centred on that point. **Write real alt text**: it is what screen-reader users get instead of the photograph.

Export full-size originals if you can. The pipeline never enlarges a photo, so a 1080 px export from a social network is shown at 1080 px at most.

### Collections

A collection is a Markdown file in `src/content/collections/`. The front matter lists the photos by id, in order, and the body is the opening text:

```markdown
---
title: Monsoon Nights
subtitle: Streets after the rain
order: 1
cover: 86680b017c28
photos: [86680b017c28, 81996d323a4b, 3e349c543790]
---

The prose that opens the collection.
```

## Image storage: local or R2

**Local mode (the default).** Variants go to `public/photos/` and deploy with the site. It needs no setup and is good for about 1,500 photographs.

**R2 mode.** Variants go to a Cloudflare R2 bucket on your own image subdomain, behind Cloudflare's CDN, with no egress fees. Use it for a large archive, or to keep images out of git. Put five values in a local `.env` (see `.env.example`) and `pnpm photos` uploads instead of writing files. The keys never reach the build, CI or the browser.

## Backing up your content

`src/content/photos/` and `src/content/collections/` are gitignored, so your photo list, captions and stories stay out of the public code.

- **With R2 set up,** `pnpm content push` copies them to your bucket under `content/` after you change anything, and `pnpm content pull` brings them back on another machine. Push never runs on an empty `src/content/photos`, so it can't wipe the copy in R2.
- **In local mode,** back the folder up yourself, or delete the two `src/content` lines from `.gitignore` to keep it in git.

CI builds and tests the six samples in `examples/content/`, never your real list.

## Deploy

The site is static and runs on Cloudflare Workers (`wrangler.json`). Because your photo list isn't in git, deploy from your own machine:

```bash
pnpm exec wrangler login   # once
pnpm content pull          # on a new machine
pnpm run deploy            # builds and publishes to the domain in wrangler.json
```

If you keep your content in git instead (see above), you can also connect the repo under **Workers & Pages → Import a repository**, with build command `pnpm build` and deploy command `npx wrangler deploy`, to deploy on every push.

**[docs/cloudflare.md](docs/cloudflare.md)** walks through all of it: bucket, image domain, a token scoped to one bucket, moving from local to R2, CDN caching rules, custom domains, and troubleshooting.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Local development server |
| `pnpm build` | Build the static site into `dist/` |
| `pnpm preview` | Serve the built site |
| `pnpm photos [folder] [--force]` | Process new photographs, and upload again any whose images live elsewhere. `--force` rebuilds every photo |
| `pnpm content push` / `pull` | Copy your photo list and collections to or from R2 |
| `pnpm content:example` | Copy the six sample photos into `src/content/` |
| `pnpm icons` | Render `public/favicon.svg` into the PNG and ICO icons |
| `pnpm run deploy` | Build and publish to Cloudflare |
| `pnpm check` | Type-check the Astro project |
| `pnpm lint` / `pnpm format` | Check / fix formatting and lint with Biome |
| `pnpm test` | Unit tests for the photo pipeline |
| `pnpm test:e2e` | Build the site and run Playwright smoke and accessibility tests |

## How it is built

- [Astro](https://astro.build), static output, with View Transitions so tiles and covers carry over between pages.
- Tailwind CSS v4. The design tokens are in the `@theme` block of `src/styles/global.css`.
- Content Collections: photos are YAML, collections are Markdown. `src/content.config.ts` validates both at build time.
- [sharp](https://sharp.pixelplumbing.com) and [exifr](https://github.com/MikeKovarik/exifr) in `scripts/photos.mjs`, with [aws4fetch](https://github.com/mhart/aws4fetch) for R2 uploads.
- [Lenis](https://lenis.darkroom.engineering), [GSAP](https://gsap.com) with ScrollTrigger and Flip, and [PhotoSwipe](https://photoswipe.com). Each is loaded only on a page that uses it.
- Fonts: Instrument Serif, Inter Tight, JetBrains Mono and Noto Serif Tamil, all self-hosted through Fontsource.

## License

The **code** is [MIT](LICENSE): use it for your own portfolio.

The **photographs, the signature artwork and the written content** are © Kondasamy Jayaraman, all rights reserved ([LICENSE-CONTENT](LICENSE-CONTENT)). Please don't reuse them. Replace them with your own before you publish a fork.
