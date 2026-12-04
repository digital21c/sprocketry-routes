# Feature: the Trip overview map

**Status:** Approved by the product manager on 2026-12-04, with all recommendations in section 7 accepted (Q1 A, Q1a A, Q2 A, Q3 A, Q4 A, Q5 A, Q6 A)
**Version target:** 0.10.0
**Depends on:** 0.9.0 (accepted)
**Replaces:** list mode's download links (CLAUDE.md, "List mode", option C)

## 1. Purpose

A cycling trip on the blog is a category of GPX files, one file per ride. A day can have several rides; a ride is whatever one GPX file holds. Today `[gpx-view category="…"]` with no file shows only a list of download links. This release turns that shortcode into the **Trip overview map**:

- every ride of the trip on one map, each in its own colour;
- the list of rides beside it;
- picking a ride highlights it, shows its elevation chart and statistics, and links to its post;
- **All rides** returns to the whole trip at any time.

No published post uses list mode yet (checked on 2026-11-30), so the change affects only posts written from now on, such as a trip summary post.

## 2. Behaviour

### The shortcode

- `[gpx-view category="GPX Cycling Taiwan"]` shows the overview of every GPX file in that category's folder. Nothing else changes about how the category is named (name or slug).
- **Rides** are the category's files, one ride per file, in file-name order. This is the order the GPX Files page already uses. File names start with the date (`2026-04-23_Kenting_Loop.gpx`), so this is the order of the trip. Ride 1 is the first file.
  - **Several rides on one day** share the date and sort by the rest of the name, so `2026-04-23_a_Morning.gpx` comes before `2026-04-23_b_Afternoon.gpx`. Naming them so keeps them in order; the rename action on the GPX Files page can fix an existing name.
  - Rides are numbered, not grouped by date: the times in a file can't be relied on, because they are removed on upload by default (0.6.0).
- **Ride names** are the file names without `.gpx`, as on single maps.

### What the reader sees (Q2, Q3)

- **The map** shows every ride's track, each in its own colour (Q5), with a small ride number at each ride's start. Colour is never the only cue: the numbers match the list (WCAG 2.2, 1.4.1). Start and finish markers are drawn for the whole trip, not for each ride.
- **The list of rides** is beside the map on wide screens and below it on phones. Each row shows:
  - a colour swatch and the ride number;
  - the ride's name, distance and climbing;
  - a link to the ride's post (Q1);
  - a download link, if downloads are switched on.
- **Trip totals** above the list: the number of rides, the total distance and the total climbing.
- **Before a ride is picked**, the map fits the whole trip and no chart is shown. A short line says "Choose a ride to see its elevation profile."

### Picking a ride (Q4)

- Picking a ride, by its row in the list or by clicking its track on the map:
  - keeps that ride in its colour and draws the other rides fainter;
  - fits the map to that ride;
  - shows the ride's elevation chart and statistics below the map.
- The chart is the same as on a single map: hover and touch move the dot, two-way hover, the readout, gradient colours, drag to zoom, the km/mi switch and the text summary.
- Distance markers and direction arrows are drawn on the picked ride only, so the overview stays uncluttered.
- **Going back to the whole trip:** an **All rides** button above the list, shown while a ride is picked, returns in one step to every ride on the map, the whole-trip view and no chart. Picking the same ride again, or pressing Escape in the list, does the same. Picking another ride switches straight to it.
- The picked ride is never saved or put in the page address. Reloading shows the whole trip.

### Rides that can't be shown

- **A file with errors** (one a single map would refuse, such as one with fewer than 2 points): readers see the ride's row without figures or a track, with a "Route not available" note. Editors see which file and why, as on single maps. The other rides still work.
- **Too many files:** at most 100 rides per overview. Editors see a notice; readers see the first 100.
- **An empty category:** readers see nothing; editors see a notice.

### Without JavaScript

The list is written into the page by the server, so readers without JavaScript still get each ride's name, download link and post link, as list mode gives them today.

## 3. Settings and attributes

- **No new settings or attributes** (Q5 A, Q6). The overview uses the site-wide settings, presets and per-shortcode overrides like a single map: `map-height`, `tiles`, `distance-unit`, `elevation-unit`, `min-elevation-span`, `chart`, `stats`, `download`, `markers`, `scroll`, `gradient`, `gradient-track`, `distance-markers`, `arrows`, `unit-switch`, `width` and `preset`.
- **`color`** doesn't apply, because each ride has its own colour. An overview shortcode with `color` shows editors a notice; readers see the map as normal.
- **The ride colours** are a fixed palette of 8 colours that people with colour-blindness can tell apart, repeating after ride 8. They are emitted as CSS custom properties (`--spr-routes-ride-1` … `--spr-routes-ride-8`), so the theme can change them.
- **Copy overview shortcode** (Q6): each category on the GPX Files page gets a button that copies `[gpx-view category="…"]`, like the per-file Copy shortcode button.
- **Admin wording:** the editor notice "This list of download links will be replaced by the Trip overview map…" goes. The GPX Files page's "Used by" column and the rename, move and delete forms say "trip overview" where they now say "list of the category's files".

## 4. Data integrity and security

- **No new endpoints, requests or stored data.** The page reads the category's files from the GPX folder, as list mode does now, and the browser loads them like a single map's file.
- **Post links (Q1, Q1a):** the server finds each file's post by scanning posts for a single-map `[gpx-view]` shortcode that shows that file. This is the same scan as the GPX Files page's "Used by" column (0.8.0).
  - Only **published, public** posts are linked. Drafts, scheduled, private and password-protected posts are never linked or named.
  - **A ride shown on several posts** (Q1a): the oldest published post is linked, normally the ride's own report; later posts that reuse the map, such as a summary, aren't. The overview's own post and other overview posts are never linked.
  - The scan runs at render time, like the settings, so a new ride's post is linked as soon as it is published. It reads no request parameters.
- **Text from GPX files and post titles** is escaped on the server and inserted with `textContent` in the browser, never as HTML.
- **Files are re-checked when read**, as on single maps: the browser parses each file with the same checks, and a file that fails them is skipped (see "Rides that can't be shown").
- **Limits:** 100 rides per overview. The map draws each ride's track simplified to at most 2,000 points while the whole trip is shown; the picked ride is drawn in full.

## 5. Out of scope

- A chart of the whole trip joining the rides end to end (Q3 B; could come later).
- Choosing or reordering rides, or combining several categories in one overview.
- Merging files, photos, and the climb list (deferred long term).
- Trip-level download of all files in one zip (the server would have to build files).

## 6. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**The overview**

1. `[gpx-view category="…"]` shows every GPX file in the category on one map, one colour per ride, with ride numbers on the map matching the list. *(U, E)*
2. Rides are in file-name order; ride names are the file names without `.gpx`. *(U)*
3. The list shows each ride's colour, number, name, distance and climbing, with trip totals (rides, distance, climbing) that add up to the rides' figures. *(U)*
4. The list is beside the map on wide screens and below it on phones. *(E)*

**Picking a ride**

5. Picking a ride from the list or the map keeps it in its colour, draws the others fainter, fits the map to it, and shows its chart and statistics. *(U, E)*
6. The picked ride's chart works as on a single map (hover, two-way hover, gradient, zoom, km/mi), with distance markers and arrows on that ride only. *(E)*
7. All rides, picking the same ride again, or Escape in the list returns to the whole trip in one step; picking another ride switches to it; reloading shows the whole trip, and the page address never changes. *(U, E)*
8. Every control works with the keyboard alone and on a phone, has an accessible name, and the picked ride is announced. *(U, E)*

**Links**

9. Each ride links to the oldest published, public post that shows its file as a single map (or as Q1a decides); drafts, scheduled, private and password-protected posts are never linked or named. *(U, E)*
10. Without JavaScript, readers get each ride's name, download link and post link. *(E)*

**Settings**

11. Site-wide settings, presets and shortcode overrides apply as on a single map; `color` gives editors a notice and changes nothing. *(U)*
12. The GPX Files page has a Copy overview shortcode button for each category, which copies only `[gpx-view category="…"]`. *(U, E)*

**Robustness and isolation**

13. A file with errors shows "Route not available" in its row, editors see why, and the other rides still work; an empty category shows readers nothing and editors a notice; more than 100 files shows the first 100 and an editor notice. *(U, E)*
14. An overview and single maps on the same page work independently. *(E)*
15. Tiles failing doesn't stop the overview, the list or the charts. *(E)*
16. Every new string is translatable, and the page shows no errors in the browser console. *(U, E)*

## 7. Decisions (product manager, 2026-12-04)

All recommendations accepted: Q1 A, Q1a A, Q2 A, Q3 A, Q4 A, Q5 A, Q6 A. The limits in this note (100 rides per overview, 2,000 points per ride while the whole trip is shown, 8 colours) are approved with it. On review the product manager asked for "rides" rather than "days", since a day can have several rides, and for the way back to the whole trip to be explicit.

The questions as asked:

**Q1. Link each ride to its post?**
- **A. Yes, automatically: each ride links to the published post that shows its file as a single map (recommended).** No extra work when writing posts, and nothing unpublished is ever revealed.
- B. No post links; the list has only names and downloads.

**Q1a. A ride shown on several posts: which post is linked?**
- **A. The oldest published one (recommended).** That is normally the ride's own report; a later post that reuses the map (a summary, a "best of") is usually not where readers should go first.
- B. All of them, each by its title, under the ride's name. Nothing is hidden, but a much-reused ride makes the list long.
- C. The newest published one.

**Q2. Where does the list of rides go?**
- **A. Beside the map on wide screens, below it on phones (recommended).** You can see the rides and the map together, as the backlog describes.
- B. Always below the map. Simpler, and the map keeps the full width.

**Q3. What does the overview show before a ride is picked?**
- **A. All rides on the map, the list with trip totals, and no chart until a ride is picked (recommended).**
- B. A chart of the whole trip, joining the rides end to end, with the ride boundaries marked. About half a ride more.
- C. Ride 1 picked, with its chart.

**Q4. What happens when a ride is picked?**
- **A. The map fits that ride, the other rides are drawn fainter, and the ride's chart and statistics appear below (recommended).** It works like a single map of that ride, with the rest of the trip for context.
- B. The ride is highlighted and its chart appears, but the map doesn't move.

**Q5. Ride colours?**
- **A. A fixed palette of 8 colour-blind-safe colours, repeating, which the theme can change through CSS (recommended).** Nothing to set up.
- B. A palette setting on the settings page, also settable in presets and per shortcode. About 2 hours more, and one more setting.

**Q6. A Copy overview shortcode button on the GPX Files page?**
- **A. Yes, one per category (recommended).** Writing a trip summary post then needs no typing.
- B. No; type the shortcode by hand.

**Estimate:** about 2 days of developer work, including tests to the project's standards. Q3 B adds about half a day; Q5 B about 2 hours.
