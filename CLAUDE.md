# CLAUDE.md

Guidance for working in this repository.

## Project

**Sprocketry Routes** is a new WordPress plugin that replaces axelkeller's **GPX Viewer** plugin (v2.3.2) on a personal cycling blog, <https://sprocketry.wilsonconnect.com/> (WordPress 7.1.x, custom theme `sprocketry_202508`).

The plugin is **for the user's own blog only and will not be published** on WordPress.org or anywhere else. Its source is public on GitHub (<https://github.com/digital21c/sprocketry-routes>, since 2026-12-04), but it is not offered as a plugin for others. It displays bicycle routes from GPX files on a map with an elevation profile, statistics and a download button, and simplifies GPX files on upload.

The main reason for the rewrite: the old plugin supports **only one map per page**. The new one must support any number of independent maps on a page.

Status (2026-12-05): **the project is paused** ("hibernation", product manager, 2026-12-05). **Read `docs/resuming.md` first when work starts again.** **1.0.0** accepted by the product manager (tag `v1.0.0`). The product manager decided on 2026-12-05 that every known correction goes in before deploying and that no 0.x release is deployed, so 0.10.2 became 1.0.0 (roadmap item 8). The deployment checklist (roadmap item 7, `docs/deployment-checklist.md`) is approved and names 1.0.0. Next: the product manager deploys 1.0.0 to the live site.
- **1.0.0:** the corrections before deployment (`CHANGELOG.md`, decisions of 2026-12-05): the position dot above distance labels and markers, the green start marker on top on a loop, the credit line clear of the scale bar and track on a phone, "Used by" counting posts and pages, and the import section's "above" wording and "Imported on <date>" / "Import again". **Accepted** by the product manager on 2026-12-05. Not yet installed on the live site.
- **0.1.0:** tooling and skeleton. Done.
- **0.2.0:** single-map viewer (`docs/features/single-map-viewer.md`). **Accepted** by the product manager on 2026-12-02. Not yet installed on the live site.
- **0.3.0:** the upload release (`docs/features/upload-release.md`). **Accepted** by the product manager on 2026-12-02. It makes Sprocketry Routes a full replacement for GPX Viewer. Not yet installed on the live site; after installing, check that the GPX Files page says "Protected".
- **0.4.0:** the settings release (`docs/features/settings-release.md`). **Accepted** by the product manager on 2026-12-02. Not yet installed on the live site.
- **0.5.0:** the shortcode check page (`docs/features/shortcode-check.md`). **Accepted** by the product manager on 2026-12-03. Not yet installed on the live site.
- **0.6.0:** timestamp removal on upload (`docs/features/timestamp-removal.md`; ticked by default). **Accepted** by the product manager on 2026-12-03. Not yet installed on the live site.
- **0.7.0:** the viewer polish set: gradient colouring (#6), distance markers and arrows (#8), two-way hover (#9), the km/miles switch (#10) and the chart text summary (#11), chosen by the product manager on 2026-12-03 (`docs/features/viewer-polish.md`, approved on 2026-12-03, revised after the demo). **Accepted** by the product manager on 2026-12-03. Not yet installed on the live site.
- **0.8.0:** file management on the GPX Files page (`docs/features/file-management.md`). **Accepted** by the product manager on 2026-12-04. Not yet installed on the live site.
- **0.9.0:** drag to zoom on the chart (`docs/features/drag-to-zoom.md`). **Accepted** by the product manager on 2026-12-04. Not yet installed on the live site.
- **0.10.0:** the Trip overview map (`docs/features/trip-overview.md`), the shortcode reference on the GPX Files page (`docs/features/shortcode-reference.md`) and the dark magenta default track colour (`docs/track-colour.md`). **Accepted** by the product manager on 2026-12-04. Not yet installed on the live site.
- **0.10.1:** the fixes from the coding standards and security review (`docs/reviews/2026-12-security-review.md`): 2 High, 11 Medium and 42 Low findings fixed, SR-13 rejected, SR-07 moved to the deployment checklist. **Accepted** by the product manager on 2026-12-04, with the review phase. Not yet installed on the live site.
- **0.7.1:** the fixes from the full code review (`docs/reviews/2026-12-code-review.md`): 1 High, 15 Medium and 23 Low findings fixed, CR-21 accepted. **Accepted** by the product manager on 2026-12-03, with the code review phase. Not yet installed on the live site.
- **Code review phase:** a full review of the whole code base for comments and documentation, coding standards, and security, access and integrity, with an independent second pass. Added and planned by the product manager on 2026-12-03 (`docs/features/code-review.md`, approved). Deferred until after the viewer polish set (0.7.0); ran and was **accepted** on 2026-12-03 (report: `docs/reviews/2026-12-code-review.md`; fixes in 0.7.1); it covered everything up to then, its fixes go into a patch release, and no new features are built while it runs.
- **0.3.1:** fewer noisy data warnings (`docs/features/fewer-warnings.md`). **Accepted** by the product manager on 2026-12-02.
- **Roadmap** (scheduled by the product manager on 2026-12-03; each set still gets its own design note and approval):
  1. ~~**0.7.0, viewer polish** (#6, #8, #9, #10, #11)~~: accepted on 2026-12-03.
  2. ~~**The full code review**~~ (`docs/features/code-review.md`): a separate phase; fixes in a patch release. ~~Done~~: accepted on 2026-12-03 with 0.7.1.
  3. ~~**File management** (#7)~~: rename, move and delete files on the GPX Files page (`docs/features/file-management.md`). **Accepted as 0.8.0** by the product manager on 2026-12-04, after two demo-found fixes: restore wrongly refused on Playground (`TrackStore::name_taken`), and the chart in full screen not following the pointer (`toDrawingX`). Not yet installed on the live site.
  4. ~~**Drag to zoom on the chart**~~ (moved up from the short-term deferred list; `docs/features/drag-to-zoom.md`). **Accepted as 0.9.0** by the product manager on 2026-12-04.
  5. ~~**The Trip overview map**~~ (moved up from the long-term deferred list). It replaces list mode's download links (`docs/features/trip-overview.md`). **Accepted as 0.10.0** by the product manager on 2026-12-04, with the shortcode reference and the new default colour.
  6. ~~**A coding standards and security review**~~ of the whole code base (scheduled by the product manager on 2026-12-04, after 0.10.0). A code review phase: a review plan for approval, a findings report in `docs/reviews/`, fixes in a patch release, and no new features while it runs. **Plan approved** by the product manager on 2026-12-04 (`docs/features/security-review.md`): no extra billing, so the second pass uses fresh in-session reviewers; fixes in 0.10.1. **Findings report** written on 2026-12-04 (`docs/reviews/2026-12-security-review.md`: 0 Critical, 2 High, 11 Medium, 42 Low, 18 Info); every recommendation accepted except SR-13 (GPX files are not compressed). **Accepted as 0.10.1** by the product manager on 2026-12-04, after the demo.
  7. ~~**A detailed deployment checklist**~~ for the product manager (scheduled on 2026-12-04, after the review): every step to install the plugin on the live site, switch from GPX Viewer and check the result. **Approved** by the product manager on 2026-12-05 (`docs/deployment-checklist.md`), after three rehearsals on a local copy of the blog. Updated for 1.0.0.
  8. ~~**1.0.0, the corrections before deployment**~~ (product manager, 2026-12-05): every known correction, then the version becomes 1.0.0; no 0.x release is deployed. **Accepted** on 2026-12-05. The product manager then deploys from the checklist.
- **Priority order for the remaining features** (revised by the product manager on 2026-12-02; the roadmap above sets the order of the next releases):
  - **Active, in order:**
    1. ~~the warnings adjustment~~ (built in 0.3.1);
    2. ~~the site-wide settings page~~ (built in 0.4.0, with named style presets);
    3. ~~the shortcode check page~~ (built in 0.5.0);
    4. ~~named style presets~~ (built in 0.4.0);
    5. ~~timestamp removal on upload~~ (built in 0.6.0);
    6. ~~gradient colouring on the chart, optionally on the track~~ (built in 0.7.0);
    7. ~~rename, move and delete files on the GPX Files page~~ (built in 0.8.0);
    8. ~~kilometre markers and direction arrows on the track~~ (built in 0.7.0);
    9. ~~two-way hover (hovering the track moves the chart marker)~~ (built in 0.7.0);
    10. ~~a km/miles switch for readers~~ (built in 0.7.0);
    11. ~~a text summary of the chart for screen-reader users~~ (built in 0.7.0).
  - **Deferred, short term:** none. (Drag to zoom was built in 0.9.0; lazy-loaded maps moved to the long-term list on 2026-12-04.)
  - **Deferred, long term:** lazy-loaded maps; privacy trimming on upload; merging GPX files; moving time and average moving speed; the automatic climb list; photo markers; optional sensor data; a still map image for RSS and email; a block editor block.

## Working agreement

This is a **product project, not a learning project**. Don't add tutorials or explain basics. Explain choices in terms of their effect on the product, and keep reports short.

### Roles

- **The user is the product manager with design authority.** They own scope, priorities, user-visible behaviour and appearance, and the final say on design.
- **Claude is the engineer.** Claude owns implementation within the rules in this file and is accountable for quality.

### What needs the product manager's approval

Ask before acting on any of these. Present the options with a recommendation first.

- Scope: adding, removing or reshaping features, including anything from the backlog.
- User-visible behaviour, layout, appearance, wording or defaults.
- The public interface: shortcode names and attributes, settings, file and folder layout, and stored data formats.
- Compatibility with existing posts.
- New runtime dependencies or outside services, such as tile providers or libraries.
- Security or privacy trade-offs.
- Any deviation from this file.

### What Claude decides

Claude decides these without asking, staying within the standards below:

- internal structure;
- class and module design;
- test design;
- refactoring;
- dev-only tooling.

Record significant decisions in `docs/decisions.md`.

### Feature workflow

1. **Design note:** a short note in `docs/features/<feature>.md` covering behaviour, settings and attributes, UI, edge cases and numbered **acceptance criteria**.
2. **Approval:** the product manager approves the design note or changes it.
3. **Build:** write tests from the acceptance criteria, then the code.
4. **Checks:** all checks pass (see "Definition of done").
5. **Demo:** show the feature in the local WordPress, using a test page or screenshots.
6. **Acceptance:** the product manager accepts, and the feature is recorded in `CHANGELOG.md`.

**Code review phases** are separate from feature work: no new features are built while one runs. They follow the same steps, with a review plan in place of the design note, a findings report in `docs/reviews/` as the deliverable, and fixes released as a patch version.

Bug fixes start with a failing test that reproduces the bug.

### Decisions log

`docs/decisions.md` holds one short entry per decision: date, decision, reason, who decided (product manager or engineer). Product-manager decisions already made are recorded in this file. Keep the log and this file consistent.

## Scope

### In scope (core)

- Map showing the track, start/end markers and waypoints.
- Elevation profile chart. Hovering over it moves a dot along the track on the map. This is the feature the user values most, so keep it working at all times.
- Statistics: name, distance, min/max elevation, elevation gain/loss, duration.
- GPX download button.
- Any number of independent map instances per page.
- Backward compatibility with existing posts (see below).
- Admin upload page with **point reduction only**.
- Settings page holding the **site-wide defaults** for every display option, with each shortcode able to override any of them. See "Settings: central defaults, per-shortcode overrides". It also holds the map provider list and the reduction tolerance defaults. ("Default map position" was dropped on 2026-12-02: every map fits its own track.)

### Out of scope (user decisions; do not add)

- Replacing elevation data with an online service (Open-Elevation, MapQuest).
- Any editing of GPX tracks or points on the map.
- Elevation smoothing. "Simplify" means point reduction only.

## Backward compatibility contract

Existing posts must keep working without edits.

- **Shortcode:** `[gpx-view category="<category>" gpx-file="<file.gpx>"]`
  - `category` is a WordPress category name. `term_exists()` accepts a name or a slug.
  - `gpx-file` is the full filename **including** `.gpx`.
  - The displayed title is the filename without `.gpx`.
- **Optional attributes:** `color="#rrggbb"`, `width="<number>"`.
- **List mode:** `[gpx-view category="<category>"]` (no `gpx-file`) showed a selectable list of the category's files. On 2026-11-30, none of the 12 published posts using `[gpx-view]` used list mode; all were single-map. Decided by the product manager on 2026-11-30 (option C):
  - **Until the Trip overview map is built:** readers see a plain list of download links for the category's GPX files, and editors see a notice that the overview is not yet available. There are no forms, no page reloads and no visitor style pickers.
  - **Later:** the same shortcode becomes the **Trip overview map** (see the feature backlog). It is scheduled after file management and drag-to-zoom (product manager, 2026-12-03).
- **Editor mode:** `[gpx-view]` (no attributes) opened the old track editor. Editing is out of scope, so render nothing or a short notice.
- **File storage:** `wp-content/uploads/gpx/<category-slug>/<file>.gpx`. Keep this layout, and serve download links from it.
- **Old settings:** these lived in the option `gpx_viewer_options` with keys `map_type` (`osm`/`otm`), `def_pos_lat`, `def_pos_lon`, `distance_unit`, `height_unit`, `step_min`, `min_xy_derivation`, `min_el_derivation`. Use them only to read defaults once on migration. The new plugin stores its own option.
- **Plugin identity:**
  - Name: **Sprocketry Routes**. Slug, folder and text domain: `sprocketry-routes`. The slug was unused on WordPress.org as of 2026-11-30.
  - The plugin header includes `Update URI: false`, so WordPress never offers an update for it from WordPress.org, even if a plugin with the same slug is published there later.
  - The two plugins must not be active at the same time, because both register `[gpx-view]`. Detect the clash and show an admin notice.
- **Code identifiers** (engineer's decision):
  - PHP namespace `Sprocketry\Routes`.
  - Prefix `sprocketry_routes_` for options, hooks, nonces and handles.
  - The settings option is `sprocketry_routes_settings`.
  - CSS class prefix `spr-routes-`.
  - JS global (if any) `SprocketryRoutes`.

## Architecture rules

### One map, one instance

The old plugin hard-coded DOM IDs (`leaflet-map`, `map-container`, `track`, `gpx-title`, `fullscreen`, SVG marker `t`). It also kept global JS state (`gpxm.mapdata`, `gpxm.gpxdata`, `gpxm.profile_displayed`). Never repeat this. In the new plugin:

- Each shortcode renders a container with a unique ID. Pass its configuration as JSON in a `data-` attribute or a per-instance `<script type="application/json">`, not as globals.
- JS finds all containers and creates one instance per container. Every DOM query is scoped to that container.
- No shared mutable state between instances. SVG `id`s, such as marker definitions, must be unique per instance.
- Fullscreen applies to one instance's container only.

### Settings: central defaults, per-shortcode overrides

The user must be able to change the look of every map on the site from one place, without editing posts. Settings resolve in this order, with later layers winning:

1. **Built-in defaults** in code.
2. **Site-wide settings** from the plugin's settings page.
3. **Shortcode attributes** on one map, for that map only.

Rules:

- Resolve settings **at render time**, every time. Never copy resolved values into post content or saved data. Then a change on the settings page reaches all existing posts at once.
- A shortcode states **only what it overrides**. Any shortcode generator or "copy shortcode" button must output the minimal shortcode (`category` and `gpx-file` only), never the current defaults.
- **One definition per setting:** name, type, built-in default, validation, and whether it can be overridden per shortcode. The settings page, attribute parsing and validation all derive from that one definition, so a new option is added in one place.
- **Invalid overrides:** a shortcode value that fails validation falls back to the site-wide value. It never breaks the map for readers, and it is reported to editors (see "Data integrity").
- **Overridable display options:**
  - track colour and width;
  - map height;
  - default tile provider;
  - distance and height units;
  - minimum elevation-axis span (`step_min`);
  - show/hide the elevation chart, statistics and download button;
  - marker style;
  - scroll/zoom behaviour.

  Attribute names match the setting names. `color` and `width` keep their old names.
- **Style-related values** (colours, widths, heights) are also emitted as CSS custom properties on each map container, so the theme's CSS can adjust them too.
- **Old posts:** existing posts without `color`/`width` will follow the new site-wide defaults, because the old plugin's hard-coded `#00ff00`/`5` no longer applies. The built-in default colour is dark magenta `#8b008b` since 0.10.0 (product manager, 2026-12-04). Posts that set them explicitly keep their values.
- **Caching:** if the site uses a page-caching plugin, cached pages show the old settings until the cache is purged. After the settings are saved, show a reminder or trigger a purge where possible.

### Loading

- Enqueue scripts and styles **only on pages that contain the shortcode**, not on every page.
- Bundle all third-party JS and CSS inside the plugin. **No CDNs.**
- Do not ship the old plugin's `leaflet-editable-polyline.js` or its cleaner's elevation-replacement code.

### Front end

- Plain modern JavaScript with **no build step**. Keep the files readable as shipped.
- **Leaflet 1.9.x**, bundled. Leaflet 2.0 changes its API, so do not upgrade without a deliberate decision.
- GPX parsing: the Leaflet GPX add-on (BSD) or a small reader of our own using `DOMParser`. Handle tracks (`trk`), routes (`rte`) and waypoints. Ignore unknown extensions.
- **Elevation chart:** hand-rolled SVG, not a charting library. Hovering maps cursor x → distance → nearest track point → dot position on the map. Support touch as well as mouse.
- **Number formatting:** use the locale (`Intl.NumberFormat`). The old plugin forced a decimal comma.

### Map tiles

- Tile providers are a **configurable list in settings**: label, URL template, attribution, max zoom, optional API key. Switching provider must never need a code change.
- Default providers, all free with no key:
  - OpenStreetMap: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. Do not use the old `{s}.` subdomains.
  - OpenTopoMap.
  - CyclOSM.
- Optional keyed providers, such as Thunderforest OpenCycleMap: support a key field. Keys appear in page source, so remind the user to restrict them to the domain.
- Always show the provider's required attribution.
- Offer a layer switcher on each map.
- If tiles fail, the track, chart, statistics and download must still work.
- Each map also outputs a plain download link that works without JS.

### Upload and point reduction (admin)

- The browser reads the file (`FileReader` + `DOMParser`), reduces it and sends the result to the server.
- **Douglas-Peucker** reduction with two tolerances:
  - lateral deviation (default **8 m**);
  - elevation deviation (default **4 m**), so the profile keeps its shape.

  The old plugin's `gpxCleaner.js` (`reducePoints`, `DouglasPeucker`, `getLength`) is GPL and may be reused with attribution.
- Points that are kept retain their original lat/lon/ele/time unchanged.
- **Only the reduced file is stored.** No copy of the original, unreduced upload is kept (product manager, 2026-11-30). This makes the before/after preview and the post-reduction verification the safeguards against bad reduction settings, so both are mandatory before saving.
- Write the result as **GPX 1.1**, rebuilt from parsed data (coordinates, elevation, time, names). Never pass the original XML through.

## Data integrity

Very high data integrity is a requirement. **Every user input is checked for reasonableness**, meaning it is the right type, in a plausible range and in the right format. **It is also checked for consistency**: with other fields, with existing data and with the rest of the file.

### What counts as user input

- shortcode attributes;
- settings page fields, including tile providers and presets;
- uploaded GPX files and their contents;
- upload options (category, filename, tolerances, privacy zones);
- file-management actions;
- any request parameters.

GPX files already on the server are also treated as input whenever they are read.

### Principles

- **Declared rules:** every input has its rules (type, required/optional, range or allowed values, format, default) in one central definition. Validation code derives from that definition and is never written ad hoc where the input is used. This extends the single settings definition.
- **Server-side checks are authoritative.** Browser-side checks are a convenience only. Validation logic is pure and unit-tested.
- **Never store anything invalid, and never fix input silently:**
  - **Settings page:** an invalid save is rejected field by field. The previous value is kept, and the error message says what is wrong and what is acceptable.
  - **Upload:** a file with errors is rejected and nothing is written. Warnings are shown in the before/after preview and must be acknowledged before saving.
  - **Shortcodes:** invalid attributes fall back to the site-wide value for readers. Editors see a clear warning: in a notice on the post preview when logged in, and in a "shortcode check" admin page listing every problem across all posts.
- **Re-validate stored data on read.** Settings carry a schema version, with tested migrations between versions. Corrupt or out-of-range stored values fall back to defaults and raise an admin notice.
- **Atomic, verified writes:**
  - Files are written to a temporary name and checked by parsing them back.
  - Only then are they renamed into place.
  - An existing file is never overwritten without explicit confirmation.
- **Messages:** error and warning messages are specific, translatable, and name the field and the acceptable range.

### Reasonableness checks

These ranges are proposals. The product manager approves the final numbers in each feature's design note.

| Input | Check |
|---|---|
| Track colour | Hex `#rgb` or `#rrggbb` |
| Track width | Integer 1–20 px |
| Map height | 150–1200 px |
| Latitude / longitude | −90 to 90 / −180 to 180 |
| Point-reduction tolerances | Lateral 0.5–50 m, elevation 0.5–50 m |
| `step_min` | 1–1000 (in the height unit) |
| Units, provider, preset | Must be one of the defined values |
| Tile URL | `https://`, contains `{z}`, `{x}` and `{y}` |
| Tile attribution | Required, not empty |
| API key | Allowed characters and length only |
| Filename | Sanitised, `.gpx`, length limit, no path parts |
| Upload | Size limit; point-count limit |

**GPX content:**
- **Errors** (the file is blocked):
  - not well-formed GPX 1.0/1.1;
  - fewer than 2 track or route points;
  - coordinates out of range;
  - total distance of zero.
- **Warnings** (shown to the editor):
  - elevation outside −500 to 9,000 m;
  - unparseable timestamps;
  - timestamps going backwards;
  - timestamps in the future;
  - speed between consecutive points above a cycling-plausible limit (e.g. 150 km/h), which suggests a GPS glitch;
  - a gap of more than 5 km between consecutive points when either has no timestamp (timestamped pairs are judged by speed instead);
  - empty segments.

### Consistency checks

- The category exists, and the file exists in that category's folder.
- The default tile provider is in the provider list. A provider or preset that is in use (as a default or in a shortcode) can't be deleted without a warning listing where it is used.
- A preset named in a shortcode exists.
- An upload's filename doesn't collide with an existing file unless overwriting is confirmed.
- **Point reduction is verified after it runs:**
  - start and end points are unchanged;
  - every removed point lies within the tolerances of the reduced line;
  - the number of points has not increased;
  - the difference in total distance and elevation gain is reported to the editor, with a warning above an approved threshold (e.g. 2 % distance).
- Statistics agree with the track: the duration matches the timestamps, and elevation gain and loss are consistent with the start and end elevations.

### Testing data integrity

Every rule has tests for:

- valid values;
- each boundary;
- values just outside each boundary;
- wrong type;
- empty and missing values;
- hostile values (HTML, script, path traversal, huge values).

Parsing and point reduction also get **property-based tests** (`fast-check` in Vitest) for these invariants:

- the output is valid GPX;
- start and end points are preserved;
- the tolerances hold;
- reducing a file twice gives the same result as reducing it once.

## Security

Security is a requirement. The guiding rule: **every coding and technical decision should reduce exposure to unauthorised access.**
- When options differ in attack surface, choose the smaller one, unless the product manager decides otherwise.
- Record the security effect of each significant choice in `docs/decisions.md`.
- Keep a short threat model in `docs/security.md`: assets, entry points, who can reach each one, and the mitigations.

### Users, roles and permissions: WordPress core only

- **Authentication, users, roles and sessions come entirely from WordPress core.** The plugin does not add:
  - its own logins;
  - its own user tables;
  - its own roles;
  - its own cookies or tokens;
  - any way to bypass core authentication.
- **Check capabilities, never role names.** The old plugin checked for `'administrator'`/`'editor'`, which is not allowed here.
- **Capability for each action** (approved by the product manager on 2026-11-30):

| Action | Capability | Who has it by default |
|---|---|---|
| Change plugin settings, tile providers, presets | `manage_options` | Administrators |
| Upload, rename, move, delete GPX files | `edit_others_posts` | Editors, Administrators |
| Shortcode check page and editor warnings | `edit_others_posts` (warnings on a post: `edit_post` for that post) | Editors, Administrators |
| View maps | none | Everyone |

- **Least privilege:** each action checks the narrowest capability, inside the handler itself. Hiding a menu item is not access control.

### Smallest possible attack surface

- **No public endpoints:**
  - no `wp_ajax_nopriv_*` handlers;
  - no REST routes reachable without login;
  - every REST route has a real `permission_callback`, never `__return_true`.
- **Public pages are read-only.** The shortcode output and static GPX files are all visitors can reach.
  - Public pages do not read or act on `$_GET`, `$_POST` or cookies.
  - If list mode is kept, file selection happens in the browser.
- **Every state-changing request:**
  - is POST only;
  - comes from a logged-in user;
  - passes a capability check;
  - passes a nonce check;
  - passes full validation (see "Data integrity").

  It fails closed: any failed check means nothing changes and a generic error is returned.
- **No outbound requests from the server.** Map tiles load in the visitor's browser. The server never fetches URLs, so there are no remote downloads or remote elevation lookups.
- **No dangerous constructs:**
  - no `eval`;
  - no dynamic `include` of variable paths;
  - no `unserialize` of untrusted data (use JSON);
  - no shell execution;
  - no `extract`;
  - no variable-variables.
- **Direct file access:** every PHP file begins with an `ABSPATH` guard. Plugin directories contain an empty `index.php`.
- **CSP-friendly front end:**
  - no inline event handlers (the old plugin used `onclick=`);
  - no `eval` or `new Function`;
  - no inline script other than JSON data blocks (`type="application/json"`).

### Files on the server

- **Writes:**
  - Writes are confined to the plugin's uploads folder.
  - Every path is resolved and checked to lie inside that folder before use.
  - The plugin writes nothing anywhere else, including its own folder.
- **The GPX folder's `.htaccess`** (the live host runs Apache):
  - blocks script execution;
  - disables directory listing;
  - forces download (`Content-Disposition: attachment`) with the correct content type;
  - allows only `.gpx` files to be served.

  The plugin checks on the settings page that these protections are working, and warns if they are not.
- **Uploaded content is never served as uploaded.** Files are rebuilt from parsed data (see "Upload and point reduction").
- **Server-side XML parsing:** no network access and no external entities (`LIBXML_NONET`, no DTD loading).
- **Uninstall** (approved by the product manager on 2026-11-30):
  - Uninstalling removes only the plugin's own settings.
  - **GPX files and the `uploads/gpx/` folder are never deleted.**
  - Deactivation changes no data.

### Output and data handling

- **Escape late**, at the point of output, with the right function (`esc_html`, `esc_attr`, `esc_url`, `wp_json_encode`).
- **Text from GPX files is untrusted.** In JS it is inserted with `textContent` or as safe DOM nodes, never `innerHTML`. This includes Leaflet popups and tooltips.
- **Storage:** the plugin uses only the Options API, with no custom database tables. Any query it ever needs uses `$wpdb->prepare`.
- **Errors:**
  - Visitors never see paths, stack traces or internal details.
  - Diagnostic detail goes only to users with the right capability, or to the PHP error log when `WP_DEBUG` is on.
- **Secrets:**
  - Tile API keys are output only on pages that use that provider.
  - Keys are never logged and never shown in full in the admin.

### Dependencies and release

- **Few runtime dependencies:** Leaflet and possibly the Leaflet GPX add-on.
  - Each is copied in from its official release.
  - Its version and checksum are recorded in `docs/dependencies.md`.
  - Each is updated only deliberately.
- **Dev-only tools never ship.** That includes Composer dev packages, `node_modules`, tests and config. A release script builds the zip from an **allowlist** of files.
- **Audits:** `composer audit` and `npm audit` run as part of the checks.

### Security verification

- **PHPCS:** the WordPress security sniffs (escaping, nonce verification, input sanitisation) run with zero warnings, as part of PHPCS.
- **ESLint:** `eslint-plugin-no-unsanitized` blocks unsafe DOM insertion.
- **Tests for every state-changing handler** show that each of these is denied, and that nothing changes:
  - not logged in;
  - each role without the capability (subscriber, contributor, author, and editor where only administrators are allowed);
  - a missing nonce;
  - a wrong nonce;
  - an expired nonce;
  - a GET request;
  - a path-traversal attempt;
  - an oversized request.
- **End-to-end tests** confirm a logged-out visitor can't reach any admin page or handler, and that the GPX folder protections work.
- **Before each release:**
  - a security review of the changes (the `/security-review` skill);
  - WordPress.org **Plugin Check**;
  - a pass through the `docs/security.md` threat model.

## Engineering standards

These are requirements. "Zero warnings" means zero: no baselines and no blanket ignores. Any single-line suppression must carry a comment explaining why.

### General

- **Maintainable and well structured:**
  - Small, single-purpose units.
  - **Pure logic** (GPX parsing, distance and statistics, Douglas-Peucker, chart scaling, settings resolution, validation) is kept separate from **glue code** (WordPress hooks, DOM, Leaflet). This keeps the logic fully unit-testable.
- **Commented:**
  - Every class, function, method and module has a doc comment (PHPDoc or JSDoc) with types, parameters, return value and thrown errors.
  - Comments explain *why*, not *what*.
  - Each file starts with a header comment stating its purpose.
- **Reused GPL code** (from the old plugin's `gpxCleaner.js`) keeps attribution to its author in a header comment.
- **Versioning:**
  - Semantic versioning.
  - `CHANGELOG.md` in Keep a Changelog format.
  - A `README.md` covering installation, shortcodes, attributes and settings. No WordPress.org `readme.txt` is needed, because the plugin is private.
- **Internationalisation:** every user-visible string is translatable with the plugin's text domain. Browser strings are translated on the server and passed to the scripts in their JSON data blocks, because WordPress script modules can't use `wp_set_script_translations` (product manager, 2026-12-03).
- **Accessibility:** WCAG 2.2 AA for controls, text and contrast. All map controls are keyboard-operable with accessible names.

### PHP

- **Versions:**
  - **PHP ≥ 8.3.** The live host runs PHP 8.3.
  - Unit tests run on the dev machine's PHP (8.5). End-to-end tests run WordPress on PHP 8.3.
  - WordPress: require ≥ 6.8 and test on the live site's version (7.1).
- **Strict typing:**
  - `declare(strict_types=1);` in every file.
  - Full parameter, return and property types.
  - `readonly` where possible.
  - Classes are `final` unless designed for extension.
- **Structure:**
  - One root namespace with PSR-4 autoloading.
  - No global functions or variables apart from the plugin bootstrap.
  - Dependencies are passed in through constructors.
  - All WordPress hooks are registered in one place, never in constructors.
- **PHPCS:**
  - **WordPress Coding Standards 3.x** (`WordPress-Extra` + `WordPress-Docs`) and **PHPCompatibilityWP**, with zero errors and warnings.
  - The only standing exception is PSR-4 file names instead of `class-*.php`. It is configured once in `phpcs.xml.dist` and recorded in `docs/decisions.md`. Tests are also exempt from the global-prefix rule, because they define WordPress core constants.
  - The stable PHPCompatibilityWP (2.1) only knows PHP features up to 7.4. Newer PHP versions are guarded by PHPStan and by the end-to-end tests on PHP 8.3 (see "PHP version gap").
- **PHPStan** at **level max** with the WordPress extension (`szepeviktor/phpstan-wordpress`), with no baseline.
- **WordPress.org Plugin Check** passes before any release. The plugin is private, but the check still catches security and coding problems. Directory-only rules (readme format, WordPress.org listing requirements) may be ignored.

### JavaScript

- **Shipped code:**
  - **No build step.** Shipped files are the source files.
  - Modern ECMAScript, using native modules via the WordPress Script Modules API where practical.
  - Leaflet is loaded as a classic script and used through its global.
- **Type checking:**
  - Every function has JSDoc types.
  - Types are checked with TypeScript `checkJs` + `strict` (`tsc --noEmit`). This is dev-only: nothing is compiled.
- **Linting:**
  - **ESLint** (flat config, WordPress rules via `@wordpress/eslint-plugin`) and **Prettier**, with zero warnings.
  - Prettier is WordPress's fork (`wp-prettier`, installed under the name `prettier`), which adds the spaces inside parentheses the WordPress style requires. Markdown is excluded from Prettier.
  - CSS is linted with **Stylelint** (`@wordpress/stylelint-config`).
  - All CSS classes use the plugin's prefix, and values come from custom properties.

### Testing

- **Coverage targets** are enforced and the checks fail below them:
  - **JS:** ≥ 95 % lines and ≥ 90 % branches (Vitest, V8 coverage).
  - **PHP:** ≥ 95 % lines (PHPUnit with PCOV).

  Any file excluded from coverage is listed with its reason in the coverage config. Exclusions are for glue code that only end-to-end tests can reach. The standing PHP exclusions are:
  - the procedural entry files `sprocketry-routes.php` and `uninstall.php`, which PHPUnit's coverage attributes cannot target. They are still tested, and must stay a few lines long.
  - each class file's `ABSPATH` guard line, marked `// @codeCoverageIgnore`.
- **Test layers:**
  - **JS unit tests** (Vitest + jsdom). They cover:
    - parsing;
    - statistics;
    - point reduction;
    - chart maths;
    - hover-to-position mapping;
    - settings resolution;
    - per-instance isolation.
  - **PHP unit tests** (PHPUnit + Brain Monkey, with WordPress mocked). They cover:
    - settings defaults, precedence and validation;
    - shortcode parsing and rendering;
    - output escaping;
    - the upload handler's capability, nonce, filename, path, size and content checks.
  - **End-to-end tests** (Playwright against a local WordPress). They cover:
    - two or more maps on one page, with hover sync working independently on each;
    - existing shortcodes rendering unchanged;
    - site-wide settings changes and per-shortcode overrides;
    - the upload and point-reduction flow;
    - touch on the chart at phone width;
    - track, chart and statistics still working when tiles fail.
- **Fixtures:**
  - The user's real GPX files.
  - Synthetic edge cases:
    - no elevation;
    - no timestamps;
    - multiple segments;
    - routes only;
    - waypoints only;
    - a single point;
    - a very large file;
    - malformed XML;
    - names containing HTML or script.
- **Mapping to acceptance criteria:** every acceptance criterion maps to at least one named test.

### Definition of done

A change is done only when **one command** (`npm run check`, which also runs the Composer checks) passes. That command runs:

- PHPCS;
- PHPStan;
- ESLint;
- Prettier;
- Stylelint;
- `tsc`;
- the PHP and JS unit tests with coverage thresholds;
- the end-to-end tests;
- `composer audit` and `npm audit`.

The change is then demoed, and the product manager accepts it.

## Development environment

- **Dev machine:** Ubuntu 26.04 with Node 26 and npm.
  - **PHP 8.5.4 CLI** with `xml`, `dom`, `simplexml`, `mbstring`, `pcov`, `intl`, `curl` and `zip`. **Composer 2.9.5.** Both confirmed on 2026-11-30.
  - Docker is not installed.
- **PHP version gap:** the dev machine runs PHP 8.5 but the live host runs 8.3, so code must not use features newer than 8.3.
  - **Static check:** PHPStan analyses as PHP 8.3 (`phpVersion` `80300`). Composer resolves dev packages as if on PHP 8.3 (`config.platform.php`). PHPCompatibilityWP adds checks up to PHP 7.4.
  - **Runtime check:** the end-to-end tests run WordPress Playground on **PHP 8.3**, which matches the live host. They load every plugin file, so a syntax error from a newer PHP version fails them.
- **Local WordPress:** use **WordPress Playground CLI** (`@wp-playground/cli`), which runs WordPress inside Node with no Docker. Use it for manual testing, demos and the end-to-end tests. Never develop or test against the live site.
  - WordPress's own PHPUnit integration suite needs MySQL/Docker, so it is not used unless Docker is installed later. Brain Monkey unit tests plus Playwright end-to-end tests cover that ground.
- **Live host:** Apache 2.4, PHP 8.3, WordPress 7.1.
- **Git:** use Git for version history. Commit only when the user asks.

### Project layout

```
plugin/              Everything that ships, and nothing else (the release allowlist)
  sprocketry-routes.php   Bootstrap and plugin header (kept minimal)
  uninstall.php           Deletes the settings option only
  src/                    PHP classes, namespace Sprocketry\Routes (PSR-4, own autoloader)
  assets/js/              Browser ES modules; lib/ holds pure logic
  assets/css/             Styles (prefix spr-routes-)
  assets/vendor/          Third-party code copied from official releases (see docs/dependencies.md)
  languages/              Translations
tests/
  php/Unit/               PHPUnit + Brain Monkey
  js/unit/                Vitest (+ fast-check)
  e2e/                    Playwright specs, helpers and the Playground blueprint
  fixtures/uploads/gpx/   GPX library copied into each test site (.playground/<port>/gpx/): gpx-cycling-taiwan/ (the real Kenting Loop ride), e2e-tests/ (synthetic edge cases), e2e-check/ and e2e-uploads/
  fixtures/writer/        Expected output of the GPX writers (PHP and JS write identical files)
  fixtures/upload-inputs/ Files for the upload page's end-to-end tests
  php/Stubs, Support, Fixtures  Unit-test stand-ins for WordPress functions and shared helpers
  js/helpers/             Shared builders for JS unit tests (viewer and admin page markup, GPX text)
  js/unit/scripts/        Tests for the dev scripts
scripts/             Dev tooling (Node): check runner, coverage gate, Playground launcher, vendoring, release build, deployment rehearsal site (rehearsal.mjs)
docs/                decisions.md, security.md, dependencies.md, track-colour.md (default colour analysis), deployment-checklist.md, resuming.md (how to start again after a pause), features/, reviews/
vendor.json          Version and SHA-256 of each vendored runtime file (verified by npm run check)
```

Composer and npm are dev-only. The plugin has no Composer or npm runtime dependencies, and ships its own small PSR-4 autoloader.

### Commands

| Command | Purpose |
|---|---|
| `npm run check` | **Definition of done:** runs every check below in order, stopping at the first failure |
| `npm run lint:php` / `analyse:php` / `test:php` | PHPCS / PHPStan / PHPUnit with the 95 % coverage gate |
| `npm run lint:js` / `format:check` / `lint:css` / `typecheck` | ESLint / Prettier / Stylelint / TypeScript |
| `npm run test:js` | Vitest with coverage thresholds |
| `npm run test:e2e` | Playwright; starts Playground on port 9411 itself |
| `npm run audit` | `composer audit` and `npm audit` |
| `npm run vendor:verify` | Checks vendored files against `vendor.json`. `node scripts/vendor.mjs update` re-copies them, for deliberate updates only. |
| `npm run wp` | Local WordPress for demos at http://127.0.0.1:9400, with the test posts from `tests/e2e/blueprint.json` (open `/?name=<slug>`). Admin login: Playground's built-in account. Allow about 30 s for the test posts to be created. |
| `npm run build` | Builds `dist/sprocketry-routes-<version>.zip` from `plugin/` |
| `npm run format` / `composer lint:fix` | Auto-format JS/CSS/JSON / auto-fix PHPCS issues |

The first run of the end-to-end tests needs Playwright's Chromium (`npx playwright install chromium`).

### Testing conventions (learned while building 0.2.0)

- **PHP unit tests:**
  - Declare the class under test with `#[CoversClass]` and every collaborator they run with `#[UsesClass]`. Otherwise strict coverage metadata marks the test risky and discards its coverage.
  - Use `TestCase::at()` / `array_at()` for checked array access under PHPStan.
- **JavaScript:** keep logic in `plugin/assets/js/lib/` (pure, unit-tested). Viewer DOM code is unit-tested with jsdom. Only the Leaflet glue (`viewer/map.js`, `admin/preview-map.js`) and the module entry points (`viewer/index.js`, `admin/index.js`, `admin/settings-index.js`, `admin/check-index.js`) are left to the end-to-end tests.
- **End-to-end tests:**
  - Import `test` from `tests/e2e/helpers/fixtures.js`, which answers all tile requests with a blank image.
  - Open posts with `openPost( page, slug )`.
  - New test posts and GPX fixtures go in `tests/e2e/blueprint.json` and `tests/fixtures/uploads/gpx/`. Keep `long-post` the last post the blueprint creates, because Playwright waits for it before starting.
  - Phone-only tests go in `tests/e2e/touch.spec.js`, which runs on the Pixel 7 project and sends real touches through CDP.
- **Compatibility:** `tests/js/unit/compat/kenting.test.js` pins the figures GPX Viewer showed for the real ride. Never change them to make a test pass.
- **Files the test site writes:**
  - Each test or demo server works on its own copy of `tests/fixtures/uploads/gpx/` in `.playground/<port>/gpx/` (`scripts/playground.mjs`), so uploads never touch the committed fixtures. `npm run check` fails if the end-to-end tests change any fixture.
  - Read saved files through the site over HTTP (`libraryFile()` in `tests/e2e/upload.spec.js`), never from `.playground/`.
  - The test site may also keep files between runs, so tests must cope with files left by earlier runs (e.g. confirm a replacement if one appears).
  - **Playground's request workers each keep their own view of the mounted library.** A worker that has listed a file can still see it after another worker moved it. Plugin code decides whether a name exists from a fresh folder listing (`TrackStore::name_taken`), never from `file_exists()`. Asked for a file that was just removed, Playground answers with an error instead of 404, so tests check "not served" (`not.toBe( 200 )`) and ask only after the last step that needs the file. Running Playground with `--workers=1` avoids the stale view but makes pages too slow for the tests.
  - Playground ignores `.htaccess`, so the GPX folder's protections (403 for anything not ending in `.gpx`) can only be checked on the live Apache host.
  - **After a GPX Files page load, wait for its script** before clicking: `ready( page )` in `tests/e2e/files.spec.js` waits until the protection status leaves "Checking…".
- **Test users:** `test-editor`, `test-author`, `test-contributor` and `test-subscriber`, created by the blueprint with the same throwaway password as the Playground administrator. Use `logIn( page, TEST_USERS.editor )`.
- **Git remote:** `origin` is the public GitHub repository <https://github.com/digital21c/sprocketry-routes> (since 2026-12-04). Everything committed is public, so never commit secrets, real API keys or private GPX tracks (a ride that starts or ends at home). Push only when the user asks. Earlier releases had no remote and were reviewed by hand instead of with the `/security-review` skill.
- **Avoid `pkill -f` patterns that appear in your own command line.** They kill the shell running the command. Stop servers by port (`fuser -k <port>/tcp`) instead.
- **Licence:** **GPL v2 or later**. Leaflet and the Leaflet GPX add-on are BSD.
- **Old plugin source for reference:** `https://downloads.wordpress.org/plugin/gpx-viewer.2.3.2.zip`. Extract it outside the repo, and treat it as reference only.

## Open decisions (product manager)

- Final thresholds for the reasonableness checks. These are approved per feature in its design note.

Decided items move to `docs/decisions.md`.

### Known bugs in the old plugin (do not reproduce)

- `isset($atts['edit'])` meant `'edit' => false` still enabled edit mode on public maps.
- The decimal comma was forced in distance output.
- All scripts loaded on every page.
- Leaflet 1.6 was bundled.
- The old version 2.0.1 had an upload endpoint with no nonce, no capability check and path traversal.

## Feature backlog (for later consideration)

The user asked for all of these to be considered at implementation time. Their favourite is the **Trip overview map**. Rough effort is in brackets.

**Map**
- **Trip overview map:** all GPX files in a category on one map, one colour per track, with the list of tracks beside it. Clicking a track highlights it and shows its elevation chart, and links to that day's post. It is shown by `[gpx-view category="…"]` with no file (see "List mode"). Deferred on 2026-11-30; **scheduled on 2026-12-03** after file management and drag-to-zoom (see the roadmap in "Status"). [moderate, 1–2 days]
- ~~Scroll-friendly maps: Ctrl+scroll to zoom, two-finger pan on touch.~~ (built in 0.2.0)
- Lazy-initialise maps when scrolled into view (deferred, long term, 2026-12-04). [small]
- ~~Kilometre markers and direction arrows along the track.~~ (built in 0.7.0)
- Geotagged photo markers from the post's images (EXIF GPS). [moderate–large]

**Elevation chart**
- ~~Hover readout: distance, elevation, gradient.~~ (built in 0.2.0; gradient added in 0.7.0)
- ~~Gradient colouring on the chart, and optionally on the track.~~ (built in 0.7.0)
- ~~Two-way hover: hovering the track moves the chart marker.~~ (built in 0.7.0)
- ~~Drag to zoom into a section of the chart and map.~~ (built in 0.9.0)
- Automatic climb list: length, gain, average gradient. [moderate]

**Statistics**
- Moving time and average moving speed. [small]
- ~~Reader-selectable km/miles.~~ (built in 0.7.0)
- Optional sensor data (heart rate, cadence, power, temperature), off by default for privacy. [moderate]

**Upload page**
- Privacy trimming: cut the track within a set radius of chosen places, such as home. [small–moderate]
- ~~Optional removal of timestamps.~~ (built in 0.6.0)
- ~~Before/after preview of reduction, with point counts and file sizes.~~ (built in 0.3.0)
- Merge several GPX files into one (no point editing). [small–moderate]
- File management: rename, delete, move between categories (the copy-shortcode button was built in 0.3.0). [small]

**Settings**
- ~~Named style presets defined on the settings page (e.g. `preset="trip"`).~~ (built in 0.4.0)

**Later**
- Block editor block (needs React and a build step).
- Static map image fallback for RSS and email.
- ~~Keyboard access and a text summary for the chart.~~ (keyboard access built in 0.2.0, text summary in 0.7.0)

**Suggested first version** (historical; the roadmap in "Status" now sets the order):
- core scope;
- scroll-friendly and lazy-loaded maps;
- hover readout and gradient colouring;
- privacy trimming and timestamp removal;
- before/after preview.

The Trip overview map is scheduled after file management and drag-to-zoom (2026-12-03).

**Estimates** (revised for the test-coverage, standards and data-integrity requirements):
- tooling and project setup: about 1 day;
- core: about 6–8 days;
- shortlist: about 3–4 days more;
- Trip overview map: about 2 days more.
