# Sprocketry Routes

A private WordPress plugin for <https://sprocketry.wilsonconnect.com/>. It displays GPX cycling routes on maps with an elevation profile, statistics and a download link, and simplifies GPX files on upload. It replaces the GPX Viewer plugin and keeps its `[gpx-view]` shortcodes working.

**Status:** version 0.2.0. The single-map viewer is built. The settings page, upload and list mode are still to come.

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

Upload `dist/sprocketry-routes-<version>.zip` through **Plugins → Add New → Upload Plugin**. Deactivate GPX Viewer first, because both plugins handle `[gpx-view]`.

## Shortcode

```
[gpx-view category="GPX Cycling Taiwan" gpx-file="2026-04-23_Kenting_Loop.gpx"]
```

- `category` is a category name or slug.
- `gpx-file` is a file in `wp-content/uploads/gpx/<category-slug>/`.

Optional attributes override the defaults for that map only:

| Attribute | Default | Allowed values |
|---|---|---|
| `color` | `#00ff00` | `#rgb` or `#rrggbb` |
| `width` | `5` | 1–20 (px) |
| `map-height` | `400` | 150–1200 (px) |
| `tiles` | `osm` | `osm`, `opentopomap`, `cyclosm` |
| `distance-unit` | `km` | `km`, `mi` |
| `elevation-unit` | `m` | `m`, `ft` |
| `min-elevation-span` | `10` | 1–1000, in the elevation unit |
| `chart` / `stats` / `download` | `yes` | `yes`, `no` |

An invalid value falls back to the default, and editors see a notice explaining why. Readers never see technical messages.
