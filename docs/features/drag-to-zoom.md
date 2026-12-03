# Feature: drag to zoom on the chart

**Status:** Approved by the product manager on 2026-12-04, with all five recommendations in section 7 accepted; **accepted** on 2026-12-04 as 0.9.0
**Version target:** 0.9.0
**Depends on:** 0.8.0 (accepted)
**Followed by:** the Trip overview map (roadmap item 5)

## 1. Purpose

On a long ride the chart squeezes every climb into a few pixels, and the map shows the whole route at once. This release lets a reader pick out one stretch of the route, for example the 12 km climb in the middle of a day, and see it filling both the chart and the map.

Each map zooms on its own, like every other control (CLAUDE.md, "One map, one instance").

## 2. Behaviour

### Zooming in

- **Drag with a mouse:** press on the chart, drag left or right, and release. While you drag, a shaded band covers the stretch, with its start and end distances shown above it ("12.0 – 25.5 km"). On release, the chart and the map zoom to that stretch (the **section**).
  - A drag shorter than about 10 pixels counts as a click and moves the marker, as today.
  - Pressing Escape during a drag cancels it.
  - A drag can start or end beyond the chart's edges; the section stops at the route's ends.
- **Zoom buttons** (Q1): **Zoom in** and **Zoom out** buttons above the chart, beside the existing "Gradient" toggle.
  - Zoom in halves the visible stretch, keeping the marker where it is (or the middle, if there is no marker yet).
  - Zoom out doubles it, up to the whole route.
  - They are the way to zoom on a phone, with a keyboard and for anyone who can't drag. WCAG 2.2 AA (2.5.7, "Dragging movements") requires an alternative to dragging.
- **Keyboard:** with the chart focused, `+` zooms in and `−` zooms out, like the buttons. The arrow keys move the marker within the section (in steps of 1 % of the section), and Home and End go to its ends.
- **Smallest section:** 500 m (0.3 mi). Zoom in stops there, and a shorter drag zooms to 500 m around its middle. On a route shorter than 1 km the zoom controls are not shown.

### While zoomed

- **The chart** shows only the section:
  - **Distance axis:** runs from the section's start to its end, with distances along the whole route (for example 12 to 25.5 km, not 0 to 13.5).
  - **Elevation axis** (Q3): rescales to the section's own heights, keeping the minimum span (`step_min`), so a climb fills the chart.
  - **Detail:** the section is redrawn from the file's own points, so zooming shows real detail rather than a stretched picture.
  - **Gradient colours** keep the whole ride's bands and legend, so a colour means the same zoomed in or out.
- **The map** (Q2): fits the section, which keeps its colour; the rest of the track is drawn fainter. Start and finish markers, waypoints, distance markers and arrows are unchanged.
  - The map's own **Reset map view** button fits the section, so the map and chart stay in step.
  - Pointing at the track inside the section moves the chart marker as today. Outside the section it does nothing.
- **Section figures** (Q4): a line under the chart gives the section's distance, climbing and descent, for example "Section: 13.5 km · +340 m · −120 m". Gain and loss are worked out the same way as the statistics, so the figures of sections that make up a route add up to its totals (within rounding).
- **The statistics block** still describes the whole route.
- **Screen readers:** each zoom is announced ("Showing 12.0 to 25.5 km of 43.2 km"). The slider's range becomes the section. The text summary of the chart still describes the whole route.

### Zooming out

- **Whole route** button: appears beside the zoom buttons while zoomed, and returns the chart and the map to the whole route in one step.
- Zoom out, step by step, also gets there.
- **Reloading the page** shows the whole route. Zoom is never saved, and the page address does not change.

### Unchanged

- **Phones:** dragging on the chart still moves the marker, and vertical swipes still scroll the page. Zooming uses the buttons. Pinching the chart zooms the page, as it does today.
- The units switch, gradient toggle, full screen and chart toggle keep the current section when used.
- Maps without a chart (chart switched off, or no elevation data) have no zoom.

## 3. Settings and attributes

- No new settings or shortcode attributes (Q5 A).
- No change to existing posts.

## 4. Data integrity and security

- **No new server input, requests, endpoints or stored data.** Zoom happens entirely in the reader's browser, from the GPX file the map already loads.
- **Public pages stay read-only:** the section is never put in the page address, because public pages don't read request parameters (CLAUDE.md, "Smallest possible attack surface").
- **Text from GPX files** is still never inserted as HTML; the new labels hold only numbers and fixed, translated text.
- **Section figures** are tested for consistency with the statistics: the figures for consecutive sections add up to the route's totals.
- **Performance:** zooming a 200,000-point file (the upload limit) redraws within 100 ms on a mid-range laptop; the chart still draws at most its current 1,000-point cap per view.

## 5. Out of scope

- Zooming by dragging on the map, or by pinching the chart.
- Remembering or sharing a section (no links to a section).
- The automatic climb list (deferred long term). Section figures cover only the stretch a reader picks.
- Zoom on the upload page's before/after chart.

## 6. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**Zooming in**

1. Dragging across the chart with a mouse shows the shaded band with its start and end distances, and on release zooms the chart and map to that section. *(U, E)*
2. A drag of under 10 pixels moves the marker instead; Escape during a drag cancels it; a drag past the chart's edges stops at the route's ends. *(U, E)*
3. Zoom in halves the visible stretch around the marker (or the middle); Zoom out doubles it, up to the whole route; `+` and `−` do the same with the chart focused. *(U, E)*
4. No section is shorter than 500 m; routes under 1 km show no zoom controls. *(U)*
5. Every zoom control works with the keyboard alone and on a phone, has an accessible name, and is disabled (and announced so) when it can't act. *(U, E)*

**While zoomed**

6. The distance axis covers the section in whole-route distances, the elevation axis fits the section (respecting `step_min`), and the line is drawn from the file's points within the section. *(U)*
7. Hovering, touching and the keyboard move the marker within the section, and the map dot follows. *(U, E)*
8. The map fits the section, the rest of the track is fainter, and Reset map view fits the section. *(E)*
9. Section figures show the section's distance, climbing and descent; consecutive sections add up to the whole route's statistics. *(U)*
10. Each zoom is announced to screen readers with the section's range. *(U)*
11. Units switch, gradient toggle, full screen and chart toggle keep the section. *(U, E)*

**Zooming out**

12. Whole route returns the chart and the map to the whole route; reloading shows the whole route, and the page address never changes. *(U, E)*

**Isolation and robustness**

13. On a page with two maps, zooming one changes only that map. *(E)*
14. Maps without a chart show no zoom controls; tiles failing doesn't stop zoom. *(E)*
15. Zooming a 200,000-point file redraws within 100 ms. *(U)*
16. Every new string is translatable, and the page shows no errors in the browser console. *(U, E)*

## 7. Decisions (product manager, 2026-12-04)

All five recommendations accepted: Q1 A, Q2 A, Q3 A, Q4 A, Q5 A. The thresholds in this note (smallest section 500 m, 10-pixel click limit, no zoom under 1 km, 100 ms redraw) are approved with it.

The questions as asked:

**Q1. How do readers zoom?**
- **A. Drag with a mouse, plus Zoom in and Zoom out buttons for phones, keyboards and anyone who can't drag (recommended).** Works for every reader and meets WCAG 2.2 AA.
- B. Buttons only, no dragging. Simpler, but the "drag" in the feature's name goes, and picking an exact stretch takes several steps.

(Drag only isn't offered: phones couldn't zoom, and it would fail WCAG 2.2 AA, which CLAUDE.md requires.)

**Q2. What does the map do while zoomed?**
- **A. Fits the section, and draws the rest of the track fainter (recommended).** The section stands out, and you can still see where it lies on the route.
- B. Fits the section; the track looks the same throughout.
- C. Doesn't move; only the chart zooms.

**Q3. What does the elevation axis do while zoomed?**
- **A. Rescales to the section's heights, keeping the minimum span (recommended).** Climbs fill the chart, which is the point of zooming.
- B. Keeps the whole route's height range, so sections can be compared by eye, but a climb stays flat-looking.

**Q4. Show the section's figures?**
- **A. Yes: distance, climbing and descent, in a line under the chart (recommended).** It answers "how hard is this climb?" directly, and costs little since the statistics code already does the work.
- B. No; only the hover readout.

**Q5. A setting to turn zoom off?**
- **A. No; zoom is always available where the chart is shown (recommended).** The controls are small, and nothing changes until a reader uses them.
- B. Yes: a `chart-zoom` yes/no setting (site-wide, presets, per shortcode).

**Estimate:** about 2 days of developer work, including tests to the project's standards. With Q1 B, about half a day less; Q4 B saves about 2 hours.
