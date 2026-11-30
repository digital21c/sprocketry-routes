# Threat model

Short and kept current. Review before every release (CLAUDE.md, "Security verification").

## Assets

- **GPX files** in `wp-content/uploads/gpx/`: the user's ride library. They can reveal where rides start and end (privacy).
- **Plugin settings** (`sprocketry_routes_settings` option), including any tile-provider API keys.
- **The WordPress site** itself, which plugin code must never open up to unauthorised access.

## Entry points

| Entry point | Who can reach it | Status | Mitigations |
|---|---|---|---|
| Direct HTTP requests to plugin PHP files | Anyone | Exists | `ABSPATH` / `WP_UNINSTALL_PLUGIN` guards; empty `index.php` in every folder. Covered by the end-to-end smoke tests. |
| Front-end shortcode output | Anyone (read-only) | Planned | No request parameters read; late escaping; GPX text inserted as text only. |
| Static GPX files | Anyone (download) | Existing files | `.htaccess`: no script execution, no listing, forced download. Files are rebuilt on upload. |
| Settings page | `manage_options` | Planned | Capability check in the handler, nonce, POST only, full validation. |
| GPX upload and file management | `edit_others_posts` | Planned | Capability, nonce, POST only, path confinement, size limit, GPX validation, atomic writes. |
| Shortcode check page | `edit_others_posts` | Planned | Capability check; read-only. |
| Uninstall | WordPress core uninstall process | Exists | Deletes only the settings option. Never deletes GPX files. |

## Out of scope by design

- No public (logged-out) AJAX or REST endpoints.
- No outbound HTTP requests from the server.
- No custom users, roles, sessions, cookies or database tables.
