# Code review, December 2026

**Plan:** `docs/features/code-review.md` (approved 2026-12-03)
**Code reviewed:** 0.7.0, commit `eca84f8`
**Started:** 2026-12-03
**Fixes go into:** 0.7.1
**Status:** complete and **accepted** by the product manager on 2026-12-03, with 0.7.1. Every finding is fixed in 0.7.1, or accepted by the product manager (CR-21); fixes passed the full check (see section 5). Product-manager decisions are pending on the items marked **PM** in the "Decides" column.

## 1. Summary

**What was reviewed:**

- every file in `plugin/`: 50 PHP classes, the bootstrap and uninstall files, 28 JavaScript modules and 2 style sheets;
- the documentation: `README.md`, `CHANGELOG.md`, `CLAUDE.md`, and everything in `docs/`;
- a lighter pass over `tests/` and `scripts/`.

Leaflet 1.9.4 was checked by checksum only (`npm run vendor:verify` passes).

**Method** (plan, section 4):

1. **Automated checks:**
   - `npm run check` passed on `eca84f8`: all 11 steps, 75 end-to-end tests.
   - **WordPress.org Plugin Check** (all categories, errors and warnings, AI analysis off) ran in a local test site on WordPress 7.1 and PHP 8.3.
   - The `/security-review` skill reviews changes against a branch, so it runs on the 0.7.1 fixes rather than on unchanged code.
2. **The engineer's line-by-line reading** of every file in `plugin/`.
3. **An independent second pass** by four reviewers starting without context: PHP security and integrity; PHP comments and standards; JavaScript and CSS; documentation, tests and scripts.
   - Every finding they reported was checked against the code before it was listed here.
   - Two were confirmed with probes: CR-01 by a node script, CR-14 by unpacking the zip and comparing it with `plugin/`.
   - Where reviewers disagreed on a severity, the plan's scale decides. CR-02 is Medium, not High, because the only person who can set the label is an administrator, who on this site can already publish scripts.

**Findings by area and severity:**

| Area | Critical | High | Medium | Low | Info |
|---|---|---|---|---|---|
| A. Comments and documentation | 0 | 0 | 0 | 4 | 0 |
| B. Coding standards | 0 | 0 | 10 | 7 | 0 |
| C. Security, access and integrity | 0 | 1 | 5 | 12 | 3 |
| **Total** | **0** | **1** | **15** | **23** | **3** |

**Still open:** none. Of the 39 findings that needed a change (CR-01 to CR-39; the 3 Info items need none):

- 38 are fixed in 0.7.1;
- 1 (CR-21) was accepted by the product manager and documented;
- the 8 that needed a decision were decided on 2026-12-03 (section 3).

**Security in short:** no Critical findings. The core protections all held up under both passes:

- capability checks inside every handler and page;
- POST only, a nonce for every state change, and failing closed;
- escaping at output;
- paths confined to `uploads/gpx/`;
- atomic, verified writes;
- no public endpoints;
- no dangerous constructs.

The weak spots are at the edges:

- an HTML insertion inside Leaflet (CR-02);
- two places where the browser and server rules disagree (CR-03, CR-28);
- an integrity hole in point reduction (CR-01).

## 2. Findings

Severity follows the plan's scale (Critical, High, Medium, Low, Info). In the "Decides" column, **Eng** means the engineer fixes it without asking, because it changes no behaviour, wording, interface or stored data. **PM** means it waits for the product manager (section 3).

### High

| Id | Area | Where | What is wrong | Fix | Decides | Status |
|---|---|---|---|---|---|---|
| CR-01 | C | `assets/js/lib/reduce.js` `deviationScore`, `verifyReduction` | When either end of a chord has no elevation, the elevation tolerance is ignored. A 501-point road over a 120 m hill whose first point has no `<ele>` reduces to 2 points: the gain falls from 119 m to 0 m, yet the mandatory "within tolerance" check reports **passed**, because the verification uses the same function. Only the reduced file is stored. The −100 % gain warning, which must be acknowledged, is the only safeguard left. | A point with an elevation is always kept when a chord end has none, so the profile survives. Verification gets an independent elevation measure. Failing test first, plus a property test. | Eng | **Fixed** (2026-12-03): a point with an elevation is never dropped when a chord end has none, and the verification checks this separately. Three new tests; the probe hill now keeps 10 points. The independent property test is part of CR-16. |

### Medium

| Id | Area | Where | What is wrong | Fix | Decides | Status |
|---|---|---|---|---|---|---|
| CR-02 | C | `assets/js/viewer/map.js` layer switcher; `Settings/FieldRules.php` label rule | Leaflet 1.9.4 inserts each layer name with `innerHTML` (confirmed in the vendored file). Provider labels are administrator text that may contain `<`, `>` and `&`. A label with markup would run on every public map page. On a single site this needs administrator rights, and administrators can already publish scripts, so no one gains new rights. It still breaks the "never innerHTML for untrusted text" rule, and a label such as `Topo <beta>` displays wrongly. | Escape the label before Leaflet sees it; a unit test with a hostile label. | Eng | **Fixed** in 0.7.1. |
| CR-03 | C | `assets/js/lib/gpx.js` `readTime`; `Upload/TrackPayloadReader.php` `time` | The browser and server rules for times disagree. The browser accepts impossible dates and rolls them over (30 February becomes 1 March; `T24:00` becomes the next day); the server rejects them. A time with no time zone is read in the reader's local time, so the "in the future" check shifts by their offset. The effects: a silent wrong duration in the viewer, and an upload that passes the preview but is refused on save when timestamps are kept. | The browser rejects impossible dates, so they become "unparseable timestamp" warnings and are dropped on save, as the rules already say. A time with no zone is read as UTC. | Eng | **Fixed** in 0.7.1. |
| CR-04 | C | `assets/js/lib/checks.js` | Two points with the same time skip both the speed check and the 5 km gap check, so a 111 km GPS jump with a repeated timestamp gives no warning. | Apply the 5 km gap rule when the time difference is zero. | **PM**: adds a warning | **Fixed** in 0.7.1. |
| CR-05 | C | `assets/js/admin/upload-page.js` (`file.text()`) | A GPX file in ISO-8859-1 or Windows-1252 is read as UTF-8, so accented names become "�" and are saved that way with no warning. Waypoint names are not shown in the preview, so the editor cannot see it. | Read the declared encoding and decode it strictly. Refuse a file whose bytes don't match, with a message. | **PM**: new message | **Fixed** in 0.7.1. |
| CR-06 | C | `Admin/ShortcodeCheck.php` `unused_files` | Files linked by a list-mode post (`[gpx-view category="…"]`) are listed as "unused", although readers can download them from that post. This contradicts shortcode check criterion 13, and it would become risky once file management can delete files. | Count list-mode files as used. Failing test first. | Eng (matches the approved criterion) | **Fixed** in 0.7.1. |
| CR-07 | B | `viewer/map.js`, `admin/upload-page.js`, `viewer/index.js` | Five number and date formats are created without the locale fallback `lib/format.js` already has. A real WordPress locale such as `pt_PT_ao90` makes `Intl` throw: the map stops after drawing the track, the error goes unhandled, and the upload preview fails. | Use the shared fallback everywhere; catch start-up errors in `viewer/index.js`. | Eng | **Fixed** in 0.7.1. |
| CR-08 | B | `Gpx/Library.php`, `Upload/NameRules.php`, `Upload/UploadService.php`, `Settings/FieldRules.php`, `Admin/SettingsForms.php`, `Admin/GpxFilesPage.php`, `Rendering/Strings.php`, `assets/js/lib/reduce.js`, `admin/upload-page.js` | Validation rules and limits are written in several places instead of one definition:<br>• the file-name and category-slug patterns exist twice each, and differ;<br>• the tolerance range 0.5–50 m appears in five places;<br>• the defaults "8 m / 4 m" are written into a sentence;<br>• the provider and preset field limits are literals;<br>• the upload page's tolerance inputs use `step="0.5"` while the server allows two decimals. | One constant per limit, with messages, form attributes and the browser config built from it. | Eng | **Fixed** in 0.7.1. |
| CR-09 | B | `Settings/Setting.php` and its users | The setting definition is not the only definition. Each setting's label, value labels and browser name are kept in hand-written lists in three other classes, so a new option needs four or five edits; an unlisted one silently shows its raw key. | Move the label, value labels and browser name onto `Setting`. | Eng | **Fixed** in 0.7.1. |
| CR-10 | B | `Rendering/ViewerRenderer.php`, `viewer/viewer.js`, both style sheets | Two CLAUDE.md rules are broken:<br>• **Track values:** the track colour and width should be CSS custom properties on each map. Only the map height is; the colour is set by script, and the width not at all.<br>• **Written-in values:** about 33 colours and a few sizes are written directly instead of coming from custom properties. | Emit `--spr-routes-track-color` and `--spr-routes-track-width` from the server. Move the written-in values into tokens with the same values, so nothing changes on screen. | Eng (adds two theme-facing properties, as CLAUDE.md already requires) | **Fixed** in 0.7.1. |
| CR-11 | B | `Admin/GpxFilesPage.php`, `admin/upload-page.js` | The tolerance error message is not linked to its inputs, so screen readers never announce it. | Give it an id and reference it with `aria-describedby`. | Eng | **Fixed** in 0.7.1. |
| CR-12 | B | `viewer/map.js` units button | WCAG 2.5.3 (Label in Name): the visible text is "km / mi" but the accessible name is "Show distances in miles and feet", so speech input can't reach the button by what it shows. | Make the name start with the visible text, e.g. "km / mi: show distances in miles and feet". | **PM**: wording | **Fixed** in 0.7.1. |
| CR-13 | B | `lib/gpx.js`, `lib/config.js`, `viewer/viewer.js`, `admin/check-page.js`, `lib/upload-model.js` | The reasons shown to editors ("point 12 has missing or out-of-range coordinates", "the file could not be downloaded") are English written in the script, not translatable strings. | Pass translated reasons from the server, keyed by error code. The English wording stays the same. | Eng | **Fixed** in 0.7.1. |
| CR-14 | B | `dist/sprocketry-routes-0.7.0.zip`; `scripts/build-release.mjs` | The 0.7.0 zip was built before the last two fixes: the old band rule and the olive gentle-climb colour. Installing it would ship code that doesn't match 0.7.0. The build script copies whatever is in the working tree and doesn't check that it is committed or that the vendored files match. | Rebuild. The build refuses uncommitted changes under `plugin/` and runs the vendor check first. | Eng | **Fixed** in 0.7.1. |
| CR-15 | B | `tests/php/Unit/Admin/SettingsHandlerTest.php`, `tests/e2e/settings.spec.js`, `tests/e2e/upload.spec.js` | The security tests CLAUDE.md requires are incomplete:<br>• **Settings handler:** no author, contributor or subscriber cases; no real expired nonce; no oversized request; no hostile key.<br>• **Upload endpoint:** no contributor or subscriber cases; no expired nonce.<br>• **Handler size limit:** the settings handler has none of its own. | Add the missing cases. Give the settings handler a request size limit. | Eng | **Fixed** in 0.7.1. |
| CR-16 | B | `tests/js/unit/lib/` | Two property-based tests CLAUDE.md requires are missing or weak:<br>• **"The output is valid GPX":** there is no property test for it.<br>• **"Tolerances hold":** the property test checks this with the code's own verification, so a shared bug (as in CR-01) passes. | Add a write-then-parse round-trip property, and an independent tolerance measure. | Eng | **Fixed** in 0.7.1. |

### Low

| Id | Area | Where | What is wrong | Fix | Decides | Status |
|---|---|---|---|---|---|---|
| CR-17 | C | `Upload/TrackStore.php` `save` | **Overwrite race:** the "file exists" check and the rename are separate steps. Two uploads of the same new name at the same moment, both unconfirmed, can let the second replace the first. | When replacing was not confirmed, publish with an atomic step that fails if the file exists. | Eng | **Fixed** in 0.7.1. |
| CR-18 | C | `Rest/UploadController.php`, `Upload/TrackStore.php` | **Memory near the upload limits:** a 200,000-point upload needs about 200 MB of PHP memory plus the XML parser's own. On a host with a lower `memory_limit`, the save fails with a raw error and can leave a hidden temporary file behind. The 32 MB body check runs only after WordPress has already read the body. | Verify the written file with a streaming reader. Remove leftover temporary files older than an hour when the GPX Files page opens. Correct `docs/security.md`. The 200,000-point limit stays. | Eng | **Fixed** in 0.7.1. |
| CR-19 | C | `Settings/Store.php` `providers` | A damaged "enabled" flag on a built-in provider is quietly treated as "enabled", with no administrator notice. Every other damaged value raises one. | Raise the notice. | Eng | **Fixed** in 0.7.1. |
| CR-20 | C | `Upload/NameRules.php` | File names are limited to 200 characters, not bytes. A long name in a non-Latin script can exceed the filesystem's 255-byte limit; the save then fails with the generic "could not be saved". | Also limit names to 255 bytes, with its own message. | **PM**: new message | **Fixed** in 0.7.1. |
| CR-21 | C | `Shortcode/MapInspector.php` list mode | Anyone who can preview a draft, including contributors and authors, can list every file name in any category with `[gpx-view category="…"]`, including rides no post uses. | Accept and document it, or restrict list mode. | **PM** | **Accepted** by the product manager (2026-12-03) and documented in `docs/security.md`; list mode is replaced by the Trip overview map. |
| CR-22 | C | `assets/vendor/**`; tests | The four vendored folders have no empty `index.php`, and no test checks that every folder has one and every PHP file has its access guard. | Add the files, and a test that walks `plugin/`. | Eng | **Fixed** in 0.7.1. |
| CR-23 | C | `Tiles/Provider.php` `masked_key` | An API key of four characters or fewer is shown in full on the settings page. | Reveal at most a quarter of the key. | Eng | **Fixed** in 0.7.1. |
| CR-24 | C | `admin/upload-page.js` | The chosen file is read into memory before its size is checked. If reading fails, the error is unhandled and "Reading…" stays on screen. | Check the size first and catch read errors. | Eng | **Fixed** in 0.7.1. |
| CR-25 | C | `admin/upload-page.js` | Clicking Save within moments of changing a tolerance or the track name saves the previous calculation. That matches the preview on screen, but not the fields. | Finish any pending recalculation before saving. | Eng | **Fixed** in 0.7.1. |
| CR-26 | C | `admin/upload-page.js` | If someone else saved the same file name meanwhile, the server says it exists, but no "replace" tick box appears until the page is reloaded. | Show the replace confirmation when the server reports an existing file. | Eng | **Fixed** in 0.7.1. |
| CR-27 | C | `admin/upload-page.js` `readAdminConfig` | The admin page configuration is barely re-checked in the browser; the viewer's is checked fully. A file-list lookup also follows the prototype chain (cosmetic: the name is rejected anyway). | Check it as `lib/config.js` does; use own-property lookups. | Eng | **Fixed** in 0.7.1. |
| CR-28 | C | `lib/gpx.js` `readNumber`, `decimalText` | Numbers are read with `Number()`, so hexadecimal (`0x1A`) is accepted as 26 and saved that way. Decimals longer than the server accepts pass the preview, then fail on save. | Require the plain-decimal form GPX defines, with the server's limits. | Eng | **Fixed** in 0.7.1. |
| CR-29 | B | several | **Duplicated helpers:**<br>• the date formatter (2 copies), the JSON flags (3), the category-to-files loop (2), the tile list for the browser (2), the `uploads/gpx` path (3);<br>• the locale check (in 1 place of 3);<br>• `fetchText` (2 copies), the warning texts (2), the unit-to-metres conversion (2);<br>• the preview colours. | Shared helpers and constants. | Eng | **Fixed** in 0.7.1. |
| CR-30 | B | several | **Dead code:**<br>• `TrackStore::existing()`;<br>• the unused strings `position`, `original` and `reduced`;<br>• `fromElevationUnit` and `minimalShortcode` in the JavaScript, used only by tests;<br>• a redundant check in `SettingsEditor`. | Remove, or comment why it stays. | Eng | **Fixed** in 0.7.1. |
| CR-31 | A | several | **Comments that are wrong or out of date:**<br>• `Setting.php` says `"Yes "` is not yes;<br>• `TrackPayloadReader` claims to mirror the browser's patterns;<br>• `Library` says slugs are "already validated";<br>• `Schema.php` cites one design note;<br>• file headers in `Strings.php`, `Assets.php`, `Plugin.php` and `admin.css` describe a narrower scope;<br>• `Plugin.php` claims to be the only place hooks are added;<br>• `Provider.php` omits `{r}`;<br>• `TrackStore` omits the no-timestamps check;<br>• `reduce.js` claims an independent check;<br>• the `format.js` example output is wrong;<br>• the `playground.mjs` header is wrong;<br>• the `config.js` message mentions only `{z}`. | Correct them. | Eng | **Fixed** in 0.7.1. |
| CR-32 | A | several | **Missing doc comments:**<br>• constants with no doc comment of their own (`Assets`, `Setting`, `LookupFailure`, `SaveOutcome`, `UploadController`, `gradient.js`);<br>• `@throws` missing where an exception can pass through (6 PHP methods, 9 JavaScript functions). | Add them. | Eng | **Fixed** in 0.7.1. |
| CR-33 | A | `FieldRules.php`, `SettingsEditor.php`, `SettingsForms.php` | Strings containing `{z}`, `{x}`, `{y}` or `{apikey}` have no translator comment saying these must stay as written. | Add translator comments. | Eng | **Fixed** in 0.7.1. |
| CR-34 | B | `Resolver.php`, `Strings.php`, `Store.php`, `SettingsEditor.php`, `SettingsForms.php`, `TrackPayloadReader.php`, `GpxViewerImport.php`, `lib/format.js`, `viewer/chart.js`, `admin/*.js`, `lib/warnings.js` | **Wording and translation:**<br>• An invalid attribute says "the site-wide value is being used" when a preset's value is.<br>• "(s)" plurals.<br>• Sentences joined from fragments.<br>• Two upload messages don't state the limit (10,000 segments or waypoints).<br>• The import preview shows tolerances to 1 decimal.<br>• Unit symbols (km, mi, m, ft, KB, MB) and joining punctuation can't be translated.<br>• Two places format numbers as English. | Correct each, keeping the English meaning. | **PM**: wording | **Fixed** in 0.7.1. |
| CR-35 | B | `GpxFilesPage.php`, `SettingsForms.php`, `viewer/chart.js`, `viewer/map.js`, `admin/index.js`, CSS | **Smaller accessibility gaps:**<br>• every "Copy shortcode" button has the same name;<br>• the providers error is linked to the table, not to the controls;<br>• the chart slider has no starting `aria-valuenow`;<br>• the full-screen chart button has no pressed state;<br>• "Copied" is not announced, and a clipboard failure is silent;<br>• **(PM)** Leaflet's zoom and layer buttons keep English names;<br>• **(PM)** the units button's pressed state has 1.15:1 contrast where 3:1 is required. | Fix the non-visual ones directly (the copy buttons are described by their file's name, so their name stays the visible text, which changes to "Copied"). For the two marked PM: translate Leaflet's control names, and darken the pressed state. | Eng, with **PM** for the two visible changes | **Fixed** in 0.7.1. |
| CR-36 | A | `README.md`, `docs/decisions.md`, `docs/security.md`, `docs/features/viewer-polish.md`, `CLAUDE.md`, `vitest.config.js` | **Documents that disagree with the code or each other:**<br>• the README status line still says 0.3.0;<br>• four admin files are excluded from coverage without a recorded reason;<br>• superseded decisions are not marked as superseded;<br>• `docs/security.md` misses five things: the Application Passwords exception to the nonce, that the 32 MB limit applies only after the body is read, that the GPX Files page writes `.htaccess`, the entry points it omits, and Leaflet's HTML handling;<br>• the CLAUDE.md project layout and backlog are out of date;<br>• **(PM)** browser strings travel in JSON blocks rather than through `wp_set_script_translations`, which WordPress script modules can't use. This deviation from CLAUDE.md is not recorded. | Update the documents. Record the strings decision once the product manager approves it. | Eng, with **PM** for the CLAUDE.md change | **Fixed** in 0.7.1. |
| CR-37 | B | `tests/e2e/smoke.spec.js`; test names | **Test gaps:**<br>• The smoke test bypasses the tile-blocking fixture.<br>• Eight acceptance criteria have no test naming them: upload 26 and 27; timestamp removal 8, 9, 11 and 13; fewer warnings 7.<br>• Viewer polish criterion 16 is not marked "not applicable". | Use the fixture. Tag or add the tests. | Eng | **Fixed** in 0.7.1. |
| CR-38 | B | `scripts/vendor.mjs` | The vendor check ignores files that are not listed, and doesn't compare versions with `package.json`. | Fail on unlisted files and on a version mismatch. | Eng | **Fixed** in 0.7.1. |
| CR-39 | B | `Admin/PostSource.php` | Plugin Check reports `suppress_filters => true` as prohibited. It is already `get_posts()`'s default. | Remove the line (same behaviour). | Eng | **Fixed** in 0.7.1. |

### Info (no change needed)

| Id | Area | Observation |
|---|---|---|
| CR-40 | C | The GPX folder's `.htaccess` refuses everything that does not end in `.gpx`. A double-extension name such as `ride.php.gpx` could only run as a script on a server that maps handlers by any extension; uploads refuse such names. No change. |
| CR-41 | C | These observations need no change:<br>• Application Passwords authenticate without the REST nonce (a deliberate credential, not open to cross-site requests).<br>• The GPX Files page rewrites `.htaccess` on each visit; this is idempotent and writes only when something changed.<br>• It reads every file to count points; the cost grows with the library.<br>• The shortcode check loads every post that mentions the shortcode.<br>• Point reduction is O(n²) on pathological 200,000-point files.<br>• Tracks crossing the 180° meridian are drawn across the map.<br>• Hostile XML is handled by the browser's parser within the 20 MB limit.<br>• Two administrators can lose one update only if they save within the same millisecond.<br>• The folder `index.php` files have no access guard; they output nothing. |
| CR-42 | — | **Plugin Check rules that apply only to plugins hosted on WordPress.org**, recorded and not changed:<br>• the `Update URI` header (CLAUDE.md requires it);<br>• `load_plugin_textdomain` (a private plugin gets no language packs);<br>• the missing `readme.txt` (CLAUDE.md: not needed). |

## 3. Decisions for the product manager

**Decided on 2026-12-03: all eight recommendations accepted** (docs/decisions.md).

| Id | Question | Recommendation |
|---|---|---|
| CR-04 | Warn when two points share a time but are far apart? | Yes: the same 5 km rule as for untimed points. |
| CR-05 | GPX files in other encodings: decode them properly, and refuse files whose bytes don't match? | Yes. |
| CR-12 | Accessible name of the units button? | "km / mi: show distances in miles and feet" (and the reverse). |
| CR-20 | Limit file names to 255 bytes as well as 200 characters? | Yes, with the message "The file name is too long for the server; shorten it." |
| CR-21 | List mode lets contributors and authors list every file in a category. | Accept and document it until the Trip overview map replaces list mode, unless the blog has contributors or authors you don't fully trust. |
| CR-34 | The wording and translation corrections? | Approve as a batch; the English meaning is unchanged except the corrected preset message. |
| CR-35 | Translate Leaflet's control names, and darken the units button's pressed state to 3:1? | Yes to both. |
| CR-36 | Record that browser strings travel in JSON blocks, and change CLAUDE.md to match? | Yes: WordPress script modules can't use `wp_set_script_translations`. |

## 4. Files reviewed

Each cell gives the result for checklists A (comments and docs), B (standards) and C (security and integrity): "OK" or the finding ids.

### PHP (`plugin/`)

| File | A | B | C |
|---|---|---|---|
| `sprocketry-routes.php` | OK | OK | CR-42 |
| `uninstall.php` | OK | OK | OK |
| all 17 `index.php` | OK | OK | CR-41 |
| `src/Plugin.php` | CR-31 | CR-29 | CR-42 |
| `src/Autoloader.php` | OK | OK | OK |
| `src/Assets.php` | CR-31, CR-32 | OK | OK |
| `src/Admin/ClashNotice.php` | OK | OK | OK |
| `src/Admin/Confirmation.php` | OK | OK | OK |
| `src/Admin/EditOutcome.php` | OK | OK | OK |
| `src/Admin/GpxFilesPage.php` | CR-32 | CR-08, CR-11, CR-29, CR-35 | CR-18, CR-41 |
| `src/Admin/PostSource.php` | OK | CR-39 | CR-41 |
| `src/Admin/SettingsEditor.php` | CR-32, CR-33 | CR-08, CR-30, CR-34 | OK |
| `src/Admin/SettingsForms.php` | CR-32, CR-33 | CR-08, CR-09, CR-34, CR-35 | OK |
| `src/Admin/SettingsHandler.php` | OK | CR-15 | OK |
| `src/Admin/SettingsPage.php` | OK | OK | OK |
| `src/Admin/SettingsResult.php` | OK | OK | OK |
| `src/Admin/ShortcodeCheck.php` | OK | OK | CR-06 |
| `src/Admin/ShortcodeCheckPage.php` | OK | CR-29 | OK |
| `src/Admin/UsageScanner.php` | OK | OK | OK |
| `src/Gpx/Geo.php` | OK | OK | OK |
| `src/Gpx/GpxFile.php` | OK | OK | OK |
| `src/Gpx/GpxWriter.php` | OK | OK | OK |
| `src/Gpx/Library.php` | CR-31 | CR-08, CR-29 | CR-21, CR-41 |
| `src/Gpx/LookupFailure.php` | CR-32 | CR-30 | OK |
| `src/Protection/HtaccessProtection.php` | OK | CR-29 | CR-40 |
| `src/Rendering/Strings.php` | CR-31 | CR-08, CR-30, CR-34 | OK |
| `src/Rendering/ViewerRenderer.php` | CR-32 | CR-09, CR-10, CR-29 | OK |
| `src/Rest/UploadController.php` | CR-32 | CR-29 | CR-18, CR-41 |
| `src/Settings/FieldRules.php` | CR-32, CR-33 | CR-08 | CR-02 |
| `src/Settings/GpxViewerImport.php` | OK | CR-08, CR-09, CR-34 | OK |
| `src/Settings/ImportItem.php` | OK | OK | OK |
| `src/Settings/ImportPlan.php` | OK | OK | OK |
| `src/Settings/Preset.php` | OK | OK | OK |
| `src/Settings/Problem.php` | OK | OK | OK |
| `src/Settings/Resolved.php` | OK | OK | OK |
| `src/Settings/Resolver.php` | OK | CR-34 | OK |
| `src/Settings/Schema.php` | CR-31 | CR-09 | OK |
| `src/Settings/Setting.php` | CR-31, CR-32 | CR-09 | OK |
| `src/Settings/SiteSettings.php` | CR-32 | CR-08 | OK |
| `src/Settings/Store.php` | OK | CR-08, CR-34 | CR-19 |
| `src/Shortcode/GpxViewShortcode.php` | OK | CR-29 | OK |
| `src/Shortcode/Inspection.php` | OK | OK | OK |
| `src/Shortcode/MapInspector.php` | OK | OK | CR-21 |
| `src/Shortcode/ShortcodeParser.php` | OK | OK | OK |
| `src/Tiles/Provider.php` | CR-31 | OK | CR-23 |
| `src/Tiles/Providers.php` | OK | OK | OK |
| `src/Upload/NameRules.php` | OK | CR-08 | CR-20 |
| `src/Upload/SaveOutcome.php` | CR-32 | OK | OK |
| `src/Upload/TrackData.php` | OK | OK | OK |
| `src/Upload/TrackPayloadReader.php` | CR-31, CR-32 | CR-34 | CR-03, CR-18 |
| `src/Upload/TrackStore.php` | CR-31 | CR-29, CR-30 | CR-17, CR-18 |
| `src/Upload/UploadResult.php` | OK | OK | OK |
| `src/Upload/UploadService.php` | OK | CR-08 | OK |

### JavaScript and CSS (`plugin/assets/`)

| File | A | B | C |
|---|---|---|---|
| `js/lib/checks.js` | OK | OK | CR-04 |
| `js/lib/chart-scale.js` | OK | OK | OK |
| `js/lib/config.js` | CR-31, CR-32 | CR-13 | OK |
| `js/lib/file-check.js` | OK | OK | OK |
| `js/lib/format.js` | CR-31 | CR-07, CR-30, CR-34 | OK |
| `js/lib/geo.js` | OK | OK | OK |
| `js/lib/gpx.js` | CR-32 | CR-13 | CR-03, CR-28, CR-41 |
| `js/lib/gpx-write.js` | OK | OK | OK |
| `js/lib/gradient.js` | CR-32 | OK | OK |
| `js/lib/names.js` | OK | CR-30 | OK |
| `js/lib/profile.js` | OK | OK | OK |
| `js/lib/protection.js` | OK | OK | OK |
| `js/lib/reduce.js` | CR-31 | CR-08, CR-29 | CR-01, CR-41 |
| `js/lib/summary.js` | OK | OK | OK |
| `js/lib/track-marks.js` | OK | OK | CR-41 |
| `js/lib/upload-model.js` | OK | CR-13 | CR-01 |
| `js/lib/warnings.js` | OK | CR-34 | OK |
| `js/viewer/index.js` | OK | CR-07 | OK |
| `js/viewer/viewer.js` | OK | CR-10, CR-13, CR-29 | OK |
| `js/viewer/chart.js` | OK | CR-34, CR-35 | OK |
| `js/viewer/map.js` | CR-32 | CR-07, CR-12, CR-29, CR-35 | CR-02 |
| `js/admin/index.js` | OK | CR-35 | OK |
| `js/admin/upload-page.js` | CR-32 | CR-07, CR-08, CR-11, CR-29, CR-34 | CR-05, CR-24, CR-25, CR-26, CR-27 |
| `js/admin/preview-map.js` | OK | CR-10, CR-29 | OK |
| `js/admin/check-page.js` | OK | CR-13, CR-29, CR-34 | OK |
| `js/admin/check-index.js` | OK | OK | OK |
| `js/admin/settings-page.js` | OK | OK | OK |
| `js/admin/settings-index.js` | OK | OK | OK |
| `css/sprocketry-routes.css` | OK | CR-10, CR-35 | — |
| `css/admin.css` | CR-31 | CR-10 | — |
| `vendor/leaflet/` (third party) | — | — | Checksums OK; CR-22 |

### Documentation, tests and scripts

| Item | Result |
|---|---|
| `README.md` | CR-36 (the attribute table matches the code exactly) |
| `CHANGELOG.md` | OK |
| `CLAUDE.md` | CR-36 |
| `docs/decisions.md` | CR-36 |
| `docs/security.md` | CR-36 (every hook, route, menu and capability matches the code) |
| `docs/dependencies.md`, `vendor.json` | OK (checksums verified) |
| `docs/features/*.md` | CR-36, CR-37 |
| Version numbers (plugin header, `Plugin::VERSION`, `package.json`, changelog) | OK: all 0.7.0 |
| `tests/php/Unit/` | CR-15 |
| `tests/js/unit/` | CR-16 |
| `tests/e2e/` | CR-15, CR-37 |
| `scripts/check.mjs`, `check-php-coverage.mjs`, `fixture-guard.mjs` | OK |
| `scripts/build-release.mjs` | CR-14 |
| `scripts/vendor.mjs` | CR-38 |
| `scripts/playground.mjs` | CR-31 |
| `dist/sprocketry-routes-0.7.0.zip` | CR-14 |

## 5. Fixes and re-check

All fixes are in 0.7.1 (`CHANGELOG.md`). Bug fixes started with a failing test (CR-01, CR-02, CR-03, CR-04, CR-05, CR-06, CR-07, CR-17, CR-18, CR-20, CR-23, CR-24, CR-25, CR-26, CR-27). Engineering decisions taken while fixing are in `docs/decisions.md`.

Notes on particular fixes:

- **CR-01:** the independent property test added for CR-16 measures tolerances with great-circle distance and bearings, and was confirmed to catch the original fault when it was temporarily restored. Two points under a millimetre apart count as one place, where the profile simply steps.
- **CR-13:** the reasons for an unreadable viewer configuration stay in English, because they arise before the translated strings can be read.
- **CR-34:** file sizes keep "KB" and "MB" to match WordPress's own `size_format()`.
- **CR-37:** upload release criterion 27 (translatable strings and accessible names) is covered by the PHPCS internationalisation sniffs and the label and name assertions in the admin page tests, now tagged with it.

**Security review of the changes.** The `/security-review` skill compares a branch with its remote, and this repository has none, so the engineer reviewed the 0.7.1 diff by hand against checklist C. No new issues were found. The points checked:

- **Unconfirmed saves (`TrackStore::publish`):** `link()` never replaces an existing name or a symbolic link's target. The fallback `rename()` runs only when the name still doesn't exist, which re-opens the race only on filesystems without hard links.
- **Cleaning up temporary files:** stays inside the confined category folder, touches only the plugin's own random temporary names that are over an hour old, and unlinks a symbolic link rather than its target.
- **Streaming verification:** `XMLReader` reads with `LIBXML_NONET`, without loading a DTD, and fails on any DOCTYPE.
- **New output:** every new piece of output is escaped (the copy buttons' `aria-label`, the style attribute's colour and width).
- **Theme overrides:** the track's colour and width are accepted only as a hex colour and 1–20 px.
- **New request handling:** the upload page's configuration is fully re-checked, with https-only tile addresses. The settings handler refuses bodies over 128 KB, and PHP's `post_max_size` still limits requests that state no length.
- **Encoding detection:** only encoding names the browser knows are used; anything else is refused.
- **"Exists" reply:** it now gives the existing file's size and date, which only users who can already see the library list receive.

**Re-check** (plan, section 4, step 5), on 2026-12-03:

- `npm run check`: **all 11 checks pass**.
  - 455 PHP unit tests, with 98.6 % of lines covered (the minimum is 95 %).
  - 446 JavaScript unit tests, with 99.3 % of lines and 92.4 % of branches covered (the minimums are 95 % and 90 %).
  - 75 end-to-end tests.
  - The audits find no vulnerabilities.
- **WordPress.org Plugin Check** (all categories, errors and warnings): only the three directory-only items in CR-42 remain. These are the `Update URI` header, `load_plugin_textdomain` and the missing `readme.txt`. The `suppress_filters` item (CR-39) is gone.

Acceptance criteria (plan, section 7): 1–8 are met. Criterion 9, the demo, is with the product manager.
