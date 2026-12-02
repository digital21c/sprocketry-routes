/**
 * Vitest configuration for JavaScript unit tests.
 *
 * Coverage thresholds are requirements (CLAUDE.md, "Testing"): the run fails
 * below 95 % lines/functions/statements or 90 % branches.
 */

import { defineConfig } from 'vitest/config';

export default defineConfig( {
	test: {
		include: [ 'tests/js/**/*.test.js' ],
		environment: 'jsdom',
		restoreMocks: true,
		coverage: {
			provider: 'v8',
			include: [ 'plugin/assets/js/**/*.js' ],
			exclude: [
				'plugin/assets/vendor/**',
				// Leaflet glue and the module entry point need a real browser
				// (map layout, tiles, full screen); the end-to-end tests cover them.
				'plugin/assets/js/viewer/map.js',
				'plugin/assets/js/viewer/index.js',
				'plugin/assets/js/admin/preview-map.js',
				'plugin/assets/js/admin/index.js',
				'plugin/assets/js/admin/settings-index.js',
				'plugin/assets/js/admin/check-index.js',
			],
			reporter: [ 'text', 'html', 'lcov' ],
			reportsDirectory: 'coverage/js',
			thresholds: {
				lines: 95,
				functions: 95,
				statements: 95,
				branches: 90,
			},
		},
	},
} );
