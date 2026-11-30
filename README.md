# Sprocketry Routes

A private WordPress plugin for <https://sprocketry.wilsonconnect.com/>. It displays GPX cycling routes on maps with an elevation profile, statistics and a download link, and simplifies GPX files on upload. It replaces the GPX Viewer plugin and keeps its `[gpx-view]` shortcodes working.

**Status:** tooling and skeleton only. No user-facing features yet.

## For development

- **Requirements:** PHP 8.3 or later with `xml`, `mbstring` and `pcov`; Composer; Node 24 or later.
- **Set up:**
  ```bash
  composer install
  npm install
  npx playwright install chromium
  ```
- **Check everything** (definition of done): `npm run check`
- **Local WordPress for demos:** `npm run wp`, then open http://127.0.0.1:9400
- **Build the installable zip:** `npm run build`. The zip is written to `dist/`.

CLAUDE.md is the full project brief, and `docs/` holds the decisions log, threat model, dependencies and feature design notes.

## Installing on the blog

Upload `dist/sprocketry-routes-<version>.zip` through **Plugins → Add New → Upload Plugin**. Shortcodes and settings will be documented here as features are built.
