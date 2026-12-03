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
| Front-end shortcode output | Anyone (read-only) | Exists (0.2.0) | Reads only its own attributes (no request parameters or cookies). Attributes are validated against the settings schema. File names must be plain `.gpx` names, and resolved paths must lie inside `uploads/gpx/`. Output is escaped late, and configuration travels as a JSON data block (`JSON_HEX_*`). GPX text is inserted with `textContent` only. Editor notices are decided on the server. Leaflet inserts layer names and attributions as HTML: provider names are escaped before Leaflet sees them (code review CR-02), and attributions allow only `<a href>` with http/https, checked when saved and again when read. **Accepted (product manager, 2026-12-03, CR-21):** list mode (`[gpx-view category="…"]`) lists and links every file in a category, so anyone who can preview a post, including contributors and authors, can see every file name there; the files are public by URL anyway. List mode is replaced by the Trip overview map. |
| Static GPX files | Anyone (download) | Exists (0.3.0) | An `.htaccess` block refuses everything except `.gpx` files (including listings and scripts) and sends GPX files as downloads with `nosniff`. It is written on activation and whenever the GPX Files page opens, and verified from the editor's browser. Uploaded files are rebuilt from checked values. **Still to check on the live host after installing:** that the status says "Protected". |
| Settings page (`options-general.php?page=sprocketry-routes`) | `manage_options` | Exists (0.4.0) | The page checks the capability itself, not only the menu. API keys are shown masked and never printed in full in the admin. |
| Settings form handler (`admin-post.php?action=sprocketry_routes_settings`) | `manage_options` | Exists (0.4.0) | One handler, POST only, a separate nonce for each operation, capability checked inside the handler; no `admin_post_nopriv_` hook. Fails closed with a generic 403. Requests over 128 KB are refused (CR-15). Every field is checked against its declared rule and rejected (never altered) if invalid. Attribution allows only `<a href>` with http/https; tile URLs must be `https://` with `{z}{x}{y}` and a strict character set; API keys `[A-Za-z0-9._~-]`. The result is passed back through a 2-minute transient for that user only, re-checked on read; rejected API keys are never stored or shown again. |
| Stored settings (`sprocketry_routes_settings`) | Administrators (write); read on every map | Exists (0.4.0) | Re-validated on every read with a schema version; damaged values, including a built-in provider's on/off flag (CR-19), fall back to built-in defaults and raise an administrator notice. Each form applies only its own section to freshly loaded settings, so two administrators can lose an update only by saving within the same moment. |
| Damaged-settings notice | `manage_options`; every admin page | Exists (0.4.0) | Read-only; messages escaped. |
| GPX Viewer's option (`gpx_viewer_options`) | Read on the settings page; written only by GPX Viewer | Exists (0.4.0) | Input from another plugin: every value is checked as if typed, shown escaped, and imported only when an administrator clicks Import. Never changed. |
| Activation | WordPress's plugin activation (`activate_plugins`) | Exists (0.3.0) | Writes the `.htaccess` block in `uploads/gpx/`; nothing else. |
| GPX Files page (`admin.php?page=sprocketry-routes-files`) | `edit_others_posts` | Exists (0.3.0) | Menu and page both check the capability. The page has no form handler of its own (uploads and file management go through the save and file management endpoints in this table) and gets its REST nonce from the server. Opening it rewrites the plugin's `.htaccess` block (idempotent: WordPress writes only when the block changed), so a GET does change one file, by design. It reads every library file to count points, so its cost grows with the library. |
| Save endpoint (`POST /wp-json/sprocketry-routes/v1/tracks`) | `edit_others_posts` | Exists (0.3.0) | `permission_callback`; for browser (cookie) requests the REST nonce, without which WordPress treats the request as logged out (WordPress Application Passwords authenticate without a nonce: a deliberate credential, not open to cross-site requests); POST only; a 32 MB body limit, checked once WordPress has read the body (PHP's `post_max_size` stops larger bodies earlier). Every value is checked (the timestamp choice is required, with no default, and an upload asking for removal that still contains a time is refused; category exists; file name rules, including no script extensions; coordinates, elevations and ISO times; point and segment limits; non-zero distance). The file is rebuilt from those values, and no uploaded XML is parsed. Paths are confined to `uploads/gpx/<slug>/`. Writes are atomic and verified by hash and a streaming read (including, when removal was chosen, that the file contains no time); without confirmation the file is published with a step that fails if the name exists, so a file saved a moment earlier is never replaced (CR-17); temporary files left by a crashed save are removed after an hour (CR-18); failures return a generic message. |
| File management endpoint (`POST /wp-json/sprocketry-routes/v1/files`) | `edit_others_posts`; post updates also `edit_post` for each post | Exists (0.8.0) | One route for rename, move, delete, restore and permanent delete, named in the JSON body. `permission_callback`, the REST nonce for browser requests, POST only, a 16 KB body limit, and every field text of at most 1,000 characters. The category must exist, names follow the upload rules, the file must still match the size and time the page showed, and every path is confined to `uploads/gpx/`. Nothing is overwritten (a no-overwrite publish step). Posts are changed only in the matching shortcode's `gpx-file` or `category` attribute, each saved post is read back, and any difference puts every post and the file back. Deleted files are kept as `.deleted/<random>.gpx-deleted`: refused by the folder's `.htaccess`, and named with 64 random bits shown only to editors. |
| Shortcode check page (`admin.php?page=sprocketry-routes-check`) | `edit_others_posts`; each post listed only with `edit_post` for it | Exists (0.5.0) | Capability checked in the page itself. Read-only: no forms, no handlers, no request parameters read. Posts come from WordPress's post search, shortcodes from WordPress's parser, files through the library (paths confined to `uploads/gpx/`). Titles, shortcodes and messages are escaped at output; GPX text is added with `textContent`. The browser fetches only the site's own GPX files, as map pages do. |
| Uninstall | WordPress core uninstall process | Exists | Deletes only the settings option. Never deletes GPX files or the `.htaccess` block. |
| Clash notice | `activate_plugins` | Exists (0.3.0) | Read-only; text only. |

## Tile API keys

A keyed provider's API key is in the source of every page with a map while that provider is enabled, because visitors' browsers request the tiles (approved trade-off, settings release section 2C). The settings page tells the administrator to restrict the key to the blog's address in the provider's account. The server never uses the key and never sends requests to tile servers.

## Out of scope by design

- No public (logged-out) AJAX or REST endpoints.
- No outbound HTTP requests from the server.
- No custom users, roles, sessions, cookies or database tables.
- No state in the page address: chart zoom (0.9.0) works entirely in the browser from the already-loaded file, with no request, stored data or request parameter.

## Browser-side parsing

GPX files are parsed in the visitor's browser (`DOMParser`), never on the server during page views. Browsers do not resolve external XML entities, and unit tests check that a DOCTYPE entity is not expanded.
