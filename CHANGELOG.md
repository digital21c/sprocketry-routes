# Changelog

All notable changes to Sprocketry Routes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-05

The first release for the live site: 0.10.1 with every known correction, chosen by the product manager on 2026-12-05. No release numbered 0.x is deployed.

### Changed

- **"Used by" on the GPX Files page counts posts and pages separately**, for example "1 post and 1 page" instead of "2 posts".
- **The settings page's import section** says "Imported on <date>" after an import, warns that importing again overwrites any changes made since, and labels its button "Import again". Its text now says that importing changes the settings *above* it, where the section actually is.

### Fixed

- **The chart's position dot is always visible on the map.** It was drawn under the distance labels, direction arrows and start/finish markers.
- **On a loop, the green start marker is always on top** of the finish marker.
- **On a phone, the map's credit line keeps clear of the scale bar and of the track**, so neither the start nor the finish marker hides under it.

## [0.10.1] - 2026-12-04

Fixes from the coding standards and security review (`docs/reviews/2026-12-security-review.md`): 2 High, 11 Medium and 42 Low findings, every product-manager decision as recorded on 2026-12-04. SR-13 (compressing GPX downloads) was rejected, and SR-07 becomes a deployment checklist step. No new features.

### Fixed

- **Rename and move can no longer break a post's map or strip its HTML (SR-01, SR-02).** Shortcodes are changed with WordPress's own attribute reading and each post is checked afterwards with WordPress's parser. If saving a post would make WordPress change anything else in it (for example remove embedded content for a user without the right to post unfiltered HTML), nothing is changed and the posts are listed, so they can be changed by hand.
- **Posts that are open in the editor, or scheduled for a time that has passed, stop a rename or move (SR-05, SR-17)**, with a list of the posts, instead of being saved under someone's feet or published by accident.
- **"Nothing was changed" is now always true (SR-03).** If putting things back fails, the message says what could not be put back and how to repair it.
- **An interrupted rename or move leaves a notice (SR-04).** If the server stops partway, the GPX Files page says which file and posts to check, for seven days.
- **Two file actions can't run at the same time (SR-21)**; the second is asked to try again in a moment.
- **Moves and the copy-shortcode buttons** write the category's slug instead of its name when another category has the same name (SR-06).
- **Synced patterns and other post types** that are hidden from search now count as using a file (SR-18). Symbolic links in the library are refused (SR-19). "Moved" and "Deleted permanently" are reported only when the old copy is really gone (SR-20).
- **Settings saved by a newer version** are no longer overwritten with the defaults by an older one (SR-22).
- **A hostile number in a GPX file can no longer freeze a reader's tab (SR-08)**, and zooming a very large ride works (SR-09).
- **Large uploads (SR-26, SR-27, SR-28):** saves use about 40 % less memory and get WordPress's admin memory limit; a body PHP discarded is reported as too large; a save whose rebuilt file would be over the 20 MB maps can show is refused with the size and the limit.
- **An elevation of a million metres or more** is dropped on save, with the preview warning as before, instead of the save being refused (SR-32).
- **Replaced GPX files show at once (SR-25):** each map asks for the file with its modification time, so browsers don't keep an old copy. The download link is unchanged.
- **The Trip overview (SR-12, SR-29, SR-30, SR-34, SR-35, SR-36)** does its post search once per page, loads at most six rides at a time, gives up on a ride after 30 seconds ("Route not available"), keeps less in memory, works out gradients only for a ride that is picked, and no longer puts the position dot on the previous ride.
- **The shortcode check page** writes warning numbers in the site's format (SR-37). The GPX Files page starts rename, move and delete even if the upload part fails (SR-43).
- **Rename no longer trims spaces silently (SR-44):** a name with leading or trailing spaces is refused with a message, as on upload.
- **The chart's slider** reports the right value to screen readers after zooming in (SR-42).
- **A file removed while a page lists it** no longer causes a PHP warning (SR-24). Time zone offsets beyond ±14:00 and names ending in a line break are refused by the server, as by the browser (SR-23, SR-33).

### Changed

- **Each page carries the browser's text once (SR-31)**, instead of once per map.
- **Theme styling (SR-46):** ride numbers, distance markers and the units button use the theme's font; their sizes come from custom properties.
- **Translations (SR-45, SR-54):** the chart's axis titles, gain/loss figures, the shortcode reference's example and the "Used by" list are whole translatable strings.
- **"Used by" on the GPX Files page**, the refusal messages of file management and the unfinished-action notice list a post the editor can't edit as "A post you can't edit", without its title (SR-15).

### Security

- The two REST handlers refuse a GET sent as POST (`?_method=POST`) themselves (SR-14). Tests now cover expired nonces on both routes and a path traversal test that can fail (SR-10).
- The release zip is built from the commit, not the working folder, and is refused if a tracked file is a link or on the forbidden list (SR-47). Every `index.php` is checked to be the empty guard file (SR-48).
- One definition per setting again: labels and browser names come from the settings definition, with tests (SR-11).
- `docs/security.md` corrected and brought up to date (SR-16).
- Maps read their shared text only from the JSON block WordPress prints, so an element with the same id in a post's content can't replace it.

## [0.10.0] - 2026-12-04

### Added

The Trip overview map (`docs/features/trip-overview.md`). `[gpx-view category="…"]` with no file, the old list mode, now shows a whole trip.

- **Every ride on one map:** each GPX file in the category is a ride, drawn in its own colour from a fixed palette of eight and numbered on the map, with the trip's start and finish.
- **The list of rides,** beside the map where there is room and below it on phones: each ride's colour, number, name, distance and climbing, a link to its post, and its download link, with the trip's totals above.
- **Each ride links to its post:** the oldest published, public post that shows the file as a single map. Drafts, scheduled, private and password-protected posts are never linked, and neither is the overview's own post.
- **Picking a ride** from the list or the map fits the map to it, draws the others fainter, and shows its chart and statistics, which work as on a single map (hover, two-way hover, gradient, zoom, km/mi), with distance markers and arrows on that ride only. **All rides**, picking the same ride again, or Escape in the list goes back to the whole trip. Picks are announced to screen readers.
- **Copy overview shortcode** button for each category on the GPX Files page.
- **Shortcode reference** on the GPX Files page (`docs/features/shortcode-reference.md`): a section, closed until opened, that explains the three forms of `[gpx-view]`, the `category`, `gpx-file` and `preset` attributes with this site's presets, and every display option with what it does, its allowed values, its built-in default and this site's current value, plus how mistakes are handled. It is generated from the settings definition, so new options appear in it automatically.
- A ride whose file can't be read shows "Route not available", and editors see why. An empty category shows readers nothing and editors a note. An overview shows at most 100 rides, with a notice for editors.
- Site-wide settings, presets and shortcode attributes apply as on a single map; `color` has no effect on an overview, and editors are told so.
- Without JavaScript, readers still get each ride's name, post link and download link.

### Changed

- **Default track colour** is now dark magenta, `#8b008b`, instead of bright green, `#00ff00`. It stands out on OpenStreetMap's land, sea, forest and farmland, and has at least 3:1 contrast against all of them and against motorways and tracks, as WCAG 1.4.11 asks; bright green had 1.0–2.0:1. Posts without a `color` attribute follow the new default; posts that set one keep their colour.
- List-mode posts show the Trip overview map instead of a list of download links. The GPX Files page and the shortcode check page say "trip overview" where they used to say "list of the category's files".

### Security

- No new settings, endpoints or request parameters. The overview's page reads only published posts that anyone can view, to find each ride's post, so nothing unpublished is revealed.

## [0.9.0] - 2026-12-04

### Added

Drag to zoom on the elevation chart (`docs/features/drag-to-zoom.md`). Each map zooms on its own.

- **Drag with a mouse** across the chart to zoom the chart and the map to that stretch of the route. A shaded band shows the stretch and its distances while you drag; a drag under 10 pixels is still a click, and Escape cancels.
- **Zoom in** and **Zoom out** buttons above the chart, and the `+` and `−` keys, for phones, keyboards and anyone who can't drag. Zoom in halves the stretch around the marker; the smallest stretch is 500 m. Routes under 1 km have no zoom.
- **While zoomed:** the distance axis shows whole-route distances, the elevation axis fits the stretch's own heights (keeping the minimum span), and the line is redrawn from the file's own points. The map fits the stretch and draws the rest of the track fainter; Reset map view fits the stretch. A line under the chart gives the stretch's distance, climbing and descent.
- **Whole route** button returns both to the whole route. Units, gradient, full screen and the chart toggle keep the stretch; reloading the page shows the whole route.
- Each zoom is announced to screen readers, and the chart slider's range follows the stretch.

### Security

- No new server input, requests or endpoints: zoom happens in the reader's browser, and the page address never changes.

## [0.8.0] - 2026-12-04

### Added

File management on the GPX Files page (`docs/features/file-management.md`).

- **Used by:** each file in the library shows how many posts use it, with links to edit them. List-mode posts count for every file in their category.
- **Rename:** gives a file a new name, following the upload name rules. The posts that show it are updated to match. Only their `gpx-file` attribute changes, all together or not at all, and WordPress keeps a revision of each.
- **Move:** moves a file to another category, updating the posts' `category` attribute the same way. Each shortcode keeps the form it used for the category, name or slug.
- **Delete:** a file no map shows can be deleted. It is kept, not downloadable, under "Deleted files", where it can be restored or deleted permanently after a second confirmation. A file that maps show can't be deleted; the form lists those posts instead.
- Each action opens a form in the file's row. A file that changed since the page opened is refused with a reload message, and nothing is ever overwritten.
- The shortcode check page's "Unused GPX files" section links to the GPX Files page.

### Fixed

- **Chart in full screen:** the chart's position marker, and the dot on the map, follow the pointer again. In full screen they used to reach the start and end of the ride only with the pointer well beyond the chart's edges.

### Security

- One new editor-only route, `POST /wp-json/sprocketry-routes/v1/files`, with the REST nonce and a 16 KB body limit. Post updates check `edit_post` and are verified after saving.

## [0.7.1] - 2026-12-03

Fixes from the full code review (`docs/reviews/2026-12-code-review.md`). No new features.

### Fixed

- **Point reduction kept the elevation profile only when every point had an elevation (CR-01).** In a file where the first or last point of a stretch had no elevation, the hills in between could be flattened, and the check after reduction still said "passed". Such points are now always kept, and the check looks for this separately.
- **Map provider names are shown as text (CR-02).** The layer switcher used to read a name such as `Topo <beta>` as HTML.
- **Impossible times and odd numbers in GPX files (CR-03, CR-28).** Dates such as 30 February, and numbers written as `0x1A`, are now treated as unreadable, the same way the server treats them; a time without a time zone is read as UTC. Before, the viewer could show a wrong duration and the upload page could pass a file the server then refused.
- **Files in other character encodings (CR-05).** A GPX file in ISO-8859-1 or Windows-1252 keeps its accented names; one whose bytes don't match its encoding is refused with a message. Files over the size limit are refused before they are read (CR-24).
- **Unusual site languages (CR-07).** A WordPress language such as Portuguese (AO90) no longer stops a map partway through starting.
- **Unused-files list (CR-06).** The shortcode check page no longer lists files that a list-mode post links.
- **Saving on the GPX Files page.** Clicking Save just after changing a tolerance saves the new calculation (CR-25); a file someone else saved under the same name meanwhile is never replaced without confirmation (CR-17), and the replace option appears straight away (CR-26).
- **Damaged settings (CR-19).** A damaged on/off setting for a built-in map provider now raises the administrator notice like every other damaged value.
- **API keys (CR-23).** At most a quarter of a saved key is shown, so a short key is never shown in full.

### Changed

- **Data warnings (CR-04).** Two points with the same time that are more than 5 km apart now get the "jump" warning.
- **File names (CR-20).** Names are limited to 255 bytes as well as 200 characters, so a long name in a non-Latin script gets a clear message instead of failing on save.
- **Wording (CR-34).** An invalid shortcode attribute now says when a preset's value is used; counts read "Empty track segments ignored: 2."; two upload messages state their limits; the GPX Viewer import shows tolerances as stored (2.25, not 2.3); distance and elevation units follow the site's language.
- **Accessibility (CR-11, CR-12, CR-35).** The units button's spoken name starts with its visible text ("km / mi: …") and its pressed state is clearly visible; the tolerance error on the upload page is announced; each Copy shortcode button is described by its file's name, copying failures are reported, and "Copied" is announced; Leaflet's zoom and layer buttons are translated; the chart slider and the full-screen chart button report their state.
- **Theme styling (CR-10).** Each map carries its track colour and width as CSS custom properties (`--spr-routes-track-color`, `--spr-routes-track-width`), so a theme can adjust them; all colours come from custom properties.

### Security

- The settings form handler refuses requests over 128 KB (CR-15). Saved files are verified with a streaming reader, and temporary files left by a crashed save are cleared (CR-18). The release zip is built only from committed files, after checking the vendored files (CR-14).

## [0.7.0] - 2026-12-03

### Added

Viewer polish (`docs/features/viewer-polish.md`). Each feature works per map, and can be set site-wide, in a preset or per shortcode.

- **Gradient display:** a "Gradient" toggle (icon and word) on each chart, off by default, colours the elevation chart by steepness, with a legend and a note that gradients are worked out over 200 m sections. Gradient is rise over horizontal run. The seven bands adapt to each ride: flat is fixed at −2 to 3 %, and the climbing and descending distance are each split into the gentlest half, the next third and the steepest sixth, coloured from deep blue (steepest descents) to bright red (steepest climbs). The legend shows the ride's own ranges. Colouring the map track too is optional (`gradient-track="yes"`) and follows the toggle.
- **Gradient in the readout:** hovering or moving along the chart shows distance, elevation and gradient.
- **Distance markers and direction arrows** along the track, spaced for the zoom level. Markers are white labels and arrows have a white outline, so both stand out on any track colour; arrows keep clear of markers and of the start and finish.
- **Two-way hover:** pointing at the track on the map (or tapping it on a phone) moves the chart's marker and readout.
- **Units button:** "km / mi" on each map switches that map between kilometres/metres and miles/feet. Nothing is stored.
- **Text summary of the chart** for screen-reader users: distance, start and finish, lowest and highest points, total climb and descent, and the steepest section.
- New settings and attributes: `gradient`, `gradient-track`, `distance-markers`, `arrows`, `unit-switch`.

### Fixed

- A track segment with more than about 120,000 points stopped the map from loading (present since 0.2.0); uploads allow up to 200,000 points.

## [0.6.0] - 2026-12-03

### Added

- **Remove timestamps on upload** (`docs/features/timestamp-removal.md`). A "Remove timestamps (the date and time of each point)" tick box on the GPX Files page, **ticked by default** for every file. The saved file then contains the route and elevations but no times, so posts don't reveal when you rode; they show no duration. Untick it to keep the times exactly as recorded.
  - The preview shows the result (Duration: "—", "Removed"), and its warnings describe the file as it will be saved.
  - The server requires the choice with every upload, refuses an upload that asks for removal but still contains times, and checks the saved file has none.

### Changed

- Acknowledging a data warning on the upload page now stays with that warning when the list changes.

## [0.5.0] - 2026-12-02

### Added

- **GPX Files → Shortcode check**, for editors and administrators (`docs/features/shortcode-check.md`).
  - Lists every `[gpx-view]` map in published, scheduled, draft, pending and private posts and pages, with its problems: errors (readers see "unavailable"), warnings (a value fell back), data problems in the GPX file, and notes.
  - Messages are identical to the editor notices on the posts, because both come from the same check.
  - GPX file contents are checked in the browser, once per file, with the same checks the maps use.
  - Grouped by post, worst first, with links to edit and view each post. Maps without problems can be shown too.
  - Lists GPX files that no post uses, for information.
  - Read-only: no forms and no stored data.

### Changed

- Shortcodes are now read with WordPress's own parser everywhere, including the "used in posts" lists on the settings page. As in WordPress, an upper-case `[GPX-VIEW]` is not a shortcode.

## [0.4.0] - 2026-12-02

### Added

- **Settings → Sprocketry Routes**, for administrators (`docs/features/settings-release.md`).
  - Site-wide map display defaults for every option, with Restore built-in defaults.
  - Point reduction defaults used by the upload page.
  - Map providers: disable built-in ones, choose the default, and add your own with an optional API key (shown masked, kept when left blank).
  - Presets: named sets of options, used with `preset="name"`.
  - One-off import of GPX Viewer's settings, with a preview first.
  - Each section saves separately; invalid fields are rejected one by one; a reminder to clear any page cache after saving.
  - Disabling or deleting a provider or preset that posts use lists those posts and asks for confirmation first.
- New shortcode attributes: `preset`, `markers` (`dots`, `pins`) and `scroll` (`modifier`, `direct`).
- Pin markers, and a scrolling mode where the wheel zooms and one finger moves the map.
- An administrator notice when saved settings are damaged; maps keep working with the built-in defaults.

### Changed

- `tiles="…"` accepts any enabled provider, including added ones. Each map's layer switcher lists the enabled providers.
- Editor notices on posts now also cover unknown presets and disabled or deleted providers.
- The settings option has a schema version (1). Sites upgrading from 0.3.x need no action.

## [0.3.1] - 2026-12-02

### Changed

- Fewer noisy data warnings, in both the upload preview and the editor notices on posts (`docs/features/fewer-warnings.md`).
  - A long gap between two timestamped points is no longer reported, because an implausible speed already catches GPS glitches.
  - A gap where a point has no timestamp is reported only above 5 km (was 1 km).
  - Repeated consecutive points are no longer reported.

## [0.3.0] - 2026-12-02

### Added

- **GPX Files admin page**, for editors and administrators.
  - Upload a GPX file and reduce its points (Douglas-Peucker; sideways and elevation tolerances of 8 m and 4 m by default, adjustable from 0.5 to 50 m).
  - Mandatory before/after preview: map overlay, chart overlay, and a comparison of points, size, distance, gain/loss and duration.
  - Automatic checks: endpoints unchanged, every removed point within tolerance, no more points than the original.
  - Warnings that must be acknowledged before saving: distance changed by more than 2 %, gain by more than 10 %, and GPS data problems.
  - Change the track name; replace an existing file only after confirmation.
  - Ready-to-copy minimal shortcode after saving.
  - Read-only library list with point counts and Copy shortcode buttons.
- **Save endpoint** (`POST /wp-json/sprocketry-routes/v1/tracks`).
  - Logged-in editors only, with the REST nonce.
  - The server checks every value and rebuilds a clean GPX 1.1 file. Kept points are saved exactly as recorded.
  - Atomic, verified writes; nothing changes on any failure.
- **GPX folder protection:** an `.htaccess` block in `uploads/gpx/` that refuses everything except `.gpx` files and always downloads GPX files. The GPX Files page shows whether it is working.
- **List mode:** `[gpx-view category="…"]` without a file shows a list of download links. Editors see a note that the Trip overview map will replace it.
- **Clash warning** for administrators while GPX Viewer is still active.

## [0.2.0] - 2026-11-30

### Added

- **Single-map viewer** for `[gpx-view category="…" gpx-file="…"]`. Existing posts work unchanged.
  - Map with the track, start and finish markers, and waypoints.
  - Elevation chart linked to a dot on the map, working with mouse, touch and keyboard, with a distance and elevation readout.
  - Statistics and a GPX download button.
  - Controls: zoom, reset view, a three-way map layer switch (OpenStreetMap, OpenTopoMap, CyclOSM), full screen with a chart toggle, and a scale bar.
- **Any number of independent viewers on one page.**
- **Settings in three layers:** built-in defaults, then site-wide settings (the settings page comes later), then shortcode attributes. The attributes are `color`, `width`, `map-height`, `tiles`, `distance-unit`, `elevation-unit`, `min-elevation-span`, `chart`, `stats` and `download`.
- **Scroll-friendly maps:** Ctrl/⌘ + scroll zooms, two fingers move the map on phones, and a hint appears otherwise.
- **Editor-only notices** for problems: invalid attributes, missing files or categories, unreadable files, and implausible GPS data. Readers see a short "unavailable" message instead.
- **The plugin's own GPX reader** (GPX 1.0 and 1.1, tracks or routes), with validation.
- **Leaflet 1.9.4**, copied in from its official release, with checksums verified by `npm run check`.

### Changed

- Numbers follow the site language, e.g. "42.8 km" rather than "42,8 km".

## [0.1.0] - 2026-11-30

### Added

- Project tooling and structure:
  - PHPCS (WordPress Coding Standards), PHPStan at level max, PHPUnit with Brain Monkey and a 95 % coverage gate;
  - ESLint, Prettier (`wp-prettier`), Stylelint, TypeScript checks of JSDoc types, and Vitest with fast-check and coverage thresholds;
  - Playwright end-to-end tests on WordPress Playground (WordPress 7.1, PHP 8.3);
  - `npm run check` runs everything, and `npm run build` produces the release zip.
- Plugin skeleton: bootstrap with `Update URI: false`, PSR-4 autoloader, translation loading, and an uninstall routine that removes only the settings.
- Great-circle distance helper (`lib/geo.js`) with coordinate validation.
