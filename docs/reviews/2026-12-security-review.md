# Coding standards and security review, December 2026

**Plan:** `docs/features/security-review.md` (approved 2026-12-04)
**Code reviewed:** 0.10.0, commit `bf36cfc`
**Started:** 2026-12-04
**Fixes go into:** 0.10.1
**Status:** findings complete; product-manager decisions made on 2026-12-04 (section 3: all recommendations accepted except SR-13, which is rejected: nothing is compressed); fixes done and re-checked in 0.10.1. **Accepted** by the product manager on 2026-12-04, after the demo.

## 1. Summary

**What was reviewed:**

- every file in `plugin/`: 61 PHP classes, the bootstrap and uninstall files, 23 `index.php` files, 36 JavaScript modules and 2 style sheets, read against the four concerns (R reliability, U unauthorised access, I data integrity, V site availability) and the coding standards the tools don't check (S);
- the release build (`scripts/build-release.mjs`), the vendor check (`scripts/vendor.mjs`, `vendor.json`) and the 0.10.0 zip;
- the tests, where they could hide a gap (for example a security test that cannot fail);
- every commit in the public repository's history.

The changes since the December review (`026114f`, 0.7.1, to `bf36cfc`, 0.10.0: 41 files, about 5,800 lines added) had the closest reading. Leaflet 1.9.4 was checked by checksum and against published advisories only.

**Method** (plan, section 6):

1. **Automated checks:**
   - `npm run check` on `bf36cfc`: PHPCS, PHPStan, ESLint, Prettier, Stylelint, `tsc`, the PHP and JavaScript unit tests with coverage, the audits and `vendor:verify` passed. The end-to-end tests passed (100) when re-run alone on a quiet machine. The first run was void, because the machine was overloaded at the time.
   - **WordPress.org Plugin Check** (WordPress 7.1, PHP 8.3, all categories, errors and warnings, AI analysis off): only `plugin_updater_detected` (the deliberate `Update URI: false`) and `load_plugin_textdomain`. Both are directory-only rules, so they are listed as Info (SR-73).
   - **Release zip:** the 0.10.0 zip's file list equals `git ls-files plugin`, and its content is identical to `plugin/`. The vendored files match their checksums.
   - **Repository history** (criterion 11): every commit was searched for keys, passwords, tokens and private tracks. It holds only Playground's throwaway logins and fake test keys. The only real ride is the Kenting Loop, which the product manager confirmed on 2026-12-04 contains no private information. **Criterion 11 is met.**
   - **Leaflet 1.9.4:** CVE-2025-69993 (HTML strings given to `bindPopup`) is not reachable, because the plugin passes DOM nodes to popups and markers (`viewer/map.js`). There is no patched release. Info (SR-56).
2. **Availability measurements** on a test site about five times the live blog's size (plan, section 9); see "Availability measurements" below.
3. **The engineer's line-by-line reading** of every file in scope, changed files first.
4. **An independent second pass** by five fresh reviewers inside the engineer's session, with no extra billing: PHP access and requests; PHP files, data integrity and reliability; server cost and browser load; JavaScript and CSS; PHP standards, release and dependencies.
   - Every finding they reported was checked against the code by the engineer before it was listed here. None was rejected. Where reviewers disagreed on a severity, the plan's scale decides: the HTML filter problem (SR-02) is High, not Medium, and the overview's post search (SR-12) is Medium, not Low.
   - Confirmed by probe:
     - **SR-01:** a non-breaking or zero-width space before the attribute, and a match inside another attribute's value;
     - **SR-08:** 20,000 digits take 289 ms; the fixed pattern takes 0 ms, with identical results;
     - **SR-33:** the server's name patterns accept a trailing line break;
     - **SR-10:** the path traversal test cannot fail.
   - Each reviewer's own id is given in the "Where" column (R1-…, R2-…, 3-…, 4-…, R5-…), so every second-pass finding can be traced to its `SR-` id.
5. **The `/security-review` skill** on the 0.8.0–0.10.0 changes (`026114f..bf36cfc`); results below.

### Results of the /security-review skill

Run on 2026-12-04 on the changes from `026114f` (0.7.1) to `bf36cfc` (0.10.0). **No vulnerabilities** at the skill's bar (a concrete exploit, confidence 8 of 10 or more), beyond the findings already listed. It traced these paths and found each safe:

- the file management route: capability, nonce, POST only, size limits, fixed actions;
- path traversal in rename, move, delete, restore and purge (pattern checks, folder listing, `realpath` confinement, deleted-file ids);
- no overwrite (the file is linked, never renamed over a name);
- post rewriting: the per-post `edit_post` check, and values that can't break out of the shortcode;
- escaping on the GPX Files page and the shortcode reference;
- the Trip overview names and links only published, public, unprotected posts, and inserts all text as text;
- drag to zoom: browser-only, with no request and no HTML output.

It also noted that the "Used by" list shows posts the editor can't edit; that is SR-15.

### Findings by concern and severity

| Concern | Critical | High | Medium | Low | Info |
|---|---|---|---|---|---|
| R. Reliability | 0 | 0 | 3 | 7 | 2 |
| U. Unauthorised access | 0 | 0 | 0 | 3 | 4 |
| I. Data integrity | 0 | 2 | 3 | 11 | 1 |
| V. Site availability | 0 | 0 | 3 | 4 | 6 |
| S. Coding standards | 0 | 0 | 2 | 17 | 5 |
| **Total** | **0** | **2** | **11** | **42** | **18** |

**Outcome (0.10.1):** all 55 findings that needed a change are fixed, except SR-07 (a deployment checklist step) and SR-13 (rejected by the product manager: nothing is compressed). SR-41 is partly fixed, and four fixes differ in detail from the recommendation (SR-12, SR-28, SR-31, SR-35); the "Status" column says how. The 18 Info items needed no change.

**Security and integrity in short:** no Critical findings, and nobody can do or see more than their WordPress capabilities allow. The core protections held up under both passes:

- capability checks inside every handler, page and REST route, never role names;
- no public endpoints; public pages read no request data;
- POST only, a nonce and failing closed for every state change;
- escaping at output, and GPX and post text inserted only as text;
- paths confined to `uploads/gpx/`, with no overwrite without confirmation;
- the Trip overview names and links only posts any visitor can read;
- no dangerous constructs, no outbound requests, no secrets in the history.

The weak spots are all in **file management (0.8.0)**, the first code that edits posts:

- a rename or move can leave a post's map broken while reporting success (SR-01);
- under WordPress's HTML filter, it can strip a post's embeds for good (SR-02);
- undo steps are not checked, and an interrupted action leaves no record (SR-03, SR-04);
- a post open in the editor can undo the change (SR-05).

Two December fixes turned out incomplete: CR-09, one definition per setting (now SR-11), and CR-15's expired-nonce test for the upload endpoint (now part of SR-10).

**Availability in short:** at the live size every cost is small. The two that grow are the Trip overview's search of all posts on every view (SR-12) and uncompressed GPX downloads (SR-13). One hostile GPX number could freeze a reader's tab (SR-08).

### Availability measurements

Test site in WordPress Playground (WordPress 7.1, PHP 8.3): 257 published posts (200 single-map ride posts, 3 overviews, 3 password-protected, the rest plain), plus 7 drafts and private posts that mention the shortcode; 200 GPX files of 1,191 points each (about 113 KB, the Kenting Loop densified five times), in categories of 75, 25 and 100 rides.

**Playground inflates absolute times:** it runs PHP as WebAssembly on SQLite, and a page with no map takes about 700 ms. The share the plugin adds, and how it grows, are the useful figures. Reviewer 3 estimates an overview view at about 10–20 ms on a normal host at the test site's size, and 3–5 ms at the live size.

| Measure | Single map | Overview, 75 rides | Overview, 100 rides |
|---|---|---|---|
| Server time added to the page (Playground) | ~15 ms | ~120 ms | ~120 ms |
| Database queries added | 4 | 13 | 13 |
| GPX files fetched / download | 1 / 0.1 MB | 75 / 8.5 MB | 100 / 11.3 MB |
| Desktop: ready / JavaScript heap / main-thread work | ~1.5 s / 5 MB / 0.2 s | ~2.6 s / 32 MB / 1.2 s | ~2.9 s / 44 MB / 1.5 s |
| Phone profile (4× slower CPU, 9 Mbps): ready / heap / main-thread work | ~2.6 s / 6 MB / 0.7 s | ~10.6 s / 31–39 MB / 5.5 s | ~13.2 s / 43–49 MB / 7.2 s |
| Hover on the chart | one frame (17 ms) | one frame | one frame |

- The page without a map takes 690–713 ms and 32 queries. The single map adds about 2 %; an overview about 17 %.
- **The overview's server cost does not depend on the number of rides** (25, 75 and 100 rides cost the same). It is the search of all posts that use the shortcode (SR-12). Three overviews in one request cost about 250 ms more than one plain post.
- **On the phone, the 100-ride overview is bound by the download:** at least 10 s of its 13.2 s is transferring 11.3 MB of uncompressed GPX (SR-13).
- **Admin pages** (one load each after login): GPX Files about 2.0 s, shortcode check 1.3–1.5 s. Both stay usable at five times the live size.
- A visitor can't make one map or overview more expensive, only choose how many are rendered in one request, which WordPress bounds (SR-60).

**After the fixes (0.10.1)**, on the same test site, measured the same way, one at a time on a quiet machine:

| Measure | Single map | Overview, 75 rides | Overview, 100 rides |
|---|---|---|---|
| Server time added to the page (Playground) | ~14 ms | ~90 ms | ~90 ms |
| Database queries added | 4 | 11 | 11 |
| GPX files fetched / download / most at once | 1 / 0.1 MB / 1 | 75 / 8.5 MB / **6** (was 75) | 100 / 11.3 MB / **6** (was 100) |
| Desktop: ready / JavaScript heap / main-thread work | ~1.5 s / 5 MB / 0.2 s | ~2.7 s / **25 MB** / 1.3 s | ~3.1 s / **37 MB** / 1.6 s |
| Phone profile: ready / heap / main-thread work | ~2.6 s / 5–6 MB / 0.7 s | ~10.6 s / **23–25 MB** / 5.7 s | ~13.2 s / **29 MB** / 7.4 s |
| Hover on the chart | one frame (17 ms) | one frame | one frame |

- **Server (SR-12):** an overview costs about a quarter less (120 to 90 ms, 13 to 11 queries). The larger gain is a request with several overviews: three now add about 100 ms instead of 250 ms, because the post search runs once per request.
- **Browser (SR-29, SR-30, SR-36):** the overview asks the server for at most 6 files at once instead of all of them, and keeps about a fifth less memory on desktop and about a third less on the phone. Desktop readiness is 0.1–0.2 s later, because of the limit of six; on the phone the download decides, as before (SR-13, rejected).
- **Admin pages:** GPX Files 2.05–2.43 s, shortcode check 1.25–1.39 s, as before.

## 2. Findings

Severity follows the plan's scale (Critical, High, Medium, Low, Info). In the "Decides" column, **Eng** means the engineer fixes it without asking, because it changes no behaviour, wording, interface or stored data. **PM** means it waits for the product manager (section 3). Paths are relative to `plugin/` unless they start with `tests/`, `scripts/` or `docs/`.

### High

| Id | Concern | Where | What is wrong | Fix | Decides | Status |
|---|---|---|---|---|---|---|
| SR-01 | I | `src/Files/ShortcodeRewriter.php` `with_attribute` (lines 117–124); `src/Files/FileManager.php` `relocate`; `src/Files/PostUpdater.php` `apply` (R2-01; also the engineer's own note) | **A rename or move can break a post's map while reporting success.** Shortcodes are found with WordPress's parser, but the attribute is replaced with the plugin's own pattern, and nothing checks the result as WordPress reads it. Confirmed by probe:<br>• **An invisible space** (non-breaking or zero-width) before `gpx-file`, common after pasting or in the classic editor: the attribute is not replaced, the post is skipped, and the file is renamed anyway. Readers of that post see "unavailable".<br>• **A repeated attribute:** the first is changed, but WordPress uses the last.<br>• **`gpx-file=` inside another attribute's value:** that value is changed instead.<br>The same applies to `category` on a move. | **Option A, decided:** rewrite with WordPress's own attribute reading, then check each post with WordPress's parser (the map shows the new file, every other attribute unchanged). Any post that fails is named, and the whole action is refused before anything changes. A failed replacement counts as a failure. Failing tests first for each case. | **PM**: decided 2026-12-04 | Fixed in 0.10.1 |
| SR-02 | I | `src/Files/PostUpdater.php` `for_site` (the save), `apply` (read-back and undo); `src/Files/FileManager.php` `relocate` (R2-02; R1-01) | **A rename or move can strip HTML from a post for good.** Posts are saved through `wp_update_post()`. For a user without `unfiltered_html`, WordPress's HTML filter runs on the save and removes embeds (`<iframe>`, `<script>`) and some attributes. That is every user, administrators included, on a site that sets `DISALLOW_UNFILTERED_HTML`, a common hardening setting. The read-back notices and undoes, but the undo goes through the same filter, so the post stays stripped, and the editor reads "nothing was changed". Changes to the title and excerpt are never compared. The post can then be recovered only from its revisions. | **Option A, decided:** before changing anything, check whether saving would make WordPress alter each post for this user (content, title and excerpt); if so, refuse, naming the posts. Every undo step is checked; a failed undo names the posts to restore from their revisions instead of saying "nothing was changed". Turning off the HTML filter for these saves was rejected. | **PM**: decided 2026-12-04 | Fixed in 0.10.1 |

### Medium

| Id | Concern | Where | What is wrong | Fix | Decides | Status |
|---|---|---|---|---|---|---|
| SR-03 | I | `src/Files/FileManager.php` `relocate`; `src/Files/PostUpdater.php` `apply`; `src/Files/FileOutcome.php` (R2-03; R1-06) | **"Nothing was changed" can be untrue.** When a post update fails, the file is moved back and the posts restored, but neither result is checked. If another editor uploads or restores a file under the old name meanwhile, the file can't move back: it stays under the new name while the posts return to the old one, so their maps show the other file or break. | Check every undo step: the move back, each post's save and its read-back (the post side is covered by SR-02's decision). If the file can't be moved back, a distinct message says where the file now is and which posts point where; logged under `WP_DEBUG`. Failing test with the old name taken. | Eng; **PM** for the new message | Fixed in 0.10.1 (A) |
| SR-04 | R | `src/Files/FileManager.php` `relocate`; `src/Files/PostUpdater.php` `apply`; `src/Rest/FilesController.php` `handle` (R2-04) | **An interrupted rename or move leaves no record.** The file moves before the posts are saved. If another plugin's save hook (SEO, cache purge, notifications) fails, runs out of memory or times out partway, the request ends with the file moved and some posts changed. The editor sees WordPress's "critical error", and nothing records which maps are now broken. | **Eng:** catch any error around the post updates and roll back; keep the action running if the editor's browser disconnects (`ignore_user_abort`), with a raised time limit. **PM:** a small "action in progress" record written before the move and cleared after, so the GPX Files page can show an unfinished action with its file and posts. | Eng; **PM** for the record and notice | Fixed in 0.10.1 (A) |
| SR-05 | I | `src/Files/FileManager.php` `relocate`; `src/Files/PostUpdater.php` `apply` (R2-05; R1-08) | **A post open in the editor can undo the change.** Posts that another user has open are updated anyway. That user's next Update, Save draft or autosave writes back the old shortcode, and the map breaks with no warning to either editor. | Refuse when any of the posts is open by another user (WordPress's post lock), naming them, as for posts the user can't edit. | **PM**: new refusal | Fixed in 0.10.1 (A) |
| SR-06 | I | `src/Files/FileManager.php` `move` (line 172); `src/Upload/NameRules.php` `category_value`, `minimal_shortcode`, `overview_shortcode`; `src/Gpx/Library.php` `category_slug` (R2-06; R2-15) | **A move can write a category name that belongs to another category.** WordPress allows two categories with the same name under different parents. A move writes `category="<name>"`, and the copy-shortcode button and the shortcode reference build the same form. WordPress's lookup by name may return the other category, so the map shows "file not found" while the move reports success. The "name or slug" rule is also written twice (R2-15, folded in here). | One public `NameRules::category_value()`, used everywhere, that writes the name only if it leads back to the same category, and the slug otherwise. No change for names that are unique. | Eng; **PM** to note | Fixed in 0.10.1 |
| SR-07 | R | `src/Gpx/Library.php` `find`; `src/Upload/NameRules.php` (file name pattern) (R2-07) | **GPX Viewer-era file names may not show after the switch.** The plugin serves only names made of letters, digits, spaces and `. _ ( ) -`. A live file whose name contains `'`, `,`, `&`, `+`, `#`, `!`, `@` or brackets, or accents stored in decomposed form, would show "unavailable" on its post and be missing from the GPX Files page, so it can't be renamed there. The live library's names have not been checked. | **Now (Eng):** a deployment checklist step lists the live library's file names against the rule before GPX Viewer is removed; any that fail are renamed and their post edited. **Only if the live library needs it (PM):** widen the rule for reading to any name without slashes or control characters, still confined to the folder. | Eng; **PM** only if widening is needed | Decided (A): a deployment checklist step; no code change in 0.10.1 |
| SR-08 | V | `assets/js/lib/gpx.js` `NUMBER_PATTERN` (line 120), used by `readNumber` (4-01) | **One hostile number can freeze a reader's tab.** The number pattern backtracks quadratically on a long run of digits followed by a wrong character: 20,000 digits take 289 ms (confirmed), and a megabyte of digits takes minutes. A library file the plugin didn't write (from the GPX Viewer era, or copied in over FTP) would freeze every map on the page for every reader, and the shortcode check page too. | An unambiguous pattern, `/^[+-]?(?:\d+(?:\.\d*)?\|\.\d+)(?:[eE][+-]?\d+)?$/`: identical results, linear time (0 ms for the same input). A unit test with a long run of digits and a time bound. | Eng | Fixed in 0.10.1 |
| SR-09 | R | `assets/js/lib/zoom.js` `sectionElevations` (line 410), called from `viewer/chart.js` (4-02) | **Zooming a very large ride fails.** The section's elevations are spread into `Math.min`/`Math.max` as arguments; above about 120,000–150,000 points the browser throws "Maximum call stack size exceeded". Uploads allow 200,000 points. Dragging over most of such a ride leaves the old chart, and every redraw (km/mi, gradient) fails again until "Whole route". | A loop for the minimum and maximum; a unit test with 200,000 points. Optionally keep the previous section if a redraw fails. | Eng | Fixed in 0.10.1 |
| SR-10 | S | `tests/php/Unit/Files/FilesControllerTest.php`, `tests/php/Unit/Files/FileManagerTest.php`, `tests/e2e/files.spec.js`, `tests/e2e/upload.spec.js` (R1-02; R5-02) | **The required security tests are incomplete** (CLAUDE.md, "Tests for every state-changing handler"):<br>• **Expired nonce:** no test for either REST route. CR-15 listed it for the upload endpoint and was marked fixed, but the test was never added.<br>• **Path traversal can't fail:** the cases send a wrong stamp, which alone gives 409, and check a different file. Confirmed: a traversal regression would still pass.<br>• **"Nothing changes"** is never checked in the end-to-end refusals, which also use a wrong stamp.<br>• **No GET with `_method=POST`** (see SR-14). | Give the traversal cases the target's real stamp and check the target is unchanged; add traversal through `category` and `name`; add an expired-nonce case for both routes; use a valid stamp in the end-to-end refusals and check the file is still served; add the `_method` case. Tests only. | Eng | Fixed in 0.10.1 |
| SR-11 | S | `src/Settings/Labels.php` `label`, `value_label`; `src/Rendering/ViewerRenderer.php` `browser_settings`; `src/Settings/GpxViewerImport.php` `label`; `assets/js/lib/config.js` (R5-01) | **December's CR-09 is back: a setting is not defined in one place.** Each setting's label, value labels and browser name live in hand-written lists. A new setting missing from them passes every check, shows its raw key on the settings page, and its shortcode override never reaches the browser, silently. `GpxViewerImport` keeps a second copy of the settings wording. | One test that walks the settings definition and requires a label, value labels for every choice and a browser entry for every setting; `GpxViewerImport` uses `Labels::label()`. Same strings; no visible change. | Eng | Fixed in 0.10.1 |
| SR-12 | V | `src/Shortcode/RidePosts.php` `public_posts`, `for_files`; `src/Plugin.php` (a new `RidePosts` for each overview) (3-01; R1-07) | **The Trip overview searches every post on every view, with no reuse.** Each overview view loads all published posts that use the shortcode, with their full content, and looks up each shortcode's file. Measured: about 120 ms and 13 queries per overview on the test site, growing with the number of posts. A request that renders several overviews (an archive, a feed, or a REST page any visitor can ask for, which page caches usually skip) pays it each time. A few milliseconds at the live size, but it grows with every post. | (1) Reuse the result for the rest of the request. (2) Resolve each category once and match file names without a file lookup per shortcode. (3) Skip WordPress's post-meta loading, which is never used. (4) Cache the post links across requests, keyed on WordPress's "last changed" values for posts and categories and a library change marker. No visible change. | Eng | Fixed in 0.10.1: (1)–(3). (4), a cache across requests, is not done: it would need a marker that changes with every upload, rename, move and post save, a new stored item for a few milliseconds at the live size |
| SR-13 | V | `src/Protection/HtaccessProtection.php` (the GPX folder's rules) (3-02) | **GPX files are probably sent uncompressed on the live site.** Apache's usual compression settings don't cover the GPX type. GPX text compresses about 7 times (the Kenting Loop: 29 KB to 4 KB). On the phone profile, the 100-ride overview spends at least 10 s of its 13.2 s downloading 11.3 MB; compressed, about 1.6 MB. At the live size it saves about 0.5 s per overview on a phone, and readers on metered data pay a seventh of the data. | Add `AddOutputFilterByType DEFLATE application/gpx+xml` to the plugin's `.htaccess` block, inside `<IfModule mod_filter.c>` and `<IfModule mod_deflate.c>`. The downloaded file is unchanged, because browsers decode it. A deployment-checklist check with `curl` (section 3). | **PM**: changes how files are served | **Rejected** by the PM on 2026-12-04: nothing is compressed. No change. |

### Low

| Id | Concern | Where | What is wrong | Fix | Decides | Status |
|---|---|---|---|---|---|---|
| SR-14 | U | `src/Rest/UploadController.php`, `src/Rest/FilesController.php` (`permitted` and class comments); `docs/security.md` (R1-03) | WordPress sends a GET with `?_method=POST` to the POST handler. Nothing can change that way today only because both handlers read the action from the request body, which a GET can't carry. The comments and the threat model credit WordPress's routing instead. | Also require a real POST inside both `permitted()` methods; the test is in SR-10; correct the docs. | Eng | Fixed in 0.10.1 |
| SR-15 | U | `src/Files/FileUsage.php` `by_file`; `src/Admin/LibraryTable.php` ("Used by", panels); `src/Files/FileManager.php` `delete` (refusal list) (R1-04) | The GPX Files page and the delete refusal show the title and status of every post using a file, including private, draft or scheduled posts the user can't edit or read. The shortcode check page lists only posts the user may edit. Nobody is exposed with WordPress's default roles; it needs a custom role or post type. | Show such posts as "1 post you can't edit", without the title. They still count, so a file in use still can't be deleted. | **PM**: wording | Fixed in 0.10.1 (A): each such post is listed as "A post you can't edit", without title or status, and still counts |
| SR-16 | U | `docs/security.md` (settings page and GPX Files page rows) (R1-05) | The threat model says API keys are never shown in full in the admin, but the GPX Files page (editors) carries the full key in its preview map's configuration. It is the same key every public map page already carries, so nothing new is exposed. The per-user file management result is also missing from the list of stored data. | Correct `docs/security.md`. No code change. | Eng | Fixed in 0.10.1 |
| SR-17 | I | `src/Files/PostUpdater.php` (the save and read-back) (R2-08) | WordPress publishes a scheduled post whose time has passed ("missed schedule") when it is saved. A rename that re-saves such a post publishes it, with any publish notifications. The read-back doesn't compare the status, and the undo doesn't restore it. | Refuse before anything changes when a post is scheduled for a time that has passed, naming it; the read-back also compares the status. | **PM**: new refusal | Fixed in 0.10.1 (A) |
| SR-18 | I | `src/Admin/PostSource.php` (`post_type => 'any'`) (R2-09) | Post types hidden from search are never seen, including synced patterns. A map inside a synced pattern isn't counted in "Used by", isn't updated on rename or move, and doesn't stop a delete. The design note promises posts and pages, so this is within it, but it isn't documented. | Include every post type with an editor screen (except attachments), keeping the per-post edit check; or document the limit. | **PM**: behaviour | Fixed in 0.10.1 (A) |
| SR-19 | I | `src/Files/FileManager.php` `locate` (R2-10) | A symbolic link in the library (`a.gpx` pointing to `b.gpx`, which needs SSH or SFTP to create) is listed as a file. Deleting the unused `a.gpx` moves `b.gpx`, which posts use. | Refuse links in `locate()`, or act on the link itself. | Eng | Fixed in 0.10.1 |
| SR-20 | I | `src/Upload/TrackStore.php` `publish`, `remove`; `src/Files/FileManager.php` `purge` (R2-11) | "Moved" and "Deleted permanently" are reported without checking that the old copy is gone. With a read-only source folder, or a plugin that intercepts file deletion, a moved file is in both categories; a purge removes the record even if the data stays. | Check each deletion's result: `publish()` fails (and removes the new link) if the source remains; `purge()` removes the record only once the data is gone. | Eng | Fixed in 0.10.1 |
| SR-21 | I | `src/Upload/TrackStore.php` `publish`; `src/Files/FileManager.php` `relocate` (R2-12) | Two editors renaming the same file at the same moment can both link it before either unlinks it. One rolls back, leaving a copy under the old name: a duplicate in the library. | Let only one file management action run at a time, with a short lock that expires. | Eng | Fixed in 0.10.1 |
| SR-22 | I | `src/Settings/Store.php` `load`; `src/Admin/SettingsHandler.php` (R2-13) | Settings saved by a newer version load as the built-in defaults (with a notice). Any save then writes the defaults over the newer settings, for example after rolling back from a future 0.11 to 0.10.1. | Refuse settings saves while the stored settings come from a newer version, with a message; or only a deployment checklist note. | **PM**: new message | Fixed in 0.10.1 (A) |
| SR-23 | I | `src/Upload/TrackPayloadReader.php` (time pattern, `time`) (R2-14) | The server accepts time zone offsets such as `+24:00`, which GPX doesn't allow (at most ±14:00) and the browser refuses. Only a hand-made request can send one. | Check the offset range on the server (hours up to 14, minutes up to 59) and align the browser. | Eng | Fixed in 0.10.1 |
| SR-24 | R | `src/Upload/TrackStore.php` `remove_stale`; `src/Gpx/Library.php` `files_in` (also on public overview pages); `src/Files/FileManager.php` `deleted` (R2-16) | A file removed between listing a folder and reading its size or date gives a PHP warning. With `WP_DEBUG_DISPLAY` on, the warning corrupts a REST reply or appears in a page. | Treat a failed size or date read as "skip". | Eng | Fixed in 0.10.1 |
| SR-25 | R | `src/Protection/HtaccessProtection.php` (no caching header); `src/Rendering/ViewerRenderer.php` (file URL in the configuration) (3-03) | Browsers may keep a replaced GPX file for days, by their own guess at freshness. A corrected ride can keep showing the old track to readers, and to the editor checking it, who may think the replacement failed. | Add `?v=<modification time>` to the file URL in each map's and overview's configuration. The plain download link stays as it is. | Eng | Fixed in 0.10.1 |
| SR-26 | R | `src/Rest/UploadController.php` `handle`; `src/Upload/TrackPayloadReader.php`; `src/Gpx/GpxWriter.php` (3-04) | A save needs about 1 KB of PHP memory per point (209 MB at 200,000 points). REST requests don't get WordPress's raised admin memory limit, so with PHP's common 128 MB limit, saves fail at about 75,000–85,000 points with a "critical error" and a recovery-mode email to the administrator. Nothing is written. | Raise the memory limit as WordPress does for admin pages; build the file as one string (or stream it) instead of an array of lines; release the decoded request once checked. Deployment checklist: PHP's memory limit. | Eng | Fixed in 0.10.1 |
| SR-27 | R | `src/Rest/UploadController.php` (`MAX_BODY_BYTES`, `handle`) (3-05) | PHP discards a request body over its `post_max_size` setting (8 MB by default), so a large save (over about 140,000 points with times) gets "The request is not valid JSON" instead of "The upload is too large". | When the body is empty and its declared size is over PHP's limit, give the existing "The upload is too large." reply. Deployment checklist: `post_max_size` of at least 33 MB. | Eng | Fixed in 0.10.1 |
| SR-28 | I | `src/Gpx/Library.php` (20 MB viewer limit); `src/Upload/UploadService.php` (no output size check) (3-06) | The saved file is rebuilt with indentation, so it can be larger than the upload. 200,000 points make about 20.2 MB, which every map then refuses as over the 20 MB limit, after a save that succeeded. | Refuse a save whose rebuilt file is over the viewer's limit, with a message naming the limit; or raise the viewer's limit above the worst case. | **PM**: limit or message | Fixed in 0.10.1 (A): the server refuses the save, naming the size and the limit, and nothing is written. The editor learns it when saving, not in the preview, because only the server rebuilds the file |
| SR-29 | V | `assets/js/viewer/overview.js` (all rides fetched at once) (3-07) | An overview requests all its rides at once, up to 100. Several readers opening a large overview together send hundreds of simultaneous requests to the web server, which can delay other readers' pages. Harmless at the live size (about 20 rides). | Load about 6–8 rides at a time (phones are limited by bandwidth anyway); share the limit with the shortcode check page. | Eng | Fixed in 0.10.1 |
| SR-30 | V | `assets/js/lib/profile.js` (copies every point); `assets/js/viewer/overview.js`; `src/Shortcode/MapInspector.php` (only the ride count is capped) (3-08) | The overview keeps about 340 bytes per point: 44 MB for the 100 test rides. Nothing limits an overview's total size: 100 rides of 20,000 points would need about 680 MB and crash a phone's tab. Under 2 MB at the live size. | Let profile points refer to the track instead of copying it, which halves memory with no visible change. An editor notice above a total size would be new wording, and is not proposed now. | Eng | Fixed in 0.10.1 |
| SR-31 | V | `src/Rendering/ViewerRenderer.php` (`strings` in every configuration) (3-09) | Every map's configuration repeats the same 3.5 KB of browser strings: an archive page with 10 maps carries about 35 KB of repeats. | One shared, read-only strings block per page. | Eng | Fixed in 0.10.1: one strings block per page, through WordPress's own script-module data (`script_module_data_` filter), not a block of the plugin's own |
| SR-32 | I | `assets/js/lib/gpx.js` `decimalText`; `src/Upload/TrackPayloadReader.php` (at most 6 whole digits) (4-03) | An elevation of 1,000,000 m or more is only a warning in the upload preview, but the server refuses the save ("Point N has an invalid position, elevation or time") after the editor has acknowledged it. Nothing is written. | Treat such an elevation as unreadable in the browser: a warning, and dropped on save, as for bad times (recommended); or let the server accept it. | **PM**: what is saved | Fixed in 0.10.1 (A): the warning stays; the elevation is dropped on save. The preview statistics still include it, as they show the file as uploaded |
| SR-33 | I | `src/Upload/NameRules.php` file name and slug patterns; the same ending in `TrackPayloadReader.php`, `FileManager.php`, `FieldRules.php` (4-04) | PHP's `$` also matches before a final line break, so `"ride.gpx\n"` passes the server's name rule (confirmed by probe) but not the browser's. A hand-made rename request with an editor's nonce can give a file a name ending in a line break and write it into posts. | End every validation pattern with `\z` (or the `D` modifier); tests with a trailing line break. | Eng | Fixed in 0.10.1 |
| SR-34 | R | `assets/js/viewer/map.js` (pointer frame and `remove`); `assets/js/viewer/overview.js` (4-05) | On the overview, a hover update already queued for the previous ride can run after a new ride is picked, placing the new ride's position dot on the old ride's track until the next hover. | Ignore queued updates once a ride's layers are removed, or give each panel its own map. | Eng | Fixed in 0.10.1 |
| SR-35 | R | `assets/js/viewer/overview.js` (`Promise.all`); `assets/js/lib/reasons.js` `fetchText` (4-06) | Nothing on an overview works until every ride has loaded, and a request has no time limit, so one stalled ride holds the whole overview for minutes. | A time limit on each file request (about 30 s), after which the ride counts as "not available", like any unreadable ride. Drawing rides as they arrive would be a visible change and is not proposed now. | Eng | Fixed in 0.10.1: the 30 s limit applies to every file request (single maps, overviews, the check page). A timed-out ride shows "Route not available"; the reason editors see is the browser's own message, in English |
| SR-36 | V | `assets/js/viewer/overview.js` (`analyseRide` for every ride) (4-07) | Gradients and climb bands are worked out for every ride on load, though only a picked ride uses them: about 30 ms on the phone profile per 100 rides, and about 3 MB. | Work them out when a ride is picked. | Eng | Fixed in 0.10.1 |
| SR-37 | S | `assets/js/admin/check-page.js` (4-08) | The shortcode check page writes warning numbers in English, although the server sends the site's locale. Maps use the site's format (CR-34), so on a German site the same warning reads "12,5 km" on the post and "12.5 km" on the check page. | Pass the locale through, as the maps do. Matches the approved CR-34 rule. | Eng | Fixed in 0.10.1 |
| SR-38 | S | `assets/js/lib/warnings.js` (header), `viewer/map.js` (header), `viewer/chart.js` (header), `css/sprocketry-routes.css` (two comments on the same buttons; the ride colour comment, see SR-65) (4-09) | Comments that are out of date or wrong since 0.7.1–0.10.0. | Correct them. | Eng | Fixed in 0.10.1 |
| SR-39 | S | `assets/js/lib/reduce.js`, `lib/names.js`, `lib/config.js` (`MAX_RIDES`); the default colour in four asset files; `css/admin.css` tokens; `viewer/viewer.js` and `viewer/overview.js`; `admin/upload-page.js` (4-10) | Browser limits repeat the server's with no test tying them together: raising the server's 100-ride limit alone would make every larger overview fail. The default colour `#8b008b` is written in five places. Helpers and the fallback message are duplicated. | Pass the limits in the configuration, or add a test comparing them; one place for the default colour in the assets; shared helpers. | Eng | Fixed in 0.10.1 |
| SR-40 | S | `assets/js/admin/upload-page.js` (two `text` helpers) (4-11) | Two small helpers have no doc comment; every other function has one. | Document them, or fold them into one shared helper (SR-39). | Eng | Fixed in 0.10.1 |
| SR-41 | S | `assets/js/viewer/map.js` (excluded from coverage) (4-12) | The Leaflet glue file, which only the end-to-end tests reach, also holds pure logic: distances per pixel, assembling a section's line, pick state and the hover throttle (where SR-34 sits). None of it is unit-tested. | Move the pure parts to `lib/` and unit-test them. | Eng | Partly fixed in 0.10.1: distances per pixel, a section's line and the hover throttle moved to `lib/` and unit-tested. The overview's pick state stays in `map.js`, because it is Leaflet layer handling, covered by the end-to-end tests |
| SR-42 | S | `assets/js/viewer/chart.js` (chart slider) (4-13) | After zooming in before the marker has moved, the slider's value is 0 while its minimum is the section's start, so screen readers may announce it wrongly. | Start the value at the minimum. | Eng | Fixed in 0.10.1 |
| SR-43 | R | `assets/js/admin/index.js` (4-14) | If the upload part of the GPX Files page fails to start (a missing element, or a setting the browser's re-check refuses), rename, move, delete and restore never start either, with no message. | Read the configuration once, and start each part separately so one failure doesn't stop the other. | Eng | Fixed in 0.10.1: each part starts separately and reports its own failure; each reads the configuration itself, which costs one more parse of a small block |
| SR-44 | I | `assets/js/admin/file-actions.js` (new name, line 176); `assets/js/admin/upload-page.js` (4-15) | Rename silently trims spaces from the new name, while upload refuses the same name with a message. CLAUDE.md: never fix input silently. | Send the name as typed and let the server's message explain (recommended); or trim in both places and say so. | **PM**: behaviour | Fixed in 0.10.1 (A) |
| SR-45 | S | `assets/js/viewer/chart.js` (axis titles); `assets/js/admin/upload-page.js` (gain / loss) (4-16) | Two joins of text with punctuation are written in code, so translators can't change them (the CR-34 class). | Translatable templates with translator comments; the English stays the same. | Eng | Fixed in 0.10.1 |
| SR-46 | S | `assets/css/sprocketry-routes.css` (the 0.10.0 overview rules and two older ones) (4-17) | Sizes and a font family are written in directly instead of coming from custom properties; the `sans-serif` overrides the theme's font on ride numbers, distance markers and the units button. | Custom properties with the same values (no visible change). Following the theme's font would be a visible change, and is not proposed. | Eng | Fixed in 0.10.1 |
| SR-47 | S | `scripts/build-release.mjs` (R5-03) | The release build copies the working folder, not the commit. Files Git ignores under `plugin/` (a stray `.zip`, `Thumbs.db`, editor swap files) would ship although the "clean" check passes, and files keep group-writable permissions. | Build from the commit (`git archive` or `git ls-files`); compare the zip's file list with `git ls-files plugin` and fail on any difference; permissions 644 and 755. | Eng | Fixed in 0.10.1 |
| SR-48 | S | `scripts/vendor.mjs`; `tests/php/Unit/PluginFilesTest.php` (R5-04) | Every file named `index.php` is exempt from both the vendor check and the access-guard test, so one containing code would ship unchecked. | Check that every `index.php` is byte for byte the standard empty file. | Eng | Fixed in 0.10.1 |
| SR-49 | S | `src/Plugin.php` (`boot` doc); `src/Upload/TrackStore.php` (`publish` doc and suppression reason); `src/Shortcode/MapInspector.php` ("the one place that decides"); "list mode" wording in `Gpx/Library.php`, `Admin/ShortcodeCheck.php`, `Files/FileUsage.php`, `Admin/LibraryTable.php`; `src/Admin/GpxFilesPage.php` (class doc) (R5-05) | Comments out of date since 0.8.0–0.10.0. `publish()` is documented for uploads only, though moves and restores now use it from another folder. `RidePosts` decides what a shortcode shows on its own, so the inspector is no longer "the one place". | Correct them; say why `RidePosts` doesn't use the inspector. | Eng | Fixed in 0.10.1 |
| SR-50 | S | `src/Files/FileManager.php` `rename`, `move`, `relocate`; `src/Admin/ShortcodeReference.php`; `src/Shortcode/GpxViewShortcode.php`; `src/Admin/GpxFilesPage.php` `render` (R5-06) | Exceptions passed through from called methods are not documented with `@throws`, the convention fixed in CR-32. | Add the `@throws` lines; optionally give a move's category value the same control-character check as the rewriter. | Eng | Fixed in 0.10.1 |
| SR-51 | S | `src/Gpx/Library.php`, `src/Upload/TrackStore.php`, `src/Files/FileManager.php` (path confinement); `src/Upload/UploadService.php`; `src/Admin/GpxFilesPage.php`; `src/Admin/LibraryTable.php`; `src/Settings/GpxViewerImport.php`, `src/Admin/SettingsForms.php` (R5-07) | Duplicated logic and wording: the path confinement check (a security rule) is written four times; "category by slug" twice; a capability written as text instead of its constant; the delete refusal sentence twice; the tolerance labels twice. The duplicated category-value rule is part of SR-06. | One confinement helper; shared constants and strings. `PostSource` and `RidePosts` stay separate on purpose (one serves editors, the other the public) and get a comment saying why. | Eng | Fixed in 0.10.1 |
| SR-52 | S | `src/Admin/ShortcodeReference.php` (line 239) (R5-08) | One PHPCS suppression has its reason on the line above instead of inline, so a search of suppressions misses it. | Move the reason inline. | Eng | Fixed in 0.10.1 |
| SR-53 | S | `src/Admin/GpxFilesPage.php` `render` (R5-09) | The page creates the library table and the shortcode reference itself, instead of receiving them through its constructor. | Pass them in. | Eng | Fixed in 0.10.1 |
| SR-54 | S | `src/Admin/ShortcodeReference.php`; `src/Admin/LibraryTable.php` (R5-10) | Two translated sentences joined with a literal space; the example shortcode's placeholder words can't be translated; a status in hard-coded parentheses. | Single translatable strings with placeholders; translatable placeholder words. The English stays the same. | Eng | Fixed in 0.10.1 |
| SR-55 | S | `tests/php/Unit/Files/FileManagerTest.php`; `tests/js/unit/viewer/overview.test.js` (R5-11) | File management criterion 14 (never overwrite, even when a file of the target name appears at the same moment) has no named test. Three overview test titles cite the Trip overview criteria by an earlier draft's numbers. | A test that makes the target appear between the check and the move, and checks both files are intact; correct the numbers. | Eng | Fixed in 0.10.1 (the test passed at once: the behaviour was already correct, only the test was missing) |

### Info (no change needed)

| Id | Concern | Observation |
|---|---|---|
| SR-56 | U | **Leaflet 1.9.4, CVE-2025-69993** (HTML strings given to `bindPopup`): not reachable. The plugin passes DOM nodes to popups and markers (`viewer/map.js`), and uses no tooltips. No patched release exists. |
| SR-57 | U | The REST routes read the body whatever its declared type, so a cross-site plain-text POST needs no browser preflight. Protection rests on the REST nonce for browser sessions and on Application Passwords otherwise, which holds. Requiring JSON would add a second barrier; optional. (R1-09) |
| SR-58 | V | The settings handler's 128 KB limit reads only the declared size. A request without one is still bounded by PHP's own limit and needs the capability and nonce. `docs/security.md` should say "declared size" (with SR-16). (R1-10) |
| SR-59 | I | Observations (R2-17):<br>• deleted files of a category that was deleted or had its slug changed become invisible, not lost;<br>• shortcodes inside HTML comments count as usage, which only blocks a delete;<br>• trashed posts and autosaves are not updated, by design;<br>• confirming re-scans the posts, so a post that started using the file meanwhile is updated too;<br>• a gap of a few milliseconds remains between the post's "unchanged" check and its save. |
| SR-60 | V | Confirmed: nothing on the public path reads request data. A visitor can't make one map or overview more expensive, only choose how many are rendered in one request, which WordPress bounds (100 per REST page; the archive and feed sizes). (3-10) |
| SR-61 | V | Admin cost (CR-41 accepted it as growing with the library): point counting about 1 ms per MB; the usage scan about 0.1–0.2 s at 2,000 posts; the check page fetches every distinct file at once (SR-29's limit can be shared). All of it is controlled by editors. Both pages stay usable at five times the live size. (3-11) |
| SR-62 | V | Tiles: an overview is one map, about 20–30 tiles per view, within OpenStreetMap's policy for a small blog. Every map on a page starts at once (lazy loading is deferred), so an archive showing 10 ride posts in full asks for about 250 tiles. (3-12) |
| SR-63 | V | A category written as a slug costs one extra lookup per request, because the name is tried first; it is cached for the rest of the request. (3-13) |
| SR-64 | R | Without a page cache every view pays the costs in the measurements; with one, REST requests and addresses with a query string still miss it. (3-14) |
| SR-65 | S | Contrast: the 8 ride colours and `#8b008b` are at least 3:1 against white and OpenStreetMap's land colour. Against water and forest, rides 2 and 6 drop to about 2.2–2.4:1, and the climb-1 band on the map is 2.68:1 against land. The ride numbers and the list carry the meaning (WCAG 1.4.1), so no change; the CSS comment that claims every line shows on light tiles is corrected with SR-38. (4-18) |
| SR-66 | U | Tile attributions reach Leaflet as HTML. This is safe while the server's rule (only `<a href>` with http or https) is the gate; the browser could repeat a cheap check as a second barrier. (4-19) |
| SR-67 | R | `viewer/index.js` silently swallows a map's start-up failure, so an unexpected failure leaves no trace for editors. A console message when debugging is on would help. (4-20) |
| SR-68 | V | The route checks run for every reader, though only editors see their result: a small cost per map. (4-21) |
| SR-69 | S | `vendor.json`'s empty `source` field is correct (the package root); only its description is unclear. (R5-12) |
| SR-70 | S | Release script details: its own error exit instead of the shared one; a partial staging folder left after a symbolic-link refusal; zip timestamps make builds non-reproducible (content is identical); no check that the changelog has the version. Can be folded into SR-47. (R5-13) |
| SR-71 | S | `FileManager.php` has 619 lines; moving the deleted-files store into its own class would fit "small units" better. Optional. (R5-14) |
| SR-72 | U | The autoloader's `require_once $file` is the plugin's only include of a variable path. It is safe (strict class-name pattern, fixed folder, tested), and is recorded as the one exception in `docs/security.md` during the threat-model pass. (R5-15) |
| SR-73 | S | **Plugin Check rules that apply only to plugins hosted on WordPress.org**, recorded and not changed: `plugin_updater_detected` (the deliberate `Update URI: false`, which CLAUDE.md requires) and `load_plugin_textdomain` (a private plugin gets no language packs). The missing `readme.txt` is no longer reported. |

## 3. Decisions for the product manager

**Already decided on 2026-12-04** (`docs/decisions.md`): **SR-01** and **SR-02**, option A for both (section 2).

**Decided on 2026-12-04: every recommendation below accepted, except SR-13 (option B: nothing is compressed).**

| Id | Question | Options | Recommendation |
|---|---|---|---|
| SR-03 | When a failed rename or move can't put the file back, what should the editor be told? | A. A specific message: where the file now is, and which posts point to which name. B. Keep "nothing was changed". | **A**, e.g. "Not everything could be put back. The file is now "new.gpx" in Taiwan. These posts still show "old.gpx": …". B would be untrue. |
| SR-04 | Should an interrupted rename or move be recorded, and shown on the GPX Files page? | A. Yes: a small record before the move, and a notice naming the file and posts if it never finished. B. Only catch errors and roll back (engineer fix). | **A**: the rollback can't run if the server stops, and then only the record tells the editor what to repair. |
| SR-05 | Refuse a rename or move while another user has one of the posts open? | A. Refuse, naming the posts, as for posts the user can't edit. B. Allow, with a warning. C. No change. | **A**: otherwise that user's next save silently breaks the map. |
| SR-06 | Note only: when two categories share a name, a move and the copy-shortcode button will write the slug instead of the name. | — | **Accept.** Unique names are unchanged. |
| SR-07 | GPX Viewer-era file names that break the plugin's name rule. | A. Check the live names in the deployment checklist now; widen the reading rule only if one fails. B. Widen the rule now. | **A**: the rule stays strict unless the live library needs otherwise. |
| SR-13 | Compress GPX downloads through the GPX folder's `.htaccess`? | A. Yes, plus a `curl` check in the deployment checklist. B. No. | **A**: about 7 times less data per ride; the downloaded file is unchanged. **Decided: B**, no compression. |
| SR-15 | Hide the titles of posts the editor can't edit on the GPX Files page and in the delete refusal? | A. Show "1 post you can't edit", still counted. B. Accept and document (default roles are not affected). | **A**: it matches the shortcode check page. |
| SR-17 | A rename or move would publish a post whose scheduled time has passed. | A. Refuse, naming the post ("publish or reschedule it first"). B. Allow. | **A**: a file rename should never publish a post. |
| SR-18 | Count maps in synced patterns and other post types hidden from search? | A. Include every type with an editor screen. B. Document the limit. | **A**: a renamed file would otherwise break every post the pattern appears in. |
| SR-22 | Refuse settings saves while the stored settings come from a newer plugin version (after a rollback)? | A. Refuse, with a message. B. Only a note in the deployment checklist. | **A**: it costs one message and prevents losing all settings. |
| SR-28 | The rebuilt file can exceed the 20 MB the viewer accepts. | A. Refuse such a save, with a message naming the limit. B. Raise the viewer's limit. | **A**: the limit stays where it is, and the editor learns before saving. |
| SR-32 | An elevation of 1,000,000 m or more passes the preview but is refused on save. | A. Treat it as unreadable in the browser: warn, and drop it on save, as for bad times. B. Let the server accept it. | **A**: consistent with how bad times are handled. |
| SR-44 | Rename trims spaces from the new name silently; upload refuses them. | A. Send the name as typed; the server's message explains. B. Trim in both places and say so. | **A**: CLAUDE.md, never fix input silently. |

**For the deployment checklist (roadmap item 7):**

- Check that the GPX Files page says "Protected".
- List the live library's file names against the name rule before removing GPX Viewer (SR-07).
- Check whether `DISALLOW_UNFILTERED_HTML` is set; it decides whether SR-02's refusal can occur for administrators.
- Check PHP's `memory_limit` and `post_max_size` against the upload limits (SR-26, SR-27).

## 4. Files reviewed

Each cell gives the result for the four concerns and the standards: "OK" or the finding ids. Files with no finding in any column are grouped in one row.

### PHP (`plugin/`)

| File | R | U | I | V | S |
|---|---|---|---|---|---|
| `sprocketry-routes.php` | OK | OK | OK | OK | SR-73 |
| `uninstall.php` | OK | OK | OK | OK | OK |
| all 23 `index.php` | OK | OK | OK | OK | SR-48 |
| `src/Plugin.php` | OK | OK | OK | SR-12 | SR-49 |
| `src/Autoloader.php` | OK | SR-72 | OK | OK | OK |
| `src/Admin/GpxFilesPage.php` | OK | SR-16 | OK | SR-61 | SR-49, SR-50, SR-51, SR-53 |
| `src/Admin/LibraryTable.php` | OK | SR-15 | OK | OK | SR-49, SR-51, SR-54 |
| `src/Admin/PostSource.php` | OK | SR-15 | SR-18 | SR-61 | OK |
| `src/Admin/SettingsForms.php` | OK | OK | OK | OK | SR-51 |
| `src/Admin/SettingsHandler.php` | OK | OK | SR-22 | SR-58 | OK |
| `src/Admin/ShortcodeCheck.php` | OK | OK | OK | SR-61 | SR-49 |
| `src/Admin/ShortcodeReference.php` | OK | OK | OK | OK | SR-50, SR-52, SR-54 |
| `src/Files/FileManager.php` | SR-04, SR-24 | SR-15 | SR-01, SR-02, SR-03, SR-05, SR-06, SR-19, SR-20, SR-21, SR-33 | OK | SR-50, SR-51, SR-71 |
| `src/Files/FileOutcome.php` | OK | OK | SR-03 | OK | OK |
| `src/Files/FileUsage.php` | OK | SR-15 | OK | OK | SR-49 |
| `src/Files/PostUpdater.php` | SR-04 | OK | SR-01, SR-02, SR-03, SR-05, SR-17 | OK | OK |
| `src/Files/ShortcodeRewriter.php` | OK | OK | SR-01 | OK | OK |
| `src/Gpx/GpxWriter.php` | SR-26 | OK | OK | OK | OK |
| `src/Gpx/Library.php` | SR-07, SR-24 | OK | SR-06, SR-28 | SR-63 | SR-49, SR-51 |
| `src/Protection/HtaccessProtection.php` | SR-25 | OK | OK | SR-13 | OK |
| `src/Rendering/ViewerRenderer.php` | SR-25 | OK | OK | SR-31 | SR-11 |
| `src/Rest/FilesController.php` | SR-04 | SR-14, SR-57 | OK | OK | SR-10 |
| `src/Rest/UploadController.php` | SR-26, SR-27 | SR-14, SR-57 | OK | OK | SR-10 |
| `src/Settings/FieldRules.php` | OK | SR-66 | SR-33 | OK | OK |
| `src/Settings/GpxViewerImport.php` | OK | OK | OK | OK | SR-11, SR-51 |
| `src/Settings/Labels.php` | OK | OK | OK | OK | SR-11 |
| `src/Settings/SiteSettings.php` | OK | SR-16 | OK | OK | OK |
| `src/Settings/Store.php` | OK | OK | SR-22 | OK | OK |
| `src/Shortcode/GpxViewShortcode.php` | OK | OK | OK | OK | SR-50 |
| `src/Shortcode/MapInspector.php` | OK | OK | OK | SR-30 | SR-49 |
| `src/Shortcode/RidePosts.php` | OK | OK | OK | SR-12 | SR-49 |
| `src/Shortcode/ShortcodeParser.php` | OK | OK | SR-59 | OK | OK |
| `src/Upload/NameRules.php` | SR-07 | OK | SR-06, SR-33 | OK | OK |
| `src/Upload/TrackPayloadReader.php` | SR-26 | OK | SR-23, SR-32, SR-33 | OK | OK |
| `src/Upload/TrackStore.php` | SR-24 | OK | SR-20, SR-21 | OK | SR-49 |
| `src/Upload/UploadService.php` | OK | OK | SR-28 | OK | SR-51 |
| No finding (28 files): `src/Assets.php`; `src/Admin/` `ClashNotice`, `Confirmation`, `EditOutcome`, `SettingsEditor`, `SettingsPage`, `SettingsResult`, `ShortcodeCheckPage`, `UsageScanner`; `src/Gpx/` `Geo`, `GpxFile`, `LookupFailure`; `src/Rendering/` `Format`, `Strings`; `src/Settings/` `ImportItem`, `ImportPlan`, `Preset`, `Problem`, `Resolved`, `Resolver`, `Schema`, `Setting`; `src/Shortcode/Inspection`; `src/Tiles/` `Provider`, `Providers`; `src/Upload/` `SaveOutcome`, `TrackData`, `UploadResult` | OK | OK | OK | OK | OK |

### JavaScript and CSS (`plugin/assets/`)

| File | R | U | I | V | S |
|---|---|---|---|---|---|
| `js/lib/gpx.js` | OK | OK | SR-32 | SR-08 | OK |
| `js/lib/zoom.js` | SR-09 | OK | OK | OK | OK |
| `js/lib/config.js` | OK | OK | OK | OK | SR-11, SR-39 |
| `js/lib/names.js` | OK | OK | SR-33 | OK | SR-39 |
| `js/lib/profile.js` | OK | OK | OK | SR-30 | OK |
| `js/lib/reasons.js` | SR-35 | OK | OK | OK | OK |
| `js/lib/reduce.js` | OK | OK | OK | OK | SR-39 |
| `js/lib/warnings.js` | OK | OK | OK | OK | SR-38 |
| `js/viewer/index.js` | SR-67 | OK | OK | OK | OK |
| `js/viewer/viewer.js` | OK | OK | OK | SR-68 | SR-39 |
| `js/viewer/chart.js` | SR-09 | OK | OK | OK | SR-38, SR-42, SR-45 |
| `js/viewer/map.js` | SR-34 | SR-56, SR-66 | OK | OK | SR-38, SR-41 |
| `js/viewer/overview.js` | SR-34, SR-35 | OK | OK | SR-29, SR-30, SR-36 | SR-39 |
| `js/admin/index.js` | SR-43 | OK | OK | OK | OK |
| `js/admin/upload-page.js` | OK | OK | SR-44 | OK | SR-39, SR-40, SR-45 |
| `js/admin/file-actions.js` | OK | OK | SR-44 | OK | OK |
| `js/admin/check-page.js` | OK | OK | OK | SR-61 | SR-37 |
| `js/admin/preview-map.js` | OK | SR-66 | OK | OK | SR-38, SR-39 |
| `css/sprocketry-routes.css` | — | — | — | — | SR-38, SR-39, SR-46, SR-65 |
| `css/admin.css` | — | — | — | — | SR-39 |
| No finding (18 files): `js/lib/` `chart-scale`, `checks`, `encoding`, `file-check`, `format`, `geo`, `gpx-write`, `gradient`, `html`, `protection`, `summary`, `track-marks`, `trip`, `upload-model`; `js/viewer/ride-panel`; `js/admin/` `check-index`, `settings-page`, `settings-index` | OK | OK | OK | OK | OK |
| `vendor/leaflet/` (third party) | — | SR-56 | Checksums OK | — | — |

### Release, dependencies and tests

| Item | R | U | I | V | S |
|---|---|---|---|---|---|
| `scripts/build-release.mjs` | OK | OK | OK | — | SR-47, SR-70 |
| `scripts/vendor.mjs`, `vendor.json` | OK | OK | OK (checksums match Leaflet's published hashes) | — | SR-48, SR-69 |
| `scripts/check.mjs`, `check-php-coverage.mjs` | OK | OK | OK | — | OK |
| `dist/sprocketry-routes-0.10.0.zip` | OK | OK | OK (equals `git ls-files plugin`) | — | OK |
| `package.json`, `composer.json`, lint and analysis config | OK | OK | OK | — | OK (no runtime dependencies; no baseline) |
| `tests/php/Unit/Files/`, `tests/e2e/files.spec.js`, `tests/e2e/upload.spec.js` | — | SR-10 | — | — | SR-10, SR-55 |
| `tests/js/unit/viewer/overview.test.js` | — | — | — | — | SR-55 |
| Repository history (all commits) | — | OK (no secrets) | OK (no private tracks) | — | — |

### Entry points (`docs/security.md`) and CLAUDE.md "Security"

| Entry point or rule | Result |
|---|---|
| Direct requests to plugin PHP files | OK: every class file has its guard; every folder has an `index.php` (SR-48 for their content) |
| Front-end shortcode output, including the Trip overview | OK: no request data read; only posts any visitor can read are named; output escaped. Cost: SR-12 |
| Static GPX files | OK; SR-13 (compression), SR-25 (caching) |
| Settings page, settings handler, stored settings, damaged-settings notice | OK: `manage_options` inside the handler, nonce per operation, fails closed; SR-22, SR-58 |
| GPX Viewer's option | OK: read-only, checked as if typed |
| Activation, uninstall, deactivation | OK: only the `.htaccess` block on activation; uninstall deletes only the settings; no deactivation hook |
| GPX Files page | OK: capability inside the page; SR-15, SR-16 |
| Save endpoint (`/tracks`) | OK: capability, nonce, body limit, full validation; SR-14, SR-26, SR-27, SR-28 |
| File management endpoint (`/files`) | Access OK (capability, nonce, per-post `edit_post`, confinement); integrity SR-01 to SR-06, SR-17 to SR-21; tests SR-10 |
| Shortcode check page, clash notice | OK |
| Capabilities, never role names; no public endpoints; no `nopriv`; real `permission_callback` | OK |
| No outbound requests; no dangerous constructs | OK (the autoloader include is the documented exception, SR-72) |
| CSP-friendly front end; GPX text only as text; no `innerHTML` | OK (SR-56, SR-66) |
| Writes confined to `uploads/gpx/`; atomic, verified writes; no overwrite without confirmation | OK; SR-19, SR-20, SR-21 |
| Secrets: keys masked, never logged | OK; SR-16 (the threat model's wording) |
| Release from an allowlist; audits | OK; SR-47 |

## 5. Fixes and re-check

**Done** on 2026-12-04. The fixes are in 0.10.1 (`main`, commit `34e17c5` and the follow-up commit that records this section). Each bug fix started with a failing test, except SR-55 (see its status).

1. **Fixes:** every finding's outcome is in its "Status" column. 53 of the 55 findings that needed a change are fixed; SR-07 is a deployment checklist step and SR-13 was rejected.
2. **`npm run check`**, run alone on a quiet machine: all 11 checks pass. PHP 578 tests, 98.2 % lines; JavaScript 600 tests, 99.4 % lines and 91.5 % branches; end-to-end 100 tests.
3. **WordPress.org Plugin Check** (WordPress 7.1, PHP 8.3, all categories): only the two directory-only rules already listed (SR-73).
4. **The `/security-review` skill**, by hand on the uncommitted fixes and then as the skill on commit `34e17c5` (against `bf36cfc`): **no vulnerabilities** at its bar (a concrete exploit, confidence 8 of 10 or more). It traced and found safe:
   - the post rewriting (value checks, read-back with WordPress's parser);
   - the save checks (lock, overdue post, the current user's HTML filter);
   - path confinement, link refusal and deleted-file ids;
   - the real-POST check;
   - the unfinished-action record and its notice;
   - `?v=` and the shared strings block;
   - the ride post search;
   - the release build from the commit.
   
   Three lesser points from these passes were fixed in 0.10.1:
   - the unfinished-action notice named posts the viewing editor can't edit (hand pass);
   - so did the "can't be changed safely" refusal (skill, confidence 3). Both now show "A post you can't edit", as SR-15 decided;
   - an element in a post with the id of WordPress's strings block could replace the maps' labels on a page listing several posts (skill, confidence 2; text only, never HTML). The viewer now reads only the JSON script element (`sharedStringsIn`).
5. **Measurements** repeated after the fixes: see "Availability measurements" in section 1.
6. **Threat model:** a pass through every entry point in `docs/security.md`, updated for 0.10.1. It now covers the lock and unfinished-action options, the real-POST check, the shared strings block and the autoloader exception (SR-72), and says "declared size" for the settings limit (SR-58). `README.md`, `CHANGELOG.md` and `CLAUDE.md` agree with 0.10.1.
7. **Release zip:** `sprocketry-routes-0.10.1.zip` is built from the commit. Its file list and content are identical to `plugin/`, and the vendored files match `vendor.json`.

**Acceptance criteria** (plan, section 8): all 14 are met. The demo (criterion 14) ran on 2026-12-04 on the local test site, as an editor: the unfinished-action notice, the refusals for a post open in the editor, a post the editor can't edit and a name with a leading space, a normal rename, and the Trip overview. 0.10.1 was **accepted** by the product manager the same day.
