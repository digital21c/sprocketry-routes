# Feature set: settings release

**Status:** Approved by the product manager on 2026-12-02, with all eight recommendations in section 7 accepted
**Version target:** 0.4.0
**Depends on:** 0.3.1

## 1. Purpose

Change the look and behaviour of every map on the blog from one place, without editing posts. This completes the core scope ("Settings: central defaults, per-shortcode overrides" in CLAUDE.md) and adds named style presets (priority #4).

Today the plugin uses built-in defaults, which shortcodes can override. After this release the order is:

1. built-in default;
2. **site-wide setting** (new);
3. **preset**, if the shortcode names one (new);
4. shortcode attribute.

A later layer wins. Settings are still worked out every time a page is shown, so saving the settings page changes every existing post at once.

## 2. Behaviour

### Where

**Settings → Sprocketry Routes** (see **Q1**). Only administrators can see and use it (`manage_options`, approved on 2026-11-30). Every save checks that permission and WordPress's nonce on the server.

The page has five sections.

### A. Map display defaults

One field per display option:

| Setting | Field | Built-in default | Allowed |
|---|---|---|---|
| Track colour | Colour picker plus text | `#00ff00` | `#rgb` or `#rrggbb` |
| Track width | Number | 5 px | 1–20 |
| Map height | Number | 400 px | 150–1200 |
| Default map provider | List of enabled providers | OpenStreetMap | Any enabled provider |
| Distance unit | km / miles | km | — |
| Elevation unit | m / ft | m | — |
| Smallest elevation range on the chart | Number | 10 | 1–1000 |
| Show elevation chart / statistics / download button | Three tick boxes | all on | — |
| **Marker style** (new, see **Q3**) | Dots / Pins | Dots | — |
| **Scrolling over maps** (new, see **Q4**) | "Ctrl + scroll to zoom, two fingers to move (recommended)" / "Scroll wheel zooms, one finger moves" | the first | — |

Each field shows its built-in default. A **Restore built-in defaults** button resets this section only.

### B. Point reduction defaults

These are the sideways and elevation tolerances the upload page starts with. The built-in defaults are 8 m and 4 m; each can be 0.5–50 m.

### C. Map providers

A table of providers. Each row shows its name, an "enabled" tick box, a "default" choice, and Edit/Delete for providers you've added.

- **Built-in providers:** OpenStreetMap, OpenTopoMap and CyclOSM. They can be disabled but not edited or deleted (see **Q5**).
- **Adding a provider:**
  - name;
  - tile URL (`https://`, containing `{z}`, `{x}` and `{y}`; optionally `{s}` for subdomains and `{apikey}` for a key);
  - attribution (required, with links allowed);
  - maximum zoom (1–22);
  - optional API key.

  For example, Thunderforest OpenCycleMap uses `https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}`.
- **API keys:**
  - shown masked after saving (`••••••a1b2`);
  - never logged;
  - kept as they are when the field is left blank on a later save.

  Next to the field, the page explains that the key is visible in your pages' source code, and that you should restrict it to your blog's address in the provider's account.
- **Which providers each map offers:** each map's layer switcher lists all enabled providers, so a keyed provider's key appears on every page with a map while it is enabled.
- **Rules:**
  - At least one provider must stay enabled.
  - The default provider must be enabled.
  - Disabling or deleting a provider that a shortcode names (`tiles="…"`) shows a warning listing those posts first. Afterwards, those maps fall back to the default provider, and editors see a notice on those posts.

### D. Presets

A **preset** is a named set of display options for a group of posts, e.g. `trip` for a touring series.

- **Fields:**
  - name (lowercase letters, digits and hyphens, 1–40 characters, unique);
  - optional description;
  - any of the display options from section A.

  Each option is either "use the site-wide setting" or a value.
- **Using a preset:** `[gpx-view category="…" gpx-file="…" preset="trip"]`. Attributes in the shortcode still win over the preset.
- **Changing a preset** changes every post that uses it.
- **Deleting a preset** that posts use shows a warning listing them first. Afterwards, those posts use the site-wide settings, and editors see a notice.
- **An unknown preset name** in a shortcode means those maps use the site-wide settings, and editors see a notice.

### E. Import from GPX Viewer

Shown only while GPX Viewer's settings still exist in the database (see **Q6**).

- **Before importing:** the section lists what would be imported, then waits for an **Import** click:

  | GPX Viewer setting | Becomes |
  |---|---|
  | Map type: Open Street Map / Open Topo Map | Default map provider: OpenStreetMap / OpenTopoMap |
  | Distance unit (km/mi) | Distance unit |
  | Height unit (m/ft) | Elevation unit |
  | Minimum elevation step | Smallest elevation range on the chart |
  | Reduction tolerances, if stored | Point reduction defaults |

- **Checks:** every value is checked as if you had typed it. Anything invalid is skipped and listed.
- **Afterwards:** GPX Viewer's own settings are left untouched.

### Saving

- **Each section saves separately,** with its own Save button.
- **Invalid fields are rejected one by one:** the previous value is kept and the field shows what is allowed. Valid fields in the same section are saved.
- **Cache reminder:** after any save, the page says: "If your site uses a page-caching plugin, clear its cache so existing posts show the new settings." (See **Q7**.)

### Effect on readers and editors

- **Maps** use the new defaults straight away.
- **Editor notices on posts** now also cover unknown presets and disabled or deleted providers.
- **The upload page** starts from the saved reduction defaults.

## 3. New shortcode attributes

These need your approval as public interface (see **Q8**).

| Attribute | Values | Meaning |
|---|---|---|
| `preset` | a preset name | Use that preset's options |
| `markers` | `dots`, `pins` | Marker style |
| `scroll` | `modifier`, `direct` | `modifier`: Ctrl/⌘ + scroll zooms and two fingers move the map (today's behaviour). `direct`: the wheel zooms and one finger moves the map, as GPX Viewer did. |

The existing attributes are unchanged. `tiles` now accepts any enabled provider, including ones you add.

## 4. Data integrity and security

- **Stored data:**
  - One option, `sprocketry_routes_settings`, with a **schema version**: display defaults, tolerances, providers and presets.
  - It is re-checked every time it is read. A damaged or out-of-range value falls back to the built-in default, and administrators see a notice.
  - The upgrade from today's format (no settings saved) is tested.
- **One definition for every option** (the existing schema). The settings page, presets, shortcode attributes and validation all derive from it.
- **Attribution text:** only links (`<a href>` with `http`/`https`) are kept; everything else is removed.
- **Tile URLs** must be `https` and contain `{z}`, `{x}` and `{y}`. The URL and the key are each checked against strict patterns.
- **API keys** are output only inside the map's configuration on pages with a map, never in admin pages after saving except masked, and never in logs.
- **No outside requests:** the server makes none. Tile URLs are only ever used by visitors' browsers.
- **Every form** is POST only, needs `manage_options` and WordPress's nonce, and fails closed.

## 5. Acceptance criteria

Each criterion maps to at least one named test (U = unit test, E = end-to-end test).

**Access**
1. Administrators see Settings → Sprocketry Routes. Editors and below don't, and are refused by direct address. *(E)*
2. Every save handler refuses: logged out; editor or lower; a missing, wrong or expired nonce; and GET. Nothing changes. *(U, E)*

**Display defaults**
3. Changing the track colour site-wide changes every map that doesn't set `color`, without editing posts. *(E)*
4. Every display field rejects out-of-range, wrong-type, empty and hostile values field by field. The previous value is kept, and the message names the allowed values. *(U, E)*
5. Restore built-in defaults resets the display section only. *(U, E)*
6. Marker style "pins" shows pin markers. "Dots" keeps today's markers. *(E)*
7. Scrolling "direct" makes the wheel zoom the map without Ctrl. "Modifier" keeps today's behaviour. *(E)*

**Tolerances**
8. The upload page starts with the saved tolerances. Values outside 0.5–50 m are rejected. *(U, E)*

**Providers**
9. Adding a valid custom provider makes it available in every map's layer switcher and as `tiles="…"`. *(E)*
10. Invalid provider fields are rejected: `http` URLs, missing `{z}`/`{x}`/`{y}`, an empty attribution, a script in the attribution, a zoom outside 1–22, and an API key with disallowed characters. *(U)*
11. An API key is masked after saving, is kept when the field is left blank, and appears in a map page only when that provider is enabled. *(U, E)*
12. The last enabled provider can't be disabled, and the default provider must be enabled. *(U)*
13. Disabling or deleting a provider named in posts lists those posts first. Afterwards, those maps use the default provider, and editors see a notice. *(U, E)*

**Presets**
14. A preset's options apply to maps with `preset="…"`. Shortcode attributes still win, and unset preset options use the site-wide setting. *(U, E)*
15. Preset names follow the rules and are unique. *(U)*
16. Deleting a used preset lists the posts first. Afterwards, those maps use the site-wide settings, and editors see a notice. *(U, E)*
17. An unknown `preset` name falls back to the site-wide settings with an editor notice. *(U)*

**Import**
18. The import section appears only while GPX Viewer's settings exist. It lists what would change, and imports only after **Import** is clicked. *(U, E)*
19. Invalid GPX Viewer values are skipped and listed, and GPX Viewer's own settings are unchanged. *(U)*

**Stored data**
20. Damaged or out-of-range stored settings fall back to built-in defaults with an admin notice. They never break a map. *(U)*
21. The schema version is stored, and settings from 0.3.1 (none saved) upgrade correctly. *(U)*

**General**
22. A save shows the cache reminder. *(E)*
23. No PHP errors, warnings or notices on the settings page or any map page. *(E)*
24. Every control has a label, is keyboard-operable, and has its errors announced to screen readers. *(E)*

## 6. Out of scope

- The shortcode check page (0.5.0).
- Purging page caches automatically (see **Q7**).
- Exporting or importing settings between sites.
- Choosing which providers appear on each map. Every map lists all enabled providers.

## 7. Decisions (product manager, 2026-12-02)

All recommendations were accepted:

- **Q1.** Settings → Sprocketry Routes.
- **Q2.** "Default map position" is dropped.
- **Q3.** Marker styles: Dots (default) and Pins.
- **Q4.** Scrolling: `modifier` (default) and `direct`.
- **Q5.** Built-in providers can be disabled but not edited or deleted.
- **Q6.** GPX Viewer settings are imported with an explicit button, after a preview.
- **Q7.** A reminder only after saving; no automatic cache clearing.
- **Q8.** The attributes `preset`, `markers` and `scroll` are approved.

**Estimate:** about 3 days of developer work, including tests to the project's standards.
