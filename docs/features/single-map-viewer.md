# Feature: single-map viewer

**Status:** Approved by the product manager on 2026-11-30, with all six recommendations in section 9 accepted
**Version target:** 0.2.0 (built; awaiting product manager acceptance after the demo)
**Depends on:** tooling and skeleton (0.1.0)

## 1. Purpose

Show one GPX track from the blog's GPX library as an interactive map with an elevation chart, statistics and a download link. It replaces GPX Viewer's display for the existing `[gpx-view category="…" gpx-file="…"]` shortcode, so all 12 published posts keep working without edits.

**Any number of these viewers can appear on one page, each fully independent.** That was the main reason for the rewrite, so it is part of this feature, not a later one.

## 2. Behaviour

### What readers see

Stacked top to bottom, at the full width of the post's content column. This is the same order as today.

1. **Map:**
   - the track drawn as a line;
   - a start marker and an end marker;
   - a marker for each waypoint in the file. Tapping or clicking a waypoint shows its name as plain text.
   - The map opens zoomed to fit the whole track.
2. **Header:**
   - the track title, which is the file name without `.gpx`, as today;
   - a **GPX download button** on the right. The posts' own text refers readers to this button.
3. **Elevation chart:** elevation (vertical) against distance (horizontal), with labelled axes and gridlines.
4. **Statistics table:** name (from inside the GPX file), distance, minimum elevation, maximum elevation, elevation gain, elevation loss, and duration.

### Linked chart and map

This is the signature feature.

- **Mouse:** moving the pointer over the chart shows a vertical line on the chart and moves a dot along the track on the map to the matching point.
- **Touch:** dragging a finger along the chart does the same, without scrolling the page sideways.
- **Keyboard:** the chart can receive focus with Tab. Left and Right arrows move the position in steps of 1 % of the route, and Home and End jump to the start and end. *(Needed for WCAG 2.2 AA.)*
- **Readout:** while the position is shown, a small label next to the line gives the distance and elevation at that point, e.g. "23.4 km · 85 m". The same text is announced to screen readers when the position is moved with the keyboard.
- **Leaving the chart** keeps the dot at its last position, as today.
- **Several viewers on a page:** each chart moves only its own map's dot.

### Map controls

| Control | Position | Behaviour |
|---|---|---|
| Zoom in / out | Top left | Standard Leaflet buttons. |
| Reset view | Top left, below zoom | Returns to the initial fit-to-track view. |
| Map layer switcher | Top right | Choose OpenStreetMap, OpenTopoMap or CyclOSM. This replaces today's two-option switch. |
| Fullscreen | Top right | The map fills the screen. A **chart button** shows or hides the elevation chart as a panel along the bottom. Esc or the button exits. |
| Scale bar | Bottom left | In km or miles, following the distance unit. |
| Attribution | Bottom right | Required credit for Leaflet and the current map provider. |

**Scrolling past maps.** The map does not zoom when a reader scrolls the page with the mouse wheel. Zooming uses Ctrl + scroll (⌘ + scroll on a Mac). On touch screens, one finger scrolls the page and two fingers move the map. When a reader scrolls or swipes over the map without the modifier, a short hint appears over it, such as "Use Ctrl + scroll to zoom the map" or "Use two fingers to move the map". Pinch zoom and the zoom buttons always work.

All controls have accessible names and work with the keyboard.

### Editors

Editors are logged-in users who can edit the post. They see everything readers see, plus a notice above the viewer when there's a problem (see section 5). Readers never see technical details.

## 3. Settings and shortcode attributes

### Resolution

Each setting is decided in three layers, and a later layer wins:

1. built-in default;
2. site-wide setting;
3. shortcode attribute.

**The site-wide settings page is a separate, later feature.** Until it exists, viewers use the built-in defaults below, overridden only by shortcode attributes. The resolution code is built now, so the settings page only needs to plug in.

### Shortcode

`[gpx-view category="<category>" gpx-file="<file.gpx>" …optional attributes…]`

| Attribute | Meaning | Built-in default | Allowed values | If invalid |
|---|---|---|---|---|
| `category` | WordPress category name or slug (**required**) | none | an existing category | Error (section 5) |
| `gpx-file` | File in that category's GPX folder, including `.gpx` (**required** for this feature) | none | an existing `.gpx` file; no path parts | Error (section 5) |
| `color` | Track colour (existing attribute) | `#00ff00` (see **Q1**) | `#rgb` or `#rrggbb` | Use the default and notify editors |
| `width` | Track line width in px (existing attribute) | `5` | whole number 1–20 | Same |
| `map-height` | Map height in px | `400` | whole number 150–1200 | Same |
| `tiles` | Initial map layer | `osm` | `osm`, `opentopomap`, `cyclosm` | Same |
| `distance-unit` | Distance unit | `km` | `km`, `mi` | Same |
| `elevation-unit` | Elevation unit | `m` | `m`, `ft` | Same |
| `min-elevation-span` | Smallest vertical range of the chart, so flat rides don't look mountainous | `10` (in the elevation unit) | whole number 1–1000 | Same |
| `chart` | Show the elevation chart | `yes` | `yes`, `no` | Same |
| `stats` | Show the statistics table | `yes` | `yes`, `no` | Same |
| `download` | Show the download button | `yes` | `yes`, `no` | Same |

New attribute names use hyphens, matching the existing `gpx-file`. **Q6** asks you to approve these names, because they become part of the public interface.

## 4. Calculations

All figures come from the GPX file. Nothing is fetched from outside services.

- **Track points used:**
  - track points (`trk`) when the file has them;
  - otherwise route points (`rte`).
  - Waypoints (`wpt`) are markers only.
  - Segments are drawn as separate lines.
- **Distance:** the great-circle distance between consecutive points, summed within each segment. **The jump between the end of one segment and the start of the next is not counted** (see **Q4**).
- **Elevation gain and loss:** the sum of every rise and every fall between consecutive points with elevation, with no smoothing (see **Q3**). This matches how the current plugin calculates them, so posts show the same figures.
- **Minimum and maximum elevation:** taken over all points that have an elevation.
- **Duration:** the time from the first timestamp to the last, shown as hours and minutes (e.g. "5 h 46 min").
- **Number format:** follows the site language (e.g. "42.8 km" for English (Australia)), with one decimal place for distance and whole numbers for elevation. This replaces the old forced decimal comma ("42,8 km").
- **Unit conversion:** 1 mi = 1.609344 km and 1 ft = 0.3048 m.
- **Chart drawing:** at most 1,000 points are drawn, evenly spaced by distance, so large files stay fast. The linked dot always uses the full-resolution track.

## 5. Edge cases and failure behaviour

**Readers** see a short message in a box the size of the map, never a broken page. **Editors** also see a notice that names the cause and the fix.

| Situation | Reader sees | Editor notice also says |
|---|---|---|
| `category` missing or not found | "This route map is unavailable." | Which category, and that it doesn't exist |
| `gpx-file` missing, not found, or containing path parts | Same | Which file, and where it was looked for |
| `category` given without `gpx-file` (list mode) | Handled by a separate feature, the list-mode fallback | — |
| File too large (over 20 MB) | Same | The size and the limit |
| File isn't valid GPX, or has fewer than 2 track or route points | Same | The validation error |
| No elevation data | Map, header and statistics. The chart is replaced by "No elevation data in this track", and elevation statistics show "—". | — |
| No timestamps | Duration shows "—" | — |
| Reasonableness warnings (see CLAUDE.md, "Data integrity"): elevation out of range, timestamps going backwards, impossible speeds, big jumps | The viewer works normally | Each warning, with its position along the track |
| Map tiles fail to load | Track, chart, statistics and download all still work on a blank background | — |
| JavaScript disabled or failed | The title and a plain **Download GPX** link | — |
| Same file shown twice on one page | Two independent viewers | — |
| Invalid optional attribute | Viewer uses the default for that attribute | Which attribute, the value given, and the allowed values |

## 6. Security and data integrity

- **Server-side checks on every page view.** All attributes are validated on the server. The file path is resolved and must lie inside `uploads/gpx/<category-slug>/`. Each file is checked to exist, end in `.gpx` and stay within the size limit.
- **The server doesn't read or parse GPX content during page views.** The browser parses the file. That keeps page loads cheap and gives a public page no server-side parser to attack. Uploads, a later feature, are validated in full on the server.
- **Text from GPX files is treated as untrusted** and is only ever inserted as plain text, including waypoint pop-ups.
- **Page output:** the page carries only the validated settings (in a JSON data block) and a public file URL. Whether the viewer is an editor is decided on the server, and only editor pages include notices.
- **No request parameters are read, and nothing is written.**
- **Runtime dependency:** Leaflet 1.9.4, copied in from its official release and recorded with checksums in `docs/dependencies.md` (approved in scope). I recommend writing our own small GPX reader instead of adding the Leaflet GPX add-on, so there are fewer dependencies and full control over validation. That means no extra dependency needs approving.

## 7. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**Compatibility**
1. Each of the 12 existing shortcode forms (`category` + `gpx-file`, with or without `color`/`width`) renders a viewer for the right file. *(U, E)*
2. A post with no optional attributes shows the built-in defaults. *(U)*
3. `color` and `width` given in a shortcode override the defaults for that viewer only. *(U, E)*

**Display**
4. The map shows the track, start and end markers, and one marker per waypoint, and opens fitted to the track. *(E)*
5. The header shows the file name without `.gpx` and a working download button that downloads that exact file. *(E)*
6. The statistics table shows name, distance, minimum and maximum elevation, gain, loss and duration, calculated as in section 4. *(U for the figures, E for the display)*
7. Figures use the site's number format and the chosen units. *(U)*
8. `chart="no"`, `stats="no"` and `download="no"` each hide only their own part. *(U, E)*

**Linked chart and map**
9. Moving the pointer across the chart moves the dot to the point at that distance along the track. *(U for the mapping, E for the behaviour)*
10. Dragging a finger on the chart at phone width moves the dot, and the page doesn't scroll sideways. *(E, phone viewport)*
11. With the chart focused, the arrow keys, Home and End move the dot as described in section 2. *(E)*
12. **Two viewers on one page:** hovering one chart moves only its own map's dot, and both work fully. *(E)*
13. **The same file twice on one page:** both viewers work independently. *(E)*

**Controls**
14. Reset view returns to the initial view after zooming and panning. *(E)*
15. The layer switcher changes between the three map providers, and `tiles` sets the initial layer. *(E)*
16. Fullscreen fills the screen with the map, the chart button shows and hides the chart, and Esc exits. Only that viewer goes fullscreen. *(E)*
17. The scale bar follows the distance unit. *(E)*
18. Every control has an accessible name and can be operated with the keyboard. *(E)*

**Failure behaviour**
19. Each failure in section 5 shows the reader message, and editors see the right notice. *(U, E)*
20. A file with no elevation shows the map and statistics with "—", plus the no-elevation message. *(U, E)*
21. Blocked map tiles leave the track, chart, statistics and download working. *(E)*
22. With JavaScript disabled, the title and download link still work. *(E)*
23. Readers never see editor notices. *(U, E)*

**Security and data integrity**
24. Out-of-range, wrong-type, empty and hostile values for every attribute fall back to the default and raise an editor notice. *(U)*
25. A `gpx-file` or `category` that tries to reach outside the GPX folder (`..`, slashes, absolute paths, NUL bytes) is rejected. *(U)*
26. Waypoint and track names containing HTML or script are displayed as text. *(U, E)*
27. Page output contains no server file paths. *(U)*
28. No PHP errors, warnings or notices appear on any test page. *(E)*

32. While the position is shown, the readout gives the distance and elevation at that point in the chosen units, and it's announced to screen readers when the position moves by keyboard. *(U, E)*
33. Plain mouse-wheel scrolling over a map scrolls the page and shows the hint, while Ctrl + scroll zooms the map. *(E)*

**Calculations (property-based tests)**
29. Distance never decreases along the track, and the total equals the sum of the segment distances. *(U)*
30. Gain minus loss equals the last elevation minus the first. *(U)*
31. Converting units and back loses less than 0.1 %. *(U)*

## 8. Out of scope

Each of these is a separate feature or in the backlog:

- **Site-wide settings page.** This is the next feature. Until then, built-in defaults apply.
- **List-mode fallback** (`category` without `gpx-file`) and the Trip overview map.
- **Upload and point reduction,** the shortcode check page and file management.
- **Backlog items:** gradient colouring, two-way hover, kilometre markers, lazy loading, moving time, sensor data and photo markers.

## 9. Decisions (product manager, 2026-11-30)

All recommendations were accepted:

- **Q1.** The built-in default track colour stays bright green (`#00ff00`), width 5.
- **Q2.** Maps zoom only with Ctrl (or ⌘) + scroll, and move with two fingers on touch screens, with a hint shown over the map. Included in this feature.
- **Q3.** Elevation gain and loss are the raw sum of every rise and fall, as today.
- **Q4.** Gaps between segments are not counted in distance.
- **Q5.** The hover readout is included in this feature (criterion 32).
- **Q6.** The attribute names in section 3 are approved.
