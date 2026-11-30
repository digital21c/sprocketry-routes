# Decisions log

One entry per decision, newest first. PM = product manager (the user), Eng = engineer (Claude).

| Date | Decision | Reason | By |
|---|---|---|---|
| 2026-11-30 | Repository layout: `plugin/` holds exactly what ships, and everything else is dev-only. The plugin uses its own small PSR-4 autoloader instead of Composer's. | `plugin/` is the release allowlist, so no dev code or Composer files can ship. | Eng |
| 2026-11-30 | PHPCS exceptions: PSR-4 class file names instead of `class-*.php`, and tests exempt from the global-prefix rule. | Modern autoloading. Tests must define WordPress core constants. | Eng |
| 2026-11-30 | PHPCompatibilityWP stays on stable 2.1 (PHP checks up to 7.4). PHP 8.x compatibility is guarded by PHPStan (`phpVersion 80300`), Composer `platform.php 8.3` and end-to-end tests on PHP 8.3. | PHPCompatibility 10 (which knows PHP 8.x) is alpha and needs PHP_CodeSniffer 4, which WPCS 3 does not support. | Eng |
| 2026-11-30 | PHPUnit 12, not 13. | PHPUnit 13 needs PHP 8.4; 12 keeps unit tests runnable on PHP 8.3. | Eng |
| 2026-11-30 | Coverage exclusions: the procedural entry files (`sprocketry-routes.php`, `uninstall.php`) and each class file's `ABSPATH` guard line (`@codeCoverageIgnore`). Both entry files are still exercised by unit tests and end-to-end tests. | PHPUnit coverage attributes can only target classes and functions, so these lines can never be attributed to a test. | Eng |
| 2026-11-30 | Prettier is the `wp-prettier` fork, and Markdown is excluded from formatting. | Only the fork supports the spaces inside parentheses that WordPress style requires. Markdown is hand-maintained prose. | Eng |
| 2026-11-30 | Local WordPress and end-to-end tests use WordPress Playground CLI (WordPress 7.1, PHP 8.3) with Playwright Chromium. npm overrides pin `isomorphic-git` ≥ 1.38.6 and `qs` ≥ 6.17 to clear audit findings in Playground's dependencies. | No Docker on the dev machine; matches the live versions. The overrides fix known vulnerabilities in dev-only packages. | Eng |
| 2026-11-30 | Great-circle distance uses the atan2 form of the haversine formula. | Numerically stable for all point pairs. Property tests showed the asin form drifting near antipodal points. | Eng |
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
