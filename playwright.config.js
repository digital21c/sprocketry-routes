/**
 * Playwright configuration for end-to-end tests.
 *
 * Playwright starts WordPress Playground (scripts/playground.mjs) on PHP 8.3
 * and WordPress 7.1 with the plugin mounted and activated, then drives a real
 * browser against it. Nothing touches the live site.
 */

import { defineConfig, devices } from '@playwright/test';

const PORT = 9411;

export default defineConfig( {
	testDir: 'tests/e2e',
	forbidOnly: true,
	retries: 0,
	workers: 1,
	reporter: [
		[ 'list' ],
		[ 'html', { open: 'never', outputFolder: 'playwright-report' } ],
	],
	use: {
		baseURL: `http://127.0.0.1:${ PORT }`,
		trace: 'retain-on-failure',
	},
	projects: [
		{
			name: 'desktop-chromium',
			use: { ...devices[ 'Desktop Chrome' ] },
		},
	],
	webServer: {
		command: `node scripts/playground.mjs --port ${ PORT }`,
		url: `http://127.0.0.1:${ PORT }/wp-json/`,
		reuseExistingServer: false,
		timeout: 240_000,
		stdout: 'ignore',
	},
} );
