# Feature set: viewer polish

**Status:** Approved by the product manager on 2026-12-03, with all eight recommendations in section 7 accepted; revised after the demo (section 2A); **accepted** on 2026-12-03 as 0.7.0
**Version target:** 0.7.0 (one release for the whole set)
**Depends on:** 0.6.0 (accepted)
**Followed by:** the full code review phase (`docs/features/code-review.md`), deferred until after this set

## 1. Purpose

Make each map easier to read and use, for every reader, without editing posts. Five features from the active priority list (chosen by the product manager on 2026-12-03):

| # | Feature | What a reader gets |
|---|---|---|
| A | Gradient colouring (#6) | The chart shows how steep each part of the route is; optionally the track on the map too |
| B | Distance markers and direction arrows (#8) | "5", "10", "15"… along the track, and arrows showing which way the ride went |
| C | Two-way hover (#9) | Pointing at the track on the map moves the chart's marker and readout |
| D | Units switch (#10) | A button on each map to change between kilometres/metres and miles/feet |
| E | Chart text summary (#11) | Screen-reader users get the shape of the route in words |

All five work on any number of maps on a page, each map independently (CLAUDE.md, "One map, one instance"). Each can be set site-wide, in a preset or per shortcode, like every other display option.

## 2. Behaviour

### A. Gradient colouring

Revised by the product manager on 2026-12-03, after the first demo: gradient display is now a toggle, off by default; sections are 200 m; and the bands adapt to each ride.

- **Gradient** is the climb or descent over a stretch of road, as a percentage: **rise ÷ horizontal run** (the tangent, as on road signs). It is worked out from the file's positions and elevations over sections of about **200 m**, because point-to-point gradients from GPS elevation jump wildly. The file itself is never changed; this is display only (elevation smoothing stays out of scope).
- **The toggle:** a small button above the chart with a striped-hill icon and the word "Gradient", shown pressed when on. It switches the chart's gradient colours and legend on and off for that map, and the track's gradient colours too when the track is coloured (`gradient-track="yes"`). It **starts off** unless the `gradient` setting says otherwise.
- **With the toggle on**, the area under the elevation line is coloured by band, with a legend below the chart and a note under the legend: "Gradients are worked out over 200 m sections." (in the map's units: "656 ft" in imperial).
- **The bands adapt to the ride.** Seven bands:

  | Band | Range | Colour |
  |---|---|---|
  | Steep descent | the steepest sixth of the descending distance | deep blue |
  | Descent | the next third | blue |
  | Gentle descent | the gentlest half, from −2 % | light blue |
  | Flat | **fixed:** −2 to 3 % | green |
  | Gentle climb | the gentlest half of the climbing distance, from 3 % | gold |
  | Climb | the next third | deep orange |
  | Steep climb | the steepest sixth | bright red |

  - The climbing sections (steeper than 3 %) are sorted by gradient and laid end to end by **distance**; each section goes in the band where its middle falls (half, then a third, then a sixth of the climbing distance). The descending sections (steeper than −2 %) are treated the same way. Sections of equal gradient are never split between bands. Because whole sections are placed, the shares are approximate: on the Kenting Loop they come out at 50 / 32 / 18 % for climbs.
  - The legend shows **this ride's** ranges, for example "Climb (5–8%)", and leaves out bands the ride never uses (for example, no descent bands on a ride that only climbs). The same colour can therefore mean different gradients on different rides; the legend always says which.
- **The readout** (hovering, touching or using the keyboard on the chart) always includes the gradient, whether the toggle is on or off: "23.4 km · 85 m · 6%".
- **Accessibility:** colour is never the only cue. The readout and the text summary (E) give the gradient in words, and the legend names the bands and their ranges. Every colour keeps 3:1 contrast against the chart background. To red-green colour-blind readers the green (flat) and the warm colours can look alike; for them the legend, the readout and the text summary carry the meaning. The toggle is a focusable button with an accessible name, and its pressed state is announced.
- **Files without elevation** show no toggle, no gradient colours and no legend, as today's "No elevation data in this track." message.

### B. Distance markers and direction arrows

- **Distance markers** (on by default, see **Q4**): small labels on the track at whole distances: every 1, 5, 10 or 50 km (or miles), chosen from the zoom level so they never crowd. They follow the map's units (D). They are labelled for screen readers ("10 km") but are not keyboard stops, so tabbing through a map stays short.
- **Direction arrows** (on by default, see **Q4**): small arrowheads along the track, pointing the way the ride went, spaced so there are a handful at any zoom level. Useful on loops, such as the Kenting Loop, where start and finish are the same place.
- **They always stand out from the route** (changed by the product manager on 2026-12-03): distance markers are white labels with dark text and a dark border, and arrows are dark arrowheads with a white outline, so both contrast with any track colour, any gradient band and the map. They never cover the start and finish markers, and arrows keep clear of the distance markers.

### C. Two-way hover

- **Mouse:** moving the pointer near the track (within about 20 pixels) moves the chart's marker and readout to the nearest point, and the position dot on the map follows. Moving away leaves the last position, as the chart does today.
- **Touch** (see **Q6**): tapping on or near the track jumps the chart marker there. Dragging still moves the map as today.
- **Several track segments, or a track crossing itself:** the nearest point to the pointer wins; on a tie, the one first along the route.
- Maps without a chart (chart switched off, or no elevation) show the position dot only.
- The existing chart-to-map hover is unchanged; it is the feature you value most, and it stays the primary interaction.

### D. Units switch

- **A small "km / mi" button** in each map's controls (shown by default, see **Q5**). Pressing it changes **that map** between metric (km and m) and imperial (miles and ft): the statistics, the chart axes and readout, the distance markers, the map scale bar and the text summary.
- **Where the map starts:** the map's own setting (site-wide, preset or `distance-unit`/`elevation-unit` in the shortcode), as today.
- **Remembering the choice:** see **Q5**. The recommendation stores nothing.
- **Keyboard and screen readers:** the button is a normal, focusable button whose name says what it does ("Show distances in miles"), and its pressed state is announced.

### E. Chart text summary

- **A text description** of the chart for screen-reader users, linked to the chart so it is read with it, and kept up to date when the units change. For example:

  > Elevation profile of 42.8 km. Starts at 12 m and finishes at 14 m. Lowest point 3 m at 18.2 km; highest point 245 m at 31.6 km. Total climb 338 m, total descent 337 m. Steepest section 11 % at 30.9 km.

- **Visible or hidden:** see **Q7**. The recommendation is hidden from sight, read by screen readers.
- The chart's existing keyboard control (arrow keys move along the route) is unchanged.

## 3. New settings and shortcode attributes

These need your approval as public interface (see **Q8**). Each is a display setting like the existing ones: site-wide on the settings page, in presets, and as a shortcode attribute.

| Setting / attribute | Values | Built-in default |
|---|---|---|
| `gradient` | `yes`, `no` (start with gradient display on; readers can switch it with the toggle) | `no` (changed on 2026-12-03) |
| `gradient-track` | `yes`, `no` (colour the map track by gradient) | `no` (Q3) |
| `distance-markers` | `yes`, `no` | `yes` (Q4) |
| `arrows` | `yes`, `no` | `yes` (Q4) |
| `unit-switch` | `yes`, `no` (show the km/mi button) | `yes` (Q5) |

No other settings change. Existing posts pick up the new defaults without being edited, as with every display setting.

## 4. Data integrity and security

- **New input:** only the five yes/no settings above, validated from the one settings definition like every other display option: site-wide values, presets and shortcode attributes alike. Invalid values fall back and are reported to editors and on the shortcode check page.
- **No new requests, endpoints or stored data** on the server.
- **Text from GPX files** (names) is still never inserted as HTML; markers and arrows contain only numbers and fixed text.
- **Browser storage:** none, if Q5 A is chosen. With Q5 B, one value ("metric" or "imperial") is kept in the reader's own browser (`localStorage`), never sent to the server, and no cookie is set.
- **Gradient figures** are worked out in the browser from the file's own data. A file with implausible elevations (already reported to editors) can show extreme gradients; gradients are capped at ±40 % for display so one glitch cannot swamp the colours.
- **Performance:** files of up to 200,000 points (the upload limit) must stay responsive. Gradients are worked out once per map; track colouring joins consecutive points of the same band into one line.

## 5. Out of scope

- Drag-to-zoom on the chart (deferred short term) and lazy-loaded maps (deferred short term).
- The automatic climb list (deferred long term). The text summary names only the steepest section.
- Gradient colours in the upload page's before/after chart, which keeps its plain line.
- A page-wide units switch, unless Q5 C is chosen.

## 6. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**A. Gradient**
1. Gradients are rise over horizontal run, worked out over sections of about 200 m; a synthetic hill of known slope gives the expected gradient. *(U)*
2. Each map has a "Gradient" toggle, off by default (on with `gradient="yes"`), which switches the chart colours, legend and 200 m note on and off, and the track colours when the track is coloured. It is keyboard-operable and announces its state. *(U, E)*
3. The readout always includes the gradient. *(U)*
4. With `gradient-track="yes"` and the toggle on, the map track is coloured by band; otherwise it uses the track colour. *(E)*
5. A file without elevation shows no toggle, gradient colours or legend. *(U)*
6. A single elevation glitch does not colour more than the sections that meet at it, and values are capped at ±40 %. *(U)*
6a. The flat band is fixed at −2 to 3 %. About half of the climbing distance falls in the gentle-climb band, a third in the climb band and a sixth in the steep-climb band, and likewise for descents; equal gradients are never split. *(U)*
6b. The legend shows the ride's own ranges and only the bands it uses. *(U, E)*

**B. Markers and arrows**
7. Distance markers appear at whole kilometres or miles, spaced for the zoom level, labelled for screen readers, and follow the units switch. *(U, E)*
8. Direction arrows point along the route, at sensible spacing at every zoom level. *(U, E)*
9. `distance-markers="no"` and `arrows="no"` remove them. *(E)*

**C. Two-way hover**
10. Pointing near the track moves the chart marker, the readout and the map dot to the nearest point; far from the track nothing changes. *(U, E)*
11. On a phone, tapping the track moves the chart marker; dragging still moves the map. *(E)*
12. On a page with two maps, hovering one map's track moves only that map's chart. *(E)*

**D. Units switch**
13. The button changes that map's statistics, chart, readout, markers, scale bar and summary between metric and imperial, and only that map. *(U, E)*
14. The button is keyboard-operable, has an accessible name and announces its state. *(E)*
15. `unit-switch="no"` hides it; the map's own unit settings still decide where it starts. *(E)*
16. *(Not applicable: the product manager chose Q5 A, so nothing is remembered.)* (Q5 B only) The choice is remembered in this browser for later page views, and nothing is sent to the server. *(U, E)*

**E. Text summary**
17. The summary states distance, start and finish elevation, lowest and highest points with where they are, total climb and descent, and the steepest section, in the map's units. *(U)*
18. It is linked to the chart for screen readers and updates when the units change. *(U, E)*
19. A file without elevation gets a summary saying so. *(U)*

**General**
20. The new settings appear on the settings page and in presets, validate like the others, and invalid shortcode values are reported on the post and the shortcode check page. *(U, E)*
21. Chart-to-map hover, keyboard use of the chart and phone touch on the chart work exactly as before. *(E)*
22. A 200,000-point file renders and responds to hover without noticeable delay. *(E)*
23. No PHP errors, warnings or notices; no JavaScript errors in the browser console. *(E)*

## 7. Decisions (product manager, 2026-12-03)

All recommendations were accepted: **Q1** A (named bands; on 2026-12-03 the product manager added a steep-descent band at −6 % and asked for a more vibrant palette, from deep blue to bright red, still keeping 3:1 contrast), **Q2** A (about 100 m), **Q3** A (chart on, track off), **Q4** A (markers and arrows on), **Q5** A (per map, not remembered), **Q6** A (tap the track on phones), **Q7** A (summary hidden, for screen readers), **Q8** A (the five attributes as named).

The questions as asked:

**Q1. Gradient colours**
- **A. The six bands in section 2A, in a colour-blind-safe palette with a legend (recommended).** Clear steps you can talk about ("the red bit"), matching how cyclists describe climbs.
- B. A smooth colour scale with no bands. Shows every change, but harder to read and to describe.

**Q2. Section length for working out gradients**
- **A. About 100 m (recommended).** Steady enough to ignore GPS elevation noise, short enough to show a short steep ramp.
- B. 50 m: shows shorter ramps, but noisier.
- C. 200 m: calmer, but averages short steep pitches away.

**Q3. Gradient defaults**
- **A. Chart coloured by default; track coloured only when chosen (recommended).** Every existing post gains the coloured chart; the map keeps your track colour unless you switch track colouring on site-wide or per post.
- B. Both on by default.
- C. Both off by default; you switch them on where you want them.

**Q4. Distance markers and arrows defaults**
- **A. Both on by default (recommended).** Most useful for readers following a route, and essential on loops. Spacing adapts so they don't clutter.
- B. Markers on, arrows off.
- C. Both off by default.

**Q5. Units switch**
- **A. Per map, not remembered (recommended).** Each map's button changes only that map; nothing is stored in the reader's browser. Simplest, and keeps maps independent.
- B. Per map, remembered in the reader's browser for later page views (`localStorage`, no cookie, nothing sent to the server).
- C. One press changes every map on the page, and is remembered. Needs an exception to the "no shared state between maps" rule in CLAUDE.md.

**Q6. Two-way hover on phones**
- **A. Tap the track to move the chart marker (recommended).** Phones have no hover; dragging keeps moving the map.
- B. Mouse only; phones keep using the chart as today.

**Q7. Text summary**
- **A. Hidden from sight, read by screen readers (recommended).** Sighted readers already see the chart and statistics.
- B. Also shown as a sentence under the chart for everyone.

**Q8. New attributes**
- **A. Approve `gradient`, `gradient-track`, `distance-markers`, `arrows` and `unit-switch` as in section 3 (recommended).**
- B. Different names (please say which).

**Estimate:** about 3½–4½ days of developer work for the set, including tests to the project's standards.
