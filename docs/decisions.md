# Decisions log

One entry per decision, newest first. PM = product manager (the user), Eng = engineer (Claude).

| Date | Decision | Reason | By |
|---|---|---|---|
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
