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
			testIgnore: /touch\.spec\.js/,
		},
		{
			// A phone: mobile user agent, touch screen, narrow viewport.
			name: 'phone-chromium',
			use: { ...devices[ 'Pixel 7' ] },
			testMatch: /touch\.spec\.js/,
		},
	],
	webServer: {
		command: `node scripts/playground.mjs --port ${ PORT }`,
		// Playground answers requests before its blueprint has finished, so wait
		// for the last test post the blueprint creates (it redirects once it exists).
		url: `http://127.0.0.1:${ PORT }/?name=long-post`,
		reuseExistingServer: false,
		timeout: 240_000,
		stdout: 'ignore',
	},
} );
