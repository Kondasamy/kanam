# Contributing

Thanks for helping. KANAM is two things at once: one photographer's portfolio, and a template anyone can fork for their own. Changes that make it a better template are the most welcome.

## Good contributions

- Bug fixes, especially in `pnpm photos` (EXIF from other camera bodies, odd orientations, other file types).
- Accessibility and performance improvements, with a before/after measurement.
- Clearer docs for forking and deploying.
- Options in `site.config.ts` that many forks would want. Open an issue first, so the config stays small.

Please don't send photographs, or changes to the copy in `src/content/` and `src/pages/about.astro`. Those are the author's own work (see [LICENSE-CONTENT](LICENSE-CONTENT)).

## Working on it

```bash
corepack enable
pnpm install
pnpm dev
```

Before you open a pull request:

```bash
pnpm check     # types
pnpm lint      # Biome; `pnpm format` fixes most of it
pnpm test      # unit tests and an end-to-end run of pnpm photos
pnpm test:e2e  # builds the site and runs Playwright + axe (needs `pnpm exec playwright install chromium` once)
```

CI runs the same four. Keep pull requests to one change each, and say in the description how you checked it.

## Ground rules

- No new runtime dependency without a reason it can't be done with what is already here.
- Respect `prefers-reduced-motion` in anything that moves.
- Never let R2 credentials reach the build, CI or the browser.

By contributing, you agree your code is released under the MIT license.
