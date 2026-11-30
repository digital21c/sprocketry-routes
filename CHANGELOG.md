# Changelog

All notable changes to Sprocketry Routes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

### Added

- Project tooling and structure:
  - PHPCS (WordPress Coding Standards), PHPStan at level max, PHPUnit with Brain Monkey and a 95 % coverage gate;
  - ESLint, Prettier (`wp-prettier`), Stylelint, TypeScript checks of JSDoc types, and Vitest with fast-check and coverage thresholds;
  - Playwright end-to-end tests on WordPress Playground (WordPress 7.1, PHP 8.3);
  - `npm run check` runs everything, and `npm run build` produces the release zip.
- Plugin skeleton: bootstrap with `Update URI: false`, PSR-4 autoloader, translation loading, and an uninstall routine that removes only the settings.
- Great-circle distance helper (`lib/geo.js`) with coordinate validation.
