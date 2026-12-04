# Phase: coding standards and security review

**Status:** Plan drafted by the engineer on 2026-12-04 and re-planned the same day after the product manager's decision that the review must cause **no extra billing** (no `/code-review ultra`, no other separately billed run). Test site size decided on 2026-12-04 (section 9). **Plan approved** by the product manager on 2026-12-04. **Done:** the review and its fixes were accepted as 0.10.1 on 2026-12-04 (`docs/reviews/2026-12-security-review.md`).
**Scheduled:** by the product manager on 2026-12-04, as roadmap item 6, after 0.10.0 and before the deployment checklist (roadmap item 7).
**Code reviewed:** 0.10.0, commit `bf36cfc`
**Version target:** 0.10.1, a patch release (fixes only; no new features while the phase runs)
**Report:** `docs/reviews/2026-12-security-review.md`

## 1. Purpose

The plugin goes live for the first time after this phase, replacing GPX Viewer on the blog in one step. The phase checks the whole code base, as it will be installed, against the product manager's four concerns:

1. **Reliability:** maps and admin pages keep working, and a failure in one part never takes down a post or the site.
2. **Protection against unauthorised access:** nobody can do or see more than their WordPress capabilities allow.
3. **Data integrity:** no GPX file, post or setting is lost, corrupted or silently altered.
4. **Threat to site availability:** the plugin cannot make the blog slow or unavailable, by accident or by a visitor's doing.

It also checks the **coding standards** in CLAUDE.md that the tools don't enforce.

The December review (`docs/reviews/2026-12-code-review.md`, 0.7.0) covered comments, documentation, standards and security. This phase does not repeat its documentation checklist. It re-reads the whole code base with the emphasis above, because 0.8.0–0.10.0 added about 5,800 lines, including the first state-changing route since 0.3.0 and the first public code that reads other posts.

## 2. Scope

Sizes are as of 0.10.0.

| Part | Size | Standards | Security and the four concerns |
|---|---|---|---|
| `plugin/src/` (PHP) | 61 files, about 10,100 lines | Yes | Yes |
| `plugin/assets/js/` | 36 modules, about 9,200 lines | Yes | Yes |
| `plugin/assets/css/` | 2 files, about 1,070 lines | Yes | Accessibility and layout only |
| `plugin/sprocketry-routes.php`, `plugin/uninstall.php`, the folder `index.php` files | — | Yes | Yes |
| `scripts/build-release.mjs` and `vendor.json` | release build and vendored file checksums | Yes | Yes: the zip holds exactly the allowlist and nothing dev-only; vendored files match their official release |
| `plugin/assets/vendor/leaflet/` (Leaflet 1.9.4) | third-party | — | Checksums (`npm run vendor:verify`) and known advisories only, not a code review |
| `docs/security.md` | threat model | — | Updated to match the code |
| `tests/`, other `scripts/` | dev only, never shipped | — | Read only where they could hide a gap, e.g. a security test that cannot fail |
| The public GitHub repository's history | all commits | — | No secrets, API keys or private tracks (CLAUDE.md, "Git remote") |

### What changed since the December review

From `026114f` (0.7.1) to `bf36cfc` (0.10.0): 41 files, about 5,800 lines added. These get the closest reading.

- **0.8.0, file management:** `Rest/FilesController` (a new REST route, `POST /wp-json/sprocketry-routes/v1/files`), `Files/FileManager`, `FileOutcome`, `FileUsage`, `PostUpdater`, `ShortcodeRewriter`, `Admin/LibraryTable`, `assets/js/admin/file-actions.js`; changes to `Upload/TrackStore` and `Upload/NameRules`. It renames, moves, deletes and restores files, and **edits post content** to follow them, with rollback.
- **0.9.0, drag to zoom:** `assets/js/lib/zoom.js`, large changes to `viewer/chart.js` and `viewer/map.js`. Browser only.
- **0.10.0, Trip overview, shortcode reference, new default colour:**
  - `Shortcode/RidePosts` **searches published posts on every public page view of an overview** to link each ride to its post. It is the first public code that reads posts other than the one being shown.
  - `assets/js/viewer/overview.js`, `ride-panel.js`, `lib/trip.js`: the browser loads **up to 100 GPX files** for one overview.
  - `Admin/ShortcodeReference` (on the GPX Files page, for editors) and `Settings/Labels` (wording shared with the settings page).
  - `Rendering/ViewerRenderer`, `Shortcode/GpxViewShortcode`, `Shortcode/MapInspector` reworked for the overview.

## 3. The four concerns

Each concern lists what is checked. Findings are filed under the concern they threaten most.

### R. Reliability

- **Failure isolation:** an exception, a damaged GPX file, a missing category or a damaged setting degrades one map to a notice; it never produces a PHP fatal error, an empty post or a broken page, and never stops other maps on the page.
- **Front end:** one map's script error never stops the others; tiles failing leaves track, chart, statistics and download working; an overview with some unreadable rides shows the rest.
- **Admin:** every failure in upload and file management leaves the library and posts as they were, and says so.
- **Environment:** PHP 8.3 and WordPress 7.1 (no newer PHP features, no deprecated WordPress calls); activation, deactivation and uninstall; the clash with GPX Viewer while both are installed during the switch; an `uploads/gpx/` folder that is missing, read-only or on a slow disk.
- **Compatibility:** the 12 published posts' shortcodes still render as GPX Viewer's did (pinned by `tests/js/unit/compat/kenting.test.js` and the end-to-end tests).

### U. Protection against unauthorised access

- **Every entry point in `docs/security.md`**, one by one: who can reach it, what it checks, and whether the code does what the table says. Entry points added since the threat model was last checked, or missing from it, are added.
- **CLAUDE.md "Security", rule by rule** (section 5 lists them), with each rule's evidence in the report.
- **Capabilities:** checked inside every handler, page and REST `permission_callback`, never only on a menu; capabilities, never role names; file management's per-post `edit_post` check for every post it changes.
- **Requests:** POST only, a nonce, full validation and failing closed for every state change; Application Passwords; no `nopriv` hooks; no request data read on public pages.
- **Information disclosure:**
  - `RidePosts` names and links only posts any visitor can read: no draft, scheduled, private or password-protected post, and no post type that isn't public.
  - `.deleted/` files and their random names are never served or listed.
  - Error messages give visitors no paths or internals.
  - API keys appear only where approved.
- **Injection:** stored or reflected script through GPX names, post titles, category names, attributions, settings and shortcode attributes, in PHP output and in JavaScript (including Leaflet popups and tooltips, the ride panel's links and the shortcode reference).
- **Files:** every path confined to `uploads/gpx/`, including rename, move, restore and permanent delete; symbolic links; the `.htaccess` protections.

### I. Data integrity

- **Writes:** atomic and verified; nothing overwritten without confirmation; no silent fixes.
- **File management:** a rename or move that also edits posts either completes fully or leaves every file and post as it was, including when two editors act at once, when a post is edited meanwhile, and when the server stops halfway. Only the matching `gpx-file` or `category` attribute is ever changed.
- **Upload and point reduction:** the post-reduction checks, the timestamp removal guarantee and the GPX writers (PHP and JS write identical files).
- **Settings:** re-validated on read; schema version and migrations; concurrent saves.
- **Declared rules:** every input is checked from its one central definition, never ad hoc, on the server as the authority; the browser rules agree with the server's (CR-03 and CR-28 in December were disagreements).
- **Consistency checks** in CLAUDE.md "Data integrity" are applied wherever input arrives.

### V. Threat to site availability

Measured, not only read. The engineer builds a test site about five times the live blog's size (250 posts, 100 GPX files, plus a 100-ride category; section 9) in Playground and records the figures in the report.

- **Server cost per public page view:**
  - single map: database queries, files read and time added to a page view;
  - **Trip overview:** the `RidePosts` post search (all published posts that mention the shortcode, with their full content, on every view), plus the library lookups for every shortcode found. How the cost grows with the number of posts and rides, and how it behaves without a page cache.
  - Whether any visitor-controlled value can make a page view more expensive. Public pages read no request data, so the expected answer is no; this confirms it.
- **Browser load:** an overview of 100 rides: how many files are fetched at once, total download, memory and drawing time on a mid-range phone, and the 2,000-point simplification while the whole trip is shown. Several maps on one page.
- **Admin cost:** the GPX Files page reads every library file, and the shortcode check reads every post (CR-41 accepted both as growing with the library). Re-measured at the live site's size, so that admin pages stay usable.
- **Limits:** request body limits (upload 32 MB, file management 16 KB, settings 128 KB), point and segment limits, the 100-ride limit, and regular expressions or loops that could run slowly on hostile or huge input.
- **Load on outside services:** tile requests per map and per overview, against the tile providers' usage policies.

## 4. Coding standards

The rules in CLAUDE.md "Engineering standards" and "Architecture rules" that PHPCS, PHPStan, ESLint, Prettier, Stylelint and `tsc` cannot check:

- **Doc comments:** every file has a header; every class, function and method has a doc comment with types, parameters, return value and thrown errors; comments explain **why**; no comment names code that has moved or describes behaviour that has changed.
- **Structure:**
  - small, single-purpose units;
  - pure logic in `assets/js/lib/` and in classes free of WordPress, kept apart from WordPress, DOM and Leaflet glue;
  - PHP: `declare(strict_types=1)`, full types, `final` and `readonly` where possible, dependencies passed in through constructors, hooks registered only in `Plugin`;
  - no global functions or variables apart from the bootstrap.
- **Single definitions:** one definition per setting and input rule; no duplicated logic or wording. `Settings/Labels` is checked as the one source of the settings page's and the shortcode reference's wording.
- **One map, one instance:** unique IDs, no shared mutable state, every DOM query scoped to its container, fullscreen and zoom per instance; the overview and its ride panel follow the same rules.
- **CSS:** the `spr-routes-` prefix; values from custom properties; style-related values exposed as custom properties on each container.
- **Internationalisation:** every user-visible string translatable with the text domain, with translator comments on placeholders; browser strings passed in the JSON data blocks.
- **Accessibility (WCAG 2.2 AA):** labels and accessible names, keyboard access to every control (including drag to zoom and the ride list), focus order and visibility, announcements, contrast (including the new default colour against the chart and the overview's eight track colours).
- **Tests:** every acceptance criterion of 0.8.0–0.10.0 maps to a named test; no test that cannot fail; the security tests required by CLAUDE.md ("Tests for every state-changing handler") exist for the file management route.
- **Dead code** and unused strings.

## 5. Security checks

1. **`docs/security.md`:** a pass through every entry point and every "Out of scope by design" statement (section 3, U).
2. **CLAUDE.md "Security", rule by rule:**
   - users, roles and permissions from WordPress core only; the capability table;
   - smallest attack surface: no public endpoints, read-only public pages, the five conditions for every state-changing request, no outbound requests, no dangerous constructs, `ABSPATH` guards and `index.php` files, CSP-friendly front end;
   - files on the server: writes confined, `.htaccess`, files rebuilt from parsed data, safe server-side XML parsing, uninstall and deactivation;
   - output and data handling: escaping late, untrusted GPX text, Options API only, errors, secrets;
   - dependencies and release: allowlist build, audits.
3. **The `/security-review` skill**, on two targets: the changes since the December review (0.7.1 to 0.10.0, which no security review skill has seen, because the repository had no remote until 0.10.0), and the 0.10.1 fixes.
4. **WordPress.org Plugin Check**, all categories, errors and warnings, AI analysis off, run against the plugin in the local Playground site on WordPress 7.1 and PHP 8.3. Directory-only rules may be ignored and are listed (December: the `Update URI` header, `load_plugin_textdomain`, the missing `readme.txt`).
5. **Dependencies:**
   - `npm run vendor:verify`: vendored files match `vendor.json`;
   - Leaflet 1.9.4 checked against published advisories;
   - `composer audit` and `npm audit` (dev only, but they guard the build);
   - the release zip unpacked and compared with `plugin/`, so nothing dev-only ships.
6. **Repository history:** every commit searched for keys, passwords, tokens and tracks that start or end at a private place.

## 6. Method

1. **Automated:** `npm run check` on `bf36cfc`; Plugin Check; the `/security-review` skill; the dependency and history checks above.
2. **Measurements** for concern V (section 3).
3. **The engineer's line-by-line reading** of every file in scope against sections 3–5, on Opus at high effort, changed files first.
4. **Independent second pass**, as in December: fresh reviewers inside the engineer's session, each starting without the context of having written the code, read the whole scope against sections 3–5. They work directly on the files, so no branch or push is needed. There are five, one per area:
   - PHP access and requests (concern U);
   - PHP files, data integrity and reliability (concerns I and R);
   - server cost and browser load (concern V), using the measurements from step 2;
   - JavaScript and CSS (all concerns, plus the front-end standards);
   - PHP standards, release script and dependencies (section 4 and section 5, item 5).

   Their findings are checked against the code before they are reported, so false alarms are not passed on.

   **One heavy job at a time** (product manager, 2026-12-04): test runs, Playground sites and measurements run one after another, never while several reviewers are working, so the dev machine is not overloaded. The reviewers run after the automated checks and measurements, not alongside them.

   **No extra billing** (product manager, 2026-12-04): everything in this phase runs inside the engineer's session. `/code-review ultra` and any other separately billed run are not used.
5. **Fixes** (section 7), on a branch `review/0.10.1`.
6. **Re-check:** `npm run check`, Plugin Check and the `/security-review` skill on the fixes; the measurements repeated where a fix changed them.

**Findings** are numbered `SR-01`, `SR-02`, …, in the December format (a different prefix, so they never clash with its `CR-` ids). Each has: id, concern (R, U, I, V, or S for standards), severity, file and line, what is wrong, the fix, who decides (Eng or PM) and status.

**Severities** (the December scale, with availability added):

| Severity | Meaning |
|---|---|
| Critical | Exploitable now; able to lose or corrupt data; or able to take the site down |
| High | A security, integrity or availability weakness needing an unusual but realistic condition |
| Medium | A standards breach or weakness with limited effect, including a cost that grows with the site but stays tolerable at its expected size |
| Low | Minor: naming, a missing comment, a small inefficiency |
| Info | Observation; no change needed |

**Critical and High findings** are reported to the product manager as soon as they are found, not at the end, and fixed first.

## 7. Fix policy

- **The engineer fixes without asking** what changes no user-visible behaviour, public interface or stored data: comments, refactoring, duplication, internal hardening, caching that doesn't change what readers see, and tests.
- **Each bug fix starts with a failing test** that reproduces it.
- **Anything that changes behaviour, wording, limits, the public interface, stored data or a security trade-off** is listed for the product manager with options and a recommendation, and waits for approval.
- **Fixes go into 0.10.1.** No new features until the phase is accepted. The deployment checklist (roadmap item 7) starts after acceptance.

## 8. Acceptance criteria

1. Every file in scope is listed in the report with its result for standards and for each of the four concerns.
2. Every entry point in `docs/security.md` and every rule in CLAUDE.md "Security" has a recorded result.
3. Every finding has an id, concern, severity, location, recommendation and status.
4. No Critical or High finding is left open.
5. Every Medium finding is fixed, or deferred by the product manager with a reason.
6. The availability measurements are in the report: server time and database queries for a single map, for an overview of the 75-ride category and for a 100-ride overview on the test site in section 9, and the browser's download, memory and drawing time for that overview on a phone profile, before and after fixes.
7. The independent second pass ran over the whole scope, inside the engineer's session with no extra billing, and each of its findings is listed as confirmed (with an `SR-` id) or not a problem, with the reason.
8. The `/security-review` skill ran on the 0.7.1 to 0.10.0 changes and on the 0.10.1 fixes, and its findings are in the report.
9. WordPress.org Plugin Check passes, apart from directory-only rules, which are listed.
10. `npm run vendor:verify`, `composer audit` and `npm audit` pass; Leaflet 1.9.4 has no open advisory that affects the plugin, or the advisory is reported with options; the 0.10.1 zip contains exactly the files in `plugin/`.
11. The repository history contains no secrets and no private tracks, or the product manager has decided how to deal with any found.
12. `npm run check` passes on 0.10.1, with coverage at or above the targets.
13. `docs/security.md`, `README.md`, `CHANGELOG.md` and `CLAUDE.md` agree with 0.10.1.
14. The patch release is demoed: the report is presented, plus any approved behaviour changes.

## 9. Decisions (product manager, 2026-12-04)

- **No extra billing.** The second pass uses fresh reviewers inside the engineer's session, as in December, over the whole plugin (section 6, step 4). This replaces the earlier questions about `/code-review ultra`.
- **Q1. A: a test site about five times the live blog's size.** The live blog is taken to have 50 published posts and 20 GPX files, with 15 in the largest category. The test site therefore has:
  - **250 published posts**, plus drafts, private and password-protected posts that mention the shortcode, so that `RidePosts` is measured with posts it must skip;
  - **100 GPX files**, with **75 in the largest category**, built from real-size tracks (the Kenting ride as the template);
  - one extra category of **100 rides**, the overview's approved limit, so the worst case the design allows is measured too.

The question as asked:

**Q1. How large should the test site for the availability measurements be?**

- **A. About five times the live blog's size (recommended).** The engineer needs rough figures: the number of published posts, the number of GPX files, and the largest category. Five times leaves room for years of rides and shows how costs grow.
- B. The live blog's current size.
- C. A fixed size the engineer chooses, e.g. 2,000 posts and 300 GPX files, if the live figures are not at hand.

**Estimate:** about 2 days of engineer work including fixes, all within the engineer's session. The real figure depends on what the review finds.
