# Dependencies

## Runtime (shipped in `plugin/`)

Each runtime dependency must be approved by the product manager (see CLAUDE.md, "What needs the product manager's approval"). When one is added:

- Copy it from its official release into `plugin/assets/vendor/<name>/`.
- Record it below with its version, source and licence, and record each file's SHA-256 checksum in `vendor.json`. `npm run vendor:verify`, part of `npm run check`, fails if any vendored file changes.
- Update it only deliberately: change the version in `package.json` and `vendor.json`, then run `node scripts/vendor.mjs update`.

| Package | Version | Source | Licence | Files (checksums in `vendor.json`) |
|---|---|---|---|---|
| Leaflet | 1.9.4 | npm package `leaflet@1.9.4` (official release; npm integrity `sha512-nxS1ynzJOmOlHp+iL3FyWqK89GtNL8U8rvlMOsQdTTssxZwCXh8N2NB3GDQOL+YR3XnWyZAxwQixURb+FA74PA==`). The `leaflet.js` SHA-256 matches Leaflet's published SRI hash. | BSD-2-Clause (`plugin/assets/vendor/leaflet/LICENSE`) | `dist/leaflet.js`, `dist/leaflet.css`, `dist/images/layers.png`, `dist/images/layers-2x.png`, `LICENSE` |

The Leaflet GPX add-on is **not** used: GPX files are read by the plugin's own reader (docs/decisions.md).

## Dev only (never shipped)

Declared in `composer.json` and `package.json`, and locked by `composer.lock` and `package-lock.json`. `npm run audit` checks both.
