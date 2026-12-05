# Sprocketry Routes

A private WordPress plugin for <https://sprocketry.wilsonconnect.com/>. It displays GPX cycling routes on maps with an elevation profile, statistics and a download link, and simplifies GPX files on upload. It replaces the GPX Viewer plugin and keeps its `[gpx-view]` shortcodes working.

**Status:** version 1.0.0, the first release for the live site: 0.10.1 (fixes from the coding standards and security review, `docs/reviews/2026-12-security-review.md`) with the corrections made before deployment. Install it with `docs/deployment-checklist.md`. The viewer (with gradient colours, distance markers, direction arrows, two-way hover, a units switch and a text summary), the GPX Files upload page with timestamp removal, folder protection, the Trip overview map, drag to zoom on the chart, file management, the settings page with presets, and the shortcode check page are built. Version 0.7.1 holds the fixes from the full code review (`docs/reviews/2026-12-code-review.md`). See `CHANGELOG.md` for the details of each version.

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

Follow `docs/deployment-checklist.md`, which covers the backup, the file-name check, the switch from GPX Viewer and the checks afterwards. In short: upload `dist/sprocketry-routes-<version>.zip` through **Plugins → Add Plugin → Upload Plugin**, deactivate GPX Viewer (never delete it through WordPress: its uninstaller deletes every GPX file), then activate Sprocketry Routes.

## Shortcode

```
[gpx-view category="GPX Cycling Taiwan" gpx-file="2026-04-23_Kenting_Loop.gpx"]
```

- `category` is a category name or slug.
- `gpx-file` is a file in `wp-content/uploads/gpx/<category-slug>/`.

Optional attributes override the site-wide settings for that map only. A shortcode should state only what it changes.

| Attribute | Built-in default | Allowed values |
|---|---|---|
| `color` | `#8b008b` (dark magenta) | `#rgb` or `#rrggbb` |
| `width` | `5` | 1–20 (px) |
| `map-height` | `400` | 150–1200 (px) |
| `tiles` | `osm` | any enabled provider's short name: `osm`, `opentopomap`, `cyclosm`, or one you added |
| `distance-unit` | `km` | `km`, `mi` |
| `elevation-unit` | `m` | `m`, `ft` |
| `min-elevation-span` | `10` | 1–1000, in the elevation unit |
| `chart` / `stats` / `download` | `yes` | `yes`, `no` |
| `markers` | `dots` | `dots`, `pins` |
| `scroll` | `modifier` | `modifier` (Ctrl/⌘ + scroll zooms, two fingers move), `direct` (the wheel zooms, one finger moves) |
| `gradient` | `no` | `yes`, `no`: start with gradient colours shown (readers switch them with the "Gradient" toggle) |
| `gradient-track` | `no` | `yes`, `no`: also colour the track on the map by gradient when the toggle is on |
| `distance-markers` | `yes` | `yes`, `no`: distance markers along the track |
| `arrows` | `yes` | `yes`, `no`: direction arrows along the track |
| `unit-switch` | `yes` | `yes`, `no`: the "km / mi" button on the map |
| `preset` | none | the name of a preset from the settings page |

Settings are worked out each time a page is shown, in this order (later wins): built-in default, site-wide setting, preset, shortcode attribute. An invalid value falls back to the layer below, and editors see a notice explaining why. Readers never see technical messages.

`[gpx-view category="…"]` without `gpx-file` shows the **Trip overview map**: every GPX file in the category, one ride each, on one map in its own colour and numbered, with a list of the rides, their distance and climbing, and the trip's totals. Each ride links to the oldest published, public post that shows it as a single map. Picking a ride from the list or the map shows its chart and statistics; "All rides", picking it again or Escape goes back. The display attributes above apply, except `color`, as each ride has its own colour. The **Copy overview shortcode** button on the GPX Files page copies the shortcode for a category.

The **Shortcode reference** at the bottom of the GPX Files page lists all of this for editors, with each option's current site-wide value.

**Zooming the chart:** readers can drag across the elevation chart with a mouse, use the "Zoom in" and "Zoom out" buttons above it, or press `+` and `−` with the chart focused. The chart and the map then show that stretch of the route (at least 500 m), with its distance, climbing and descent under the chart; "Whole route" goes back. Routes under 1 km have no zoom. Zoom is never saved and needs no setting.

## Shortcode check

**GPX Files → Shortcode check** (editors and administrators) lists every map on the site that has a problem, with the same message the post shows to editors: missing files or categories, invalid attributes, unknown presets or providers, and problems inside the GPX files themselves. Tick "Show maps without problems too" for a full list of which posts use which files. GPX files that no post uses are listed at the bottom. The page changes nothing; fix problems in the post editor.

## Settings page

**Settings → Sprocketry Routes** (administrators only):
- **Map display defaults:** every option above, for every map on the site. **Restore built-in defaults** resets this section only.
- **Point reduction defaults:** the tolerances the upload page starts with (0.5–50 m; built-in 8 m and 4 m).
- **Map providers:** enable or disable the built-in providers, choose the default, and add your own (`https://` tile address with `{z}`, `{x}`, `{y}`, and `{apikey}` if it needs a key). API keys are shown masked; they appear in the source of every page with a map while the provider is enabled, so restrict them to the blog's address in the provider's account.
- **Presets:** named sets of options used with `preset="name"`.
- **Import from GPX Viewer:** shown while GPX Viewer's settings are still in the database; previews the change first, and after an import shows its date and an **Import again** button.

Each section saves separately. Invalid fields are rejected one by one and keep their previous value. Disabling or deleting a provider or preset that posts use lists those posts and asks for confirmation. If the blog uses a page-caching plugin, clear its cache after saving.

## GPX Files page

**GPX Files** in the admin menu (editors and administrators):
- upload a GPX file, reduce its points (starting from the saved tolerances), and check the before/after preview;
- remove the date and time of every point before saving (ticked by default; untick it to keep times and show the ride's duration);
- save it into `uploads/gpx/<category>/`, then copy the shortcode it gives you;
- see the library and whether the GPX folder protection is working (it should say "Protected" on the live site);
- see which posts use each file ("Used by"; a post you can't edit is counted but not named);
- **rename** a file or **move** it to another category: the posts that show it are updated to match, all together or not at all (WordPress keeps a revision of each). Nothing is changed, and the posts are listed, if one of them can't be updated safely: someone is editing it, it is scheduled for a time that has passed, saving it would make WordPress change other parts of it, or its shortcode can't be rewritten exactly. If the server stops partway, a notice on the page says which file and posts to check;
- **delete** a file no post shows. Deleted files are kept, not downloadable, under "Deleted files", where they can be restored or deleted permanently.
