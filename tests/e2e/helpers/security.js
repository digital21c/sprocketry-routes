/**
 * Shared end-to-end checks for the plugin's REST routes (security review
 * SR-10 and SR-14): an expired nonce and a GET sent as "POST" through
 * WordPress's _method override must both be refused.
 */

import { expect } from './fixtures.js';

/**
 * The header the test site's must-use plugin reads (tests/e2e/blueprint.json):
 * nonces made or checked in a request that carries it last this many seconds.
 */
const NONCE_LIFE_HEADER = 'X-E2E-Nonce-Life';

/**
 * Seconds a short nonce lasts. WordPress accepts a nonce for one to two
 * half-lives, so this leaves at least three seconds to use it while valid.
 */
const NONCE_LIFE = 6;

/**
 * Checks that a request with an expired REST nonce is refused, after first
 * showing that the same nonce worked while it was valid, so the check
 * can fail.
 *
 * @param {import('@playwright/test').APIRequestContext} api        The logged-in browser's request context.
 * @param {string}                                       endpoint   Route path.
 * @param {Record<string, unknown>}                      data       JSON body; it must not change anything.
 * @param {number}                                       whileValid Status expected while the nonce is valid.
 * @return {Promise<void>} Resolves when both requests have been checked.
 */
export async function expectExpiredNonceRefused(
	api,
	endpoint,
	data,
	whileValid
) {
	const life = { [ NONCE_LIFE_HEADER ]: String( NONCE_LIFE ) };
	const nonce = await (
		await api.get( '/wp-admin/admin-ajax.php?action=rest-nonce', {
			headers: life,
		} )
	).text();
	const send = async () =>
		(
			await api.post( endpoint, {
				data,
				headers: { ...life, 'X-WP-Nonce': nonce },
			} )
		).status();

	expect( await send(), 'while the nonce is valid' ).toBe( whileValid );
	await new Promise( ( resolve ) =>
		setTimeout( resolve, ( NONCE_LIFE + 1 ) * 1000 )
	);
	expect( await send(), 'after the nonce has expired' ).toBe( 403 );
}

/**
 * Checks that a GET which WordPress routes to the POST handler through
 * "?_method=POST" is refused by the permission check (SR-14).
 *
 * @param {import('@playwright/test').APIRequestContext} api      The logged-in browser's request context.
 * @param {string}                                       endpoint Route path.
 * @param {string}                                       nonce    A valid REST nonce.
 * @return {Promise<void>} Resolves when the request has been checked.
 */
export async function expectMethodOverrideRefused( api, endpoint, nonce ) {
	expect(
		(
			await api.get( `${ endpoint }?_method=POST`, {
				headers: { 'X-WP-Nonce': nonce },
			} )
		).status()
	).toBe( 403 );
}
