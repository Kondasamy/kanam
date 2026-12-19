# Publishing on Cloudflare: the site, R2 and the CDN

This guide takes a fork of KANAM from your laptop to a live site on your own domain:

- the pages are served from **Cloudflare Workers** (static assets);
- the photographs are served from an **R2 bucket** on an image subdomain;
- both sit behind **Cloudflare's CDN**.

All of it fits in Cloudflare's free allowances for a personal portfolio. Check [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [R2 pricing](https://developers.cloudflare.com/r2/pricing/) for the current numbers. R2 charges nothing for egress, which is why it suits a photo archive.

The examples use `example.com`. The live KANAM uses `kanam.kondasamy.com` for the site and `img.kanam.kondasamy.com` for the photos.

```
visitor ──▶ kanam.example.com      (Worker: HTML, CSS, JS, fonts)   ─┐
        └─▶ img.kanam.example.com  (R2 bucket: AVIF/WebP variants)  ─┴─ Cloudflare CDN
```

## 0. Before you start

- A Cloudflare account (free).
- **Your domain's DNS on Cloudflare.** Workers custom domains and R2 custom domains both need the domain to be a zone in the same Cloudflare account. If your DNS is elsewhere, add the site in the dashboard (**Add a domain**), follow the steps, and change your registrar's nameservers to the two Cloudflare ones it gives you. Check with `dig +short NS example.com`.
- Node 22.12+, pnpm and a clone of your fork, with `pnpm install` done.

## 1. Choose where the photos live

| | Local mode (default) | R2 mode |
| --- | --- | --- |
| Setup | none | about 10 minutes, once |
| Where the variants live | `public/photos/` in your repo | an R2 bucket |
| Good for | up to about 1,500 photos | thousands of photos |
| Repo size | grows ~1.5 MB per photo | stays small |
| Keys needed | none | an R2 token in your local `.env` |

You can start in local mode and move to R2 later (step 4). If you stay local, skip to step 5.

## 2. Create the R2 bucket and give it a domain

1. In the dashboard, open **Storage & databases → R2** and click **Create bucket**.
   - Name: for example `kanam-photos`.
   - Location: Automatic.
   - Default storage class: Standard.
2. Open the bucket, then **Settings → Custom Domains → Add**, and enter `img.kanam.example.com`. Cloudflare creates the DNS record and certificate. Wait until the status reads **Active**.
3. Leave **Public Development URL** (`r2.dev`) disabled. It is rate-limited, not cached by the CDN, and meant for testing only.

You don't need a CORS policy. The site loads the photos with plain `<img>` tags.

## 3. Create a token that can only touch this bucket

1. **R2 → Manage API tokens** (on the R2 overview page) → **Create API token** → **Create User API token**.
2. **Permissions:** choose **Object Read & Write**.
3. **Specify bucket(s):** choose **Apply to specific buckets only** and pick `kanam-photos`.
4. **TTL:** pick an expiry if you want to rotate the token. Leave the IP filter empty unless your IP is static.
5. Create it and copy the **Access Key ID** and **Secret Access Key**. The secret is shown once.
6. Copy your **Account ID** from the R2 overview page (also shown in the dashboard URL).

Then, in your clone:

```bash
cp .env.example .env
```

```bash
# .env: gitignored, read only by `pnpm photos` on this machine
R2_ACCOUNT_ID=0123456789abcdef0123456789abcdef
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=kanam-photos
R2_PUBLIC_URL=https://img.kanam.example.com
```

Keep these values out of everything else:

- **CI:** the build never needs them, because the public URL is written into each photo's YAML file.
- **The Worker:** no Worker variables or secrets.
- **Any committed file.**

If a key leaks, delete the token on the same page and make a new one.

## 4. Upload the photographs

Put your originals in `photos-inbox/` (or pass a folder) and run:

```bash
pnpm photos
```

The first line should read `N photos → R2 bucket kanam-photos`. If it says `local mode`, a variable in `.env` is empty. If only some of the five are set, the script stops and says so.

Each photo becomes ten objects (`photos/<id>/<width>.avif|webp`), uploaded with `Cache-Control: public, max-age=31536000, immutable`. Its YAML file in `src/content/photos/` now has `base: https://img.kanam.example.com/photos/<id>`.

Check one:

```bash
curl -sI https://img.kanam.example.com/photos/<id>/1024.avif | grep -iE 'http/|content-type|cache-control|cf-cache-status'
```

You should see `200`, `image/avif` and the one-year cache header. `cf-cache-status` reads `MISS` the first time, then `HIT`.

**Moving from local mode to R2.** Add the keys and run the script again over the same originals:

```bash
pnpm photos ~/Pictures/portfolio
```

Any photo whose `base` doesn't match the bucket's public URL is uploaded again. The same happens if you later change `R2_PUBLIC_URL`. The script rewrites each `base`. Titles, alt text and tags are kept. Then remove the local copies so they stop shipping with the site:

```bash
git rm -r --cached public/photos && rm -rf public/photos
```

## 5. Make sure the CDN caches the photos

Cloudflare caches AVIF and WebP by default. With the immutable header from step 4, each variant is fetched from R2 roughly once per edge location and then served from cache. Two optional settings make that tighter.

- **Cache Rule** (zone `example.com` → **Caching → Cache Rules → Create rule**):
  - If: *Hostname equals* `img.kanam.example.com`
  - Then: *Eligible for cache*; *Edge TTL: use cache-control header if present*; *Browser TTL: respect origin*
- **Tiered Cache** (**Caching → Tiered Cache → Smart Tiered Caching**): edges ask a regional upper tier before going to R2, which cuts R2 reads for a large archive.

Leave **Polish** and **Mirage** off for the image host. The variants are already optimised, and re-compressing them costs quality.

## 6. Deploy the site

### Option A: from GitHub, deploys on every push

This only works if your photo list is in git. By default `src/content/` is gitignored and kept in R2 with `pnpm content push`, so a GitHub build would see no photographs. In that case use option B.

1. Push your fork to GitHub.
2. In the dashboard: **Workers & Pages → Create → Import a repository**, then pick the repo.
3. Settings:
   - Project name: `kanam`. It must match `name` in `wrangler.json`.
   - Build command: `pnpm build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: `/`
   - Build variables: none needed. Node comes from `.node-version`.
4. Save and deploy. The first build gives you `kanam.<your-subdomain>.workers.dev`.
5. On the Worker, open **Settings → Domains & Routes → Add → Custom domain** and enter `kanam.example.com`.

Pull requests get preview builds when **Builds → Preview builds** is on.

### Option B: from your machine (the default when your content lives in R2)

```bash
pnpm exec wrangler login   # opens a browser once
pnpm content pull          # on a new machine: fetch your photo list from R2
pnpm run deploy            # astro build && wrangler deploy
```

Then add the custom domain as in step 5 of option A. Alternatively, add a route to `wrangler.json`:

```json
"routes": [{ "pattern": "kanam.example.com", "custom_domain": true }]
```

### What the site serves

`public/_headers` gives hashed build assets (`/_astro/*`) and local-mode photos (`/photos/*`) a one-year immutable cache, plus `nosniff` and a strict referrer policy. Unknown paths get the site's own `404` page (`not_found_handling` in `wrangler.json`).

Set `url` in `site.config.ts` to your final address before the first deploy. Canonical links, the sitemap and social previews are built from it.

## 7. Checklist after the first deploy

- [ ] `https://kanam.example.com` loads, and the photos come from `img.kanam.example.com` (DevTools → Network).
- [ ] A second load shows `cf-cache-status: HIT` on photos.
- [ ] `https://kanam.example.com/sitemap-index.xml` and `/robots.txt` exist and name your domain.
- [ ] A link shared in a chat app shows a photo preview. If it doesn't, `url` in `site.config.ts` is probably wrong.
- [ ] Optional: in **Analytics & Logs → Web Analytics**, turn on Web Analytics for the site's hostname. It is cookie-free, and the automatic setup needs no code.

## Troubleshooting

| What you see | Why, and what to do |
| --- | --- |
| `R2 is half configured` | One to four of the `R2_*` values are set. Fill in all five, or clear them all for local mode. |
| `R2 upload ... failed: 403` | Wrong key pair, or the token is not allowed on this bucket. Check step 3, including *Apply to specific buckets only*. |
| `R2 upload ... failed: 404` | `R2_BUCKET` or `R2_ACCOUNT_ID` is wrong. |
| Photos 404 on the live site | `base` in the YAML points to a host that has no objects. Run `curl -I` on one URL from the YAML. Did the upload finish, and is the custom domain *Active*? |
| A re-edited photo doesn't change for visitors | Variants are immutable for a year. Re-exporting the same file gives the same id. To replace a photo, export it again (new bytes, new id) and delete the old YAML file. |
| Build passes, but the custom domain shows an error | The domain must be a zone in the same Cloudflare account. Wait for the certificate to show *Active*. |

## Can someone set this up for me?

Two parts need you: creating the token in step 3, and logging Wrangler in, because both mean signing in to your Cloudflare account. Once `pnpm exec wrangler login` has been run on a machine, the rest can be scripted from it:

```bash
pnpm exec wrangler r2 bucket create kanam-photos
pnpm exec wrangler r2 bucket domain add kanam-photos --domain img.kanam.example.com --zone-id <zone-id> --min-tls 1.2
pnpm run deploy
```

The R2 API token is still created in the dashboard (step 3), because it must stay on your machine only.
