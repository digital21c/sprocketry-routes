/**
 * Shared helpers for end-to-end tests against the local Playground site.
 */

import { expect } from '@playwright/test';

/**
 * Built-in administrator account of a fresh local WordPress Playground site.
 * It exists only inside the throwaway local test site.
 */
const PLAYGROUND_ADMIN = { user: 'admin', password: 'password' };

/**
 * Text WordPress prints when a PHP error is displayed (WP_DEBUG_DISPLAY is on
 * in the test site, so any error in plugin code shows up in the page).
 */
const PHP_ERROR_PATTERN =
	/(Fatal error|Parse error|Warning|Notice|Deprecated|Strict Standards):\s/;

/**
 * Test users created by tests/e2e/blueprint.json. Like the administrator,
 * they exist only inside the throwaway local test site.
 */
export const TEST_USERS = Object.freeze( {
	editor: 'test-editor',
	author: 'test-author',
	contributor: 'test-contributor',
	subscriber: 'test-subscriber',
} );

/**
 * Logs in to wp-admin.
 *
 * @param {import('@playwright/test').Page} page   Browser page.
 * @param {string}                          [user] User name (the Playground administrator by default).
 * @return {Promise<void>} Resolves once logged in.
 */
export async function logIn( page, user = PLAYGROUND_ADMIN.user ) {
	await page.goto( '/wp-login.php' );
	await page.locator( '#user_login' ).fill( user );
	await page.locator( '#user_pass' ).fill( PLAYGROUND_ADMIN.password );
	await page.locator( '#wp-submit' ).click();
	await expect( page.locator( '#wpadminbar' ) ).toBeVisible();
}

/**
 * Logs in to wp-admin as the Playground administrator.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves once the dashboard has loaded.
 */
export async function logInAsAdmin( page ) {
	await logIn( page );
}

/**
 * Asserts that the current page shows no PHP errors, warnings or notices.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when the check passes.
 */
export async function expectNoPhpErrors( page ) {
	expect( await page.content() ).not.toMatch( PHP_ERROR_PATTERN );
}
