# Shortcode reference on the GPX Files page

**Status:** approved by the product manager on 2026-12-04 (placement and release chosen from the recommendations; wording reviewed in the demo). Part of 0.10.0.

## 1. Purpose

Editors write `[gpx-view]` shortcodes by hand, but every option is documented only in the README, which they never see. The GPX Files page gets a reference that lists every form of the shortcode and every attribute, with what this site uses now.

## 2. Behaviour

- A **Shortcode reference** section at the bottom of the GPX Files page, after the library. It is closed until clicked (a native disclosure), so the page looks as it did. Everyone who can open the page (`edit_others_posts`) sees it.
- **Contents, in order:**
  1. How to add a map, pointing to the Copy shortcode and Copy overview shortcode buttons.
  2. **The three forms:** a single map (`category` and `gpx-file`), the Trip overview (`category` only), and `[gpx-view]` with no attributes (shows nothing; editors see a note).
  3. **Which file:** `category`, `gpx-file` and `preset`, with this site's presets (name and description), or "none yet".
  4. **Display options:** a table with one row per option: attribute, what it does, allowed values, built-in default, and this site's current site-wide value. On the Trip overview, `color` has no effect, and distance markers and arrows show on the picked ride only; the table says so.
  5. The order settings apply in (built-in, site-wide, preset, shortcode), and that a shortcode should name only what it changes.
  6. An example with three overrides.
  7. **Mistakes:** values are checked on every page view; an invalid value or unknown attribute is ignored for readers, editors see a notice on the post, and **Shortcode check** lists every problem. Administrators also get a link to the settings page.
- The display options table, allowed values and defaults are generated from the settings definition, so a new option appears in the reference without further work. The map providers listed are the enabled ones.

## 3. Settings and attributes

None new. No new endpoints, requests or stored data.

## 4. Acceptance criteria

1. The GPX Files page has a closed Shortcode reference section after the library, which opens on click or with the keyboard. *(E)*
2. It shows the three shortcode forms and the `category`, `gpx-file` and `preset` attributes, with this site's presets. *(U)*
3. It lists every display option in the settings definition, with what it does, its allowed values, its built-in default and this site's current value. *(U, E)*
4. It explains the order settings apply in, how mistakes are handled, and links to Shortcode check (and, for administrators, the settings page). *(U)*
5. All text is translatable and escaped; preset names and descriptions are shown as text. *(U)*
