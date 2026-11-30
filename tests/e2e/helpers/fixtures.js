/**
 * Playwright test fixtures shared by the end-to-end specs.
 *
 * Map tiles are never fetched from the real tile servers during tests: every
 * tile request is answered with a blank image. That keeps the tests fast and
 * offline-safe, and respects the tile providers' usage policies.
 */

import { test as base, expect } from '@playwright/test';

/** A 1×1 transparent PNG. */
const BLANK_TILE = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);

/** Hosts of the three approved tile providers. */
export const TILE_HOSTS =
	/tile\.openstreetmap\.org|tile\.opentopomap\.org|tile-cyclosm\.openstreetmap\.fr/;

export const test = base.extend( {
	page: async ( { page }, runTest ) => {
		await page.route( TILE_HOSTS, ( route ) =>
			route.fulfill( {
				status: 200,
				contentType: 'image/png',
				body: BLANK_TILE,
			} )
		);
		await runTest( page );
	},
} );

export { expect };

/**
 * Opens a test post by its slug and waits for its viewers to be ready.
 *
 * @param {import('@playwright/test').Page} page        Browser page.
 * @param {string}                          slug        Post slug from tests/e2e/blueprint.json.
 * @param {boolean}                         [waitReady] Wait for every working viewer to finish loading.
 * @return {Promise<void>} Resolves when the page is ready.
 */
export async function openPost( page, slug, waitReady = true ) {
	await page.goto( `/?name=${ slug }` );

	if ( waitReady ) {
		await expect(
			page.locator(
				'.spr-routes-viewer:not(.spr-routes-viewer--unavailable):not(.spr-routes-viewer--ready):not(.spr-routes-viewer--failed)'
			)
		).toHaveCount( 0 );
	}
}
