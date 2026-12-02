# Feature: shortcode check page

**Status:** Approved by the product manager on 2026-12-02, with all five recommendations in section 7 accepted
**Version target:** 0.5.0
**Depends on:** settings release (0.4.0, accepted)

## 1. Purpose

One page that lists every problem with every `[gpx-view]` map on the site, so you can find and fix them without opening each post. Today a problem is only visible as the editor notice on the post itself, so you only see it if you happen to visit that post while logged in.

This completes the "shortcode check" promised in CLAUDE.md ("Data integrity", Shortcodes). It is the natural follow-up to 0.4.0: disabling a provider or deleting a preset can leave old posts with a fallback notice, and this page is where you find them all.

## 2. Behaviour

### Where

**GPX Files → Shortcode check** (see **Q1**). Editors and administrators can use it (`edit_others_posts`, approved on 2026-11-30). The page is read-only: it never changes a post or file.

### What is checked

Every `[gpx-view]` shortcode in the content of every post and page (any post type) whose status is published, scheduled, draft, pending or private (see **Q2**). Trashed posts and revisions are not checked. Only posts the current user may edit are listed.

Each map is checked **exactly as when the post is shown**: the same code finds the file, resolves the settings and produces the same messages as the editor notice on the post. The page and the notice can never disagree.

| Severity | Meaning | Examples |
|---|---|---|
| **Error** | Readers see "This route map is unavailable." | unknown category; file not found; file name with folders or without `.gpx`; empty or oversized file; a file that is not valid GPX |
| **Warning** | The map works but falls back to another value | invalid attribute value (e.g. `width="99"`); misspelt attribute (e.g. `colour`); an old GPX Viewer attribute (e.g. `step_min`); unknown preset; a disabled or deleted provider in `tiles="…"` |
| **Data** | The GPX file itself looks wrong (see **Q3**) | implausible elevation or speed; timestamps backwards or in the future; long untimed gaps; empty segments |
| **Note** | Nothing is broken, but you may want to act | `[gpx-view]` with no attributes (the old track editor); list mode, which the Trip overview map will replace |

A file used by several maps is checked once, and its problems are shown on each map that uses it.

### Page layout

- **Summary line**, e.g. "Checked 14 posts with 19 maps: 1 error, 3 warnings, 2 data problems." When there are no problems: "No problems found."
- **One row per map with problems**, grouped by post, worst first:
  - post title, linked to its editor, plus a View link and the post's status (e.g. Draft);
  - the shortcode as written (shortened if long);
  - each problem, with its severity, as one line of text.
- **"Show maps without problems too"** tick box, off by default. Ticked, the page lists every map: a full inventory of which posts use which files. It switches in the browser, with no page reload or request parameters.
- **Unused GPX files** section (see **Q4**): files in `uploads/gpx/` that no post uses, with their category, size and date. For information only; nothing is deleted.
- A **Check again** button reloads the page. Results are worked out each time the page opens; nothing is stored.

### Edge cases

- **Escaped shortcodes** (`[[gpx-view …]]`, WordPress's way of showing a shortcode as text) are ignored, as WordPress does.
- **Malformed shortcodes** (e.g. an unclosed quote) are read the way WordPress reads them, and any resulting problem is reported like any other.
- **Hostile text** in post titles, shortcodes or file contents is shown as plain text.
- **Shortcodes outside post content** (widgets, block templates, reusable blocks) are not checked. They are listed under section 5.
- **Many posts:** the blog has about 12 posts using `[gpx-view]` today. The page is designed for up to 1,000 maps; above that it says so and shows the first 1,000.

## 3. Settings and attributes

None. No new shortcode attributes, options or stored data.

## 4. Data integrity and security

- **Read-only:**
  - no forms;
  - no state-changing requests;
  - no new REST routes or admin-post handlers.
- **Access:**
  - `edit_others_posts` is checked in the page itself, not just the menu;
  - each post is listed only if `current_user_can( 'edit_post', $id )`.
- **No request input:** the page reads no `$_GET` or `$_POST` values; the "show all" switch works in the browser.
- **Escaping:** post titles, shortcode text and messages are escaped at output. GPX text in data warnings is inserted with `textContent`.
- **Files:** read only through the existing library code, which keeps every path inside `uploads/gpx/`.
- **No server requests to anything outside the site.** If **Q3** option A is chosen, the browser fetches the site's own GPX files, as any map page already does.

## 5. Out of scope

- Fixing problems from this page (editing shortcodes, renaming files). You fix them in the post editor or on the GPX Files page.
- Shortcodes in widgets, templates or reusable blocks.
- A problem count in the admin menu, or an e-mail or dashboard alert (see **Q5**).
- Deleting unused files. That belongs to file management (priority #7).

## 6. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**Access**
1. Editors and administrators see GPX Files → Shortcode check. Authors and below don't, and are refused by direct address. Logged-out visitors are sent to the login page. *(E)*
2. A post the current user may not edit is not listed. *(U)*

**Finding shortcodes**
3. Every `[gpx-view]` in published, scheduled, draft, pending and private posts and pages is checked. Trashed posts and revisions are not. *(U, E)*
4. Escaped `[[gpx-view]]` shortcodes are ignored. *(U)*
5. Shortcodes are read with WordPress's own parser, so the page reads attributes exactly as the post does. *(U)*

**Reporting**
6. Each error type in the table (unknown category, missing file, bad file name, empty, oversized or invalid file) is listed as an error, with the same message as the editor notice on the post. *(U, E)*
7. Each warning type (invalid value, unknown attribute, unknown preset, disabled or deleted provider) is listed as a warning, with the same message as the editor notice. *(U, E)*
8. A bare `[gpx-view]` and list mode are listed as notes. *(U)*
9. Data problems in a GPX file are listed for every map using that file, and the file is checked once. *(U, E)*
10. The summary counts posts, maps and problems by severity. With no problems it says "No problems found." *(U, E)*
11. Rows are grouped by post and sorted worst first. Each links to the post's editor and to the post. *(U)*
12. "Show maps without problems too" lists every map, without a reload. *(E)*
13. Unused GPX files are listed with category, size and date; files used by any checked post are not. *(U, E)* (if **Q4** is accepted)

**General**
14. The page changes nothing: no option, post or file is written, and the page has no forms that post. *(U, E)*
15. Hostile text in titles, attributes and GPX names is shown as plain text. *(U, E)*
16. No PHP errors, warnings or notices on the page. *(E)*
17. The page is keyboard-operable, the table has headers, and severities are given in text as well as colour (WCAG 2.2 AA). *(E)*

## 7. Decisions (product manager, 2026-12-02)

All recommendations were accepted: **Q1** A, **Q2** A, **Q3** A, **Q4** A, **Q5** A.

The questions as asked:

**Q1. Where should the page live?**
- **A. GPX Files → Shortcode check (recommended).** Its users are the GPX Files users (editors), and it sits next to the library it checks.
- B. Tools → GPX shortcode check.
- C. A tab on the GPX Files page itself.

**Q2. Which posts are checked?**
- **A. Published, scheduled, draft, pending and private (recommended).** Catches problems before a draft goes live. Each row shows the status.
- B. Published only.

**Q3. Should GPX file contents be checked (the "Data" row)?**
- **A. Yes, in the browser, with the same checks the map and the upload preview use (recommended).** The page then matches the post notices exactly. Each file used is downloaded once when the page opens; the library is small.
- B. No: only shortcode and file problems (category, file exists, valid GPX). Faster, but data warnings stay visible only on the posts.

**Q4. Should the page list unused GPX files?**
- **A. Yes, for information only (recommended).** It shows uploads you forgot to put in a post, and prepares for file management (priority #7). Small extra cost.
- B. No: problems only.

**Q5. Should problems be flagged outside the page?**
- **A. No, only on the page (recommended).** A count in the admin menu would mean checking every post on every admin page load.
- B. Show a problem count in the GPX Files menu, worked out at most once an hour and stored briefly.

**Estimate:** about 1½ days of developer work, including tests to the project's standards.
