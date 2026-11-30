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
| Static GPX files | Anyone (download) | Existing files | **Not yet in place:** on 2026-11-30 the live site served GPX files with no content type and no forced download. Planned: an `.htaccess` that blocks scripts and directory listing and forces download, checked from the settings page. Files will also be rebuilt on upload. |
| Settings page | `manage_options` | Planned | Capability check in the handler, nonce, POST only, full validation. |
| GPX upload and file management | `edit_others_posts` | Planned | Capability, nonce, POST only, path confinement, size limit, GPX validation, atomic writes. |
| Shortcode check page | `edit_others_posts` | Planned | Capability check; read-only. |
| Uninstall | WordPress core uninstall process | Exists | Deletes only the settings option. Never deletes GPX files. |

## Out of scope by design

- No public (logged-out) AJAX or REST endpoints.
- No outbound HTTP requests from the server.
- No custom users, roles, sessions, cookies or database tables.

## Browser-side parsing

GPX files are parsed in the visitor's browser (`DOMParser`), never on the server during page views. Browsers do not resolve external XML entities, and unit tests check that a DOCTYPE entity is not expanded.
