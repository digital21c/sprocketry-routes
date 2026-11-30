# Dependencies

## Runtime (shipped in `plugin/`)

None yet. Each runtime dependency must be approved by the product manager (see CLAUDE.md, "What needs the product manager's approval"). When one is added:

- Copy it from its official release into `plugin/assets/vendor/<name>/`.
- Record it below with its version, source URL, licence and SHA-256 checksum of each file.
- Update it only deliberately, re-recording the checksums.

| Package | Version | Source | Licence | Files and SHA-256 |
|---|---|---|---|---|

Planned (already approved in scope): Leaflet 1.9.x (BSD-2-Clause), and possibly the Leaflet GPX add-on (BSD-2-Clause).

## Dev only (never shipped)

Declared in `composer.json` and `package.json`, and locked by `composer.lock` and `package-lock.json`. `npm run audit` checks both.
