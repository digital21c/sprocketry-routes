# Threat model

Short and kept current. Review before every release (CLAUDE.md, "Security verification").

## Assets

- **GPX files** in `wp-content/uploads/gpx/`: the user's ride library. They can reveal where rides start and end (privacy).
- **Plugin settings** (`sprocketry_routes_settings` option), including any tile-provider API keys.
- **The WordPress site** itself, which plugin code must never open up to unauthorised access.

## Entry points

| Entry point | Who can reach it | Status | Mitigations |
|---|---|---|---|
| Direct HTTP requests to plugin PHP files | Anyone | Exists (0.1.0) | `ABSPATH` / `WP_UNINSTALL_PLUGIN` guards; empty `index.php` in every folder. Covered by the end-to-end smoke tests. |
| Front-end shortcode output | Anyone (read-only) | Exists (0.2.0) | Reads only its own attributes (no request parameters or cookies). Attributes are validated against the settings schema. File names must be plain `.gpx` names, and resolved paths must lie inside `uploads/gpx/`. Output is escaped late, and configuration travels as a JSON data block (`JSON_HEX_*`). GPX text is inserted with `textContent` only. Editor notices are decided on the server. |
| Static GPX files | Anyone (download) | Exists (0.3.0) | An `.htaccess` block refuses everything except `.gpx` files (including listings and scripts) and sends GPX files as downloads with `nosniff`. It is written on activation and whenever the GPX Files page opens, and verified from the editor's browser. Uploaded files are rebuilt from checked values. **Still to check on the live host after installing:** that the status says "Protected". |
| Settings page (`options-general.php?page=sprocketry-routes`) | `manage_options` | Exists (0.4.0) | The page checks the capability itself, not only the menu. API keys are shown masked and never printed in full in the admin. |
| Settings form handler (`admin-post.php?action=sprocketry_routes_settings`) | `manage_options` | Exists (0.4.0) | One handler, POST only, a separate nonce for each operation, capability checked inside the handler; no `admin_post_nopriv_` hook. Fails closed with a generic 403. Every field is checked against its declared rule and rejected (never altered) if invalid. Attribution allows only `<a href>` with http/https; tile URLs must be `https://` with `{z}{x}{y}` and a strict character set; API keys `[A-Za-z0-9._~-]`. The result is passed back through a 2-minute transient for that user only, re-checked on read; rejected API keys are never stored or shown again. |
| Stored settings (`sprocketry_routes_settings`) | Administrators (write); read on every map | Exists (0.4.0) | Re-validated on every read with a schema version; damaged values fall back to built-in defaults and raise an administrator notice. |
| GPX Files page | `edit_others_posts` | Exists (0.3.0) | Menu and handler both check the capability. The page is read-only and gets its REST nonce from the server. |
| Save endpoint (`POST /wp-json/sprocketry-routes/v1/tracks`) | `edit_others_posts` | Exists (0.3.0) | `permission_callback`, the REST nonce (without it WordPress treats the request as logged out), POST only and a 32 MB body limit. Every value is checked (the timestamp choice is required, with no default, and an upload asking for removal that still contains a time is refused; category exists; file name rules, including no script extensions; coordinates, elevations and ISO times; point and segment limits; non-zero distance). The file is rebuilt from those values, and no uploaded XML is parsed. Paths are confined to `uploads/gpx/<slug>/`. Writes are atomic and verified (including, when removal was chosen, that the file contains no time), replacement needs explicit confirmation, and failures return a generic message. |
| Shortcode check page (`admin.php?page=sprocketry-routes-check`) | `edit_others_posts`; each post listed only with `edit_post` for it | Exists (0.5.0) | Capability checked in the page itself. Read-only: no forms, no handlers, no request parameters read. Posts come from WordPress's post search, shortcodes from WordPress's parser, files through the library (paths confined to `uploads/gpx/`). Titles, shortcodes and messages are escaped at output; GPX text is added with `textContent`. The browser fetches only the site's own GPX files, as map pages do. |
| Uninstall | WordPress core uninstall process | Exists | Deletes only the settings option. Never deletes GPX files or the `.htaccess` block. |
| Clash notice | `activate_plugins` | Exists (0.3.0) | Read-only; text only. |

## Tile API keys

A keyed provider's API key is in the source of every page with a map while that provider is enabled, because visitors' browsers request the tiles (approved trade-off, settings release section 2C). The settings page tells the administrator to restrict the key to the blog's address in the provider's account. The server never uses the key and never sends requests to tile servers.

## Out of scope by design

- No public (logged-out) AJAX or REST endpoints.
- No outbound HTTP requests from the server.
- No custom users, roles, sessions, cookies or database tables.

## Browser-side parsing

GPX files are parsed in the visitor's browser (`DOMParser`), never on the server during page views. Browsers do not resolve external XML entities, and unit tests check that a DOCTYPE entity is not expanded.
