# Changelog

All notable changes to Sprocketry Routes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-11-30

### Added

- **Single-map viewer** for `[gpx-view category="…" gpx-file="…"]`. Existing posts work unchanged.
  - Map with the track, start and finish markers, and waypoints.
  - Elevation chart linked to a dot on the map, working with mouse, touch and keyboard, with a distance and elevation readout.
  - Statistics and a GPX download button.
  - Controls: zoom, reset view, a three-way map layer switch (OpenStreetMap, OpenTopoMap, CyclOSM), full screen with a chart toggle, and a scale bar.
- **Any number of independent viewers on one page.**
- **Settings in three layers:** built-in defaults, then site-wide settings (the settings page comes later), then shortcode attributes. The attributes are `color`, `width`, `map-height`, `tiles`, `distance-unit`, `elevation-unit`, `min-elevation-span`, `chart`, `stats` and `download`.
- **Scroll-friendly maps:** Ctrl/⌘ + scroll zooms, two fingers move the map on phones, and a hint appears otherwise.
- **Editor-only notices** for problems: invalid attributes, missing files or categories, unreadable files, and implausible GPS data. Readers see a short "unavailable" message instead.
- **The plugin's own GPX reader** (GPX 1.0 and 1.1, tracks or routes), with validation.
- **Leaflet 1.9.4**, copied in from its official release, with checksums verified by `npm run check`.

### Changed

- Numbers follow the site language, e.g. "42.8 km" rather than "42,8 km".

## [0.1.0] - 2026-11-30

### Added

- Project tooling and structure:
  - PHPCS (WordPress Coding Standards), PHPStan at level max, PHPUnit with Brain Monkey and a 95 % coverage gate;
  - ESLint, Prettier (`wp-prettier`), Stylelint, TypeScript checks of JSDoc types, and Vitest with fast-check and coverage thresholds;
  - Playwright end-to-end tests on WordPress Playground (WordPress 7.1, PHP 8.3);
  - `npm run check` runs everything, and `npm run build` produces the release zip.
- Plugin skeleton: bootstrap with `Update URI: false`, PSR-4 autoloader, translation loading, and an uninstall routine that removes only the settings.
- Great-circle distance helper (`lib/geo.js`) with coordinate validation.
