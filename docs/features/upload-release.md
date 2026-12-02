# Feature set: upload release

**Status:** Approved by the product manager on 2026-12-02, with all seven recommendations in section 8 accepted
**Version target:** 0.3.0. Built, and accepted by the product manager on 2026-12-02.
**Depends on:** single-map viewer (0.2.0, accepted)

## 1. Purpose

Make Sprocketry Routes a complete replacement for GPX Viewer, so GPX Viewer can be switched off. Four parts:

- **A. GPX Files page:** upload a GPX file from a bike computer, reduce its points, check the result before and after, and save it into the GPX library.
- **B. GPX folder protection:** GPX files are always downloaded, never displayed or run, and the admin page checks that this is working.
- **C. List-mode fallback:** `[gpx-view category="…"]` with no file shows a plain list of download links, as decided on 2026-11-30.
- **D. Clash notice:** warn administrators if GPX Viewer and Sprocketry Routes are active at the same time.

## 2. Behaviour

### A. GPX Files page (admin)

**Where:** a top-level admin menu item, **GPX Files**, as in GPX Viewer (see **Q1**). It is visible to editors and administrators (`edit_others_posts`), and every action checks that permission again on the server.

**The page has two sections.**

**1. Upload a track.** The steps follow in order on one page.

1. **Choose a file** (`.gpx`, up to 20 MB). The browser reads it locally; nothing is sent yet.
   - If the file can't be read (not GPX, broken XML, fewer than 2 points, bad coordinates), the page names the problem and goes no further.
2. **Options**, with defaults filled in:
   - **Category:** a list of the site's existing WordPress categories. The folder `uploads/gpx/<category-slug>/` is created when the first file is saved into it.
   - **File name:** starts as the uploaded name, cleaned up as it will be saved (letters, digits, spaces, `._()-`, ending `.gpx`). It can be edited.
   - **Track name:** the `<name>` inside the file. It starts as the file's own track name and can be changed (see **Q2**). It is the name shown in the statistics table.
   - **Point reduction tolerances:** sideways 8 m, elevation 4 m. Each can be changed for this upload, from 0.5 to 50 m (see **Q3**).
   - The preview updates as options change.
3. **Before/after preview.** This is mandatory, because the original is not kept.
   - **Map:** the original track as a thin grey line, with the reduced track over it in the track colour.
   - **Elevation chart:** both profiles overlaid.
   - **Comparison table**, for the original and the reduced file, with the difference:

     | | Original | Reduced | Change |
     |---|---|---|---|
     | Points | 5,214 | 412 | −92 % |
     | File size | 1.2 MB | 31 KB | −97 % |
     | Distance | 42.81 km | 42.66 km | −0.4 % |
     | Elevation gain / loss | 345 / 344 m | 338 / 337 m | −2.0 % |
     | Duration | 5 h 46 min | 5 h 46 min | — |

   - **Verification** (all must pass; otherwise saving is blocked with the reason):
     - the start and end points are unchanged;
     - every removed point lies within the tolerances of the reduced line;
     - the reduced track has no more points than the original.
   - **Warnings**, each with a checkbox to acknowledge it before saving:
     - the distance changed by more than **2 %**, or elevation gain by more than **10 %** (see **Q5**);
     - the data warnings from the viewer: implausible elevation, timestamps going backwards or in the future, impossible speeds, jumps over 1 km, duplicate points, empty segments, partly missing timestamps.
4. **Save.**
   - If a file of that name already exists in that category, saving needs an extra "Replace the existing file" confirmation (see **Q4**). The page shows the existing file's date and size first.
   - On success the page shows the saved file's name, size and point count, and a ready-to-copy shortcode containing only `category` and `gpx-file`.
   - On failure it shows the reason, and nothing is written.

**2. Library.** A read-only list of the GPX files in each category folder: name, size, date and point count, each with a **Copy shortcode** button and a download link. Renaming, moving and deleting files stay in the backlog (see **Q7**).

**What gets saved:**
- The reduced track, rebuilt as a fresh GPX 1.1 file from the parsed data: track name, segments, and each kept point's latitude, longitude, elevation and time, unchanged, plus waypoints (name and position).
- Nothing else from the original file passes through: no extensions, heart-rate data, device names or embedded content.
- The original upload is not kept (decision of 2026-11-30).

### B. GPX folder protection

- When the plugin is activated, and whenever the GPX Files page opens, the plugin writes a marked block (`# BEGIN Sprocketry Routes` … `# END`) into `uploads/gpx/.htaccess`. Anything else already in that file is left alone. The block:
  - stops scripts from running anywhere in the folder;
  - turns off folder listings;
  - serves only `.gpx` files, and refuses every other file type;
  - sends `.gpx` files with the GPX content type, `Content-Disposition: attachment` (always downloaded, never displayed), and `X-Content-Type-Options: nosniff`.

  Each directive is guarded so that a missing Apache module can never break the site.
- **Status check:** the GPX Files page tests one of its own GPX files from your browser (the server makes no outside requests) and shows one of:
  - "Protected";
  - "Not protected", with what is missing, e.g. "files are not forced to download".
- The viewer's map and chart are unaffected, and the download button keeps working.

### C. List-mode fallback

For `[gpx-view category="…"]` with no `gpx-file`:
- **Readers** see a list of the category's GPX files, sorted by name. Each entry shows the file name without `.gpx` and links to the file for download. If the folder is empty or missing, readers see nothing.
- **Editors** also see a notice that the Trip overview map will replace this list later.
- No forms, no page reloads, and no map scripts are loaded for this list.

### D. Clash notice

If GPX Viewer is active at the same time, administrators see a warning on every admin page:
> GPX Viewer and Sprocketry Routes both handle the [gpx-view] shortcode. Deactivate GPX Viewer, and don't delete it, because deleting it removes the whole GPX folder.

Sprocketry Routes still works, but shortcodes may be handled by whichever plugin loaded last.

## 3. Settings and limits

The site-wide settings page is a later release. The defaults below are built in until then.

| Item | Default | Allowed |
|---|---|---|
| Sideways tolerance | 8 m | 0.5–50 m |
| Elevation tolerance | 4 m | 0.5–50 m |
| Largest upload | 20 MB | fixed in this release |
| Most points in an uploaded file | 200,000 | fixed |
| Distance-change warning | 2 % | fixed |
| Elevation-gain-change warning | 10 % | fixed |
| File name | 1–200 characters, letters, digits, spaces and `._()-`, ending `.gpx` | — |
| Track name | 0–200 characters of plain text | — |

## 4. How point reduction works

- **Method:** the Douglas-Peucker method on each segment, using both tolerances. A point is kept if dropping it would move the line more than the sideways tolerance, or move the elevation profile more than the elevation tolerance. This is the method GPX Viewer used (its GPL code may be reused, credited to its author). It is rewritten to our standards and tested on its own.
- **What it never does:**
  - change kept points;
  - move or drop the first or last point of any segment;
  - join or split segments.
- **Speed:** a 5,000-point ride reduces in well under a second in the browser.

## 5. Security and data integrity

- **The save request:**
  - is sent to a REST endpoint that only logged-in users can reach;
  - checks the `edit_others_posts` permission in the handler itself;
  - uses WordPress's REST nonce;
  - accepts POST only, with a size limit.
- **Server-side checks** (the server does its own checks, not just trusting the browser):
  - the category must exist;
  - the file name must match the rules, and the resolved path must lie inside `uploads/gpx/<slug>/`;
  - the file must be well-formed GPX 1.1, parsed with external entities and network access disabled;
  - every coordinate must be in range, with at least 2 points;
  - the point count must be within the limit.
- **Rebuilding:** the server rebuilds the file again from its own parse. Whatever the browser sent, only clean GPX is ever written.
- **Writing:**
  - write to a temporary file in the same folder;
  - parse it back and compare the point count;
  - then rename it into place.
  - An existing file is replaced only when the request explicitly confirms it.
  - On any failure nothing changes, and a temporary file is never left behind.
- **No visitor-facing changes:** the list-mode fallback is read-only, and visitors still can't reach any new endpoint.
- **`.htaccess`:** written only inside `uploads/gpx/`, and only within the plugin's own marked block.

## 6. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**Access**
1. Editors and administrators see the GPX Files page; authors, contributors and subscribers don't, and get "not allowed" if they open its address directly. *(E)*
2. The save endpoint refuses, and writes nothing, for each of these: logged out; author, contributor or subscriber; missing, wrong or expired nonce; GET instead of POST; a body over the size limit. *(U, E)*

**Reading and reduction**
3. Broken, non-GPX, too-few-point and bad-coordinate files are refused in the browser with the reason, and the save button never appears. *(U, E)*
4. With the default tolerances, the real Kenting Loop file and a synthetic 5,000-point ride reduce with every verification passing. *(U, E)*
5. The before/after table shows points, file size, distance, gain/loss and duration for both versions, with changes. *(U, E)*
6. Changing a tolerance updates the preview. Out-of-range tolerances (e.g. 0.4 or 51 m) are refused with the allowed range. *(U, E)*
7. Distance and gain changes above 2 % and 10 %, and each data warning, must be acknowledged before saving is allowed. *(U, E)*

**Property-based tests for point reduction**
8. The output is always valid GPX with the first and last point of each segment unchanged. *(U)*
9. Every removed point lies within both tolerances of the reduced line. *(U)*
10. Kept points are unchanged, and the point count never increases. *(U)*
11. Reducing an already reduced track changes nothing. *(U)*

**Saving**
12. A save writes `uploads/gpx/<category-slug>/<name>.gpx`, creating the folder if needed. The file is GPX 1.1 containing only the track name, segments, kept points and waypoints. *(U, E)*
13. The saved file opens in the viewer with the same figures the preview showed for the reduced version. *(E)*
14. An existing file is replaced only with the confirmation. Without it the save is refused, and the old file is unchanged. *(U, E)*
15. Server-side checks refuse a bad category, a bad file name, path traversal, malformed XML, an XML external entity, out-of-range coordinates and too many points, even when the browser is bypassed. *(U)*
16. A failure at any step leaves no new, changed or temporary file behind. *(U)*
17. After saving, the page shows a minimal shortcode (`category` and `gpx-file` only) that renders the map when pasted into a post. *(E)*
18. Track names containing HTML or script are saved as text and shown as text. *(U, E)*

**Library**
19. The library lists each category's GPX files with name, size, date and point count, and Copy shortcode copies the minimal shortcode. *(E)*

**GPX folder protection**
20. The plugin creates or updates only its own marked block in `uploads/gpx/.htaccess`, leaving any other content untouched. *(U)*
21. The block contains the agreed directives, each guarded by `<IfModule>`. *(U)*
22. The status check reports "Protected" when the headers are right, and names each missing protection otherwise. *(U, E)*

**List mode**
23. `[gpx-view category="…"]` shows readers a name-sorted list of download links for that category, and nothing for an empty or missing folder. *(U, E)*
24. Editors also see the "Trip overview map later" notice, and no map scripts load on the page. *(U, E)*

**Clash notice**
25. With GPX Viewer active, administrators see the warning on admin pages; without it, they don't. *(U)*

**General**
26. No PHP errors, warnings or notices on any test page or admin page. *(E)*
27. Every new string is translatable, and every control is keyboard-operable with an accessible name. *(U, E)*

## 7. Out of scope (backlog or later releases)

- The settings page, including site-wide tolerance defaults and importing GPX Viewer's old settings.
- The shortcode check page.
- Renaming, moving or deleting files (see **Q7**).
- Merging files.
- Privacy trimming and timestamp removal (see **Q6**).
- Uploading several files at once.

## 8. Decisions (product manager, 2026-12-02)

All recommendations were accepted:

- **Q1.** A top-level "GPX Files" admin menu item.
- **Q2.** The track name can be changed on upload.
- **Q3.** Tolerances can be changed per upload, starting from 8 m and 4 m.
- **Q4.** Replacing an existing file is allowed after an explicit confirmation showing the old file's date and size.
- **Q5.** Warn above a 2 % change in distance or a 10 % change in elevation gain.
- **Q6.** Privacy trimming and timestamp removal wait for the following release.
- **Q7.** A read-only library list with Copy shortcode.

**Estimate:** about 3–4 days, including tests to the project's standards.
