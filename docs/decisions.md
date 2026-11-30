# Decisions log

One entry per decision, newest first. PM = product manager (the user), Eng = engineer (Claude).

| Date | Decision | Reason | By |
|---|---|---|---|
| 2026-11-30 | Code must run on PHP 8.3 even though the dev machine has PHP 8.5. This is enforced by PHPCompatibilityWP (`testVersion 8.3-`) and PHPStan (`phpVersion 80300`), and the end-to-end tests run on PHP 8.3 in WordPress Playground. | The live host runs PHP 8.3. | Eng |
| 2026-11-30 | Uploads store only the reduced file. No copy of the original is kept. The before/after preview and the post-reduction verification are mandatory before saving. | Not needed by the product manager. The preview and verification guard against bad reduction settings. | PM |
| 2026-11-30 | Code identifiers: namespace `Sprocketry\Routes`, prefix `sprocketry_routes_`, option `sprocketry_routes_settings`, CSS prefix `spr-routes-`. The plugin header includes `Update URI: false`. | Consistent, collision-free names. `Update URI: false` stops WordPress.org updates from ever overwriting the plugin. | Eng |
| 2026-11-30 | The plugin is named **Sprocketry Routes** (slug `sprocketry-routes`). | Tied to the blog; unused on WordPress.org. | PM |
| 2026-11-30 | The plugin is for the user's own blog only and will not be published. No WordPress.org `readme.txt` or listing requirements apply. | Private use. | PM |
| 2026-11-30 | List mode (`[gpx-view category="…"]` with no file), option C: until the Trip overview map exists, readers see a plain list of download links and editors see a notice. Later the same shortcode becomes the Trip overview map. | No published post uses list mode. The old form-based list conflicts with the security rules and central settings. | PM |
| 2026-11-30 | Building the Trip overview map is deferred to a later stage. | Prioritisation. | PM |
| 2026-11-30 | Uninstall removes only the plugin's settings. GPX files and `uploads/gpx/` are never deleted, and deactivation changes no data. | Protects the user's track library. The old plugin deleted the whole GPX folder on uninstall. | PM |
| 2026-11-30 | Capabilities: settings, tile providers and presets need `manage_options` (administrators). GPX file management and the shortcode check need `edit_others_posts` (editors and administrators). Viewing maps needs nothing. | Least privilege using WordPress core capabilities only. | PM |
| 2026-11-30 | Use Git for version history in the project folder. | Required for the quality workflow and tooling. | PM |
| 2026-11-30 | Security is a requirement: WordPress core handles all users and roles, and technical choices minimise exposure to unauthorised access. | Product requirement. | PM |
| 2026-11-30 | Very high data integrity: all inputs are checked for reasonableness and consistency, and nothing invalid is stored or silently corrected. | Product requirement. | PM |
| 2026-11-30 | Maintainable, well-structured, commented code; very high test coverage; strict contemporary standards. | Product requirement. Not a learning project. | PM |
| 2026-11-30 | The user is the product manager with design authority, and Claude is the engineer. | Working agreement. | PM |
| 2026-11-30 | Central site-wide default settings, which each shortcode can override. Settings are resolved each time a page is rendered. | Change the style of every post from one place. | PM |
| 2026-11-30 | Simplification on upload means point reduction only. No elevation smoothing. | Product scope. | PM |
| 2026-11-30 | Out of scope: replacing elevation data and editing GPX tracks. | Product scope. | PM |
| 2026-11-30 | Build a new plugin under a new slug rather than fork GPX Viewer. | Old design is single-instance throughout; avoids upstream updates overwriting changes. | PM (on Eng recommendation) |
