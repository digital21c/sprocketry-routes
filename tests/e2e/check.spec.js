/**
 * End-to-end tests for the shortcode check page (GPX Files → Shortcode check).
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/shortcode-check.md (section 6). The page reads the test posts
 * created by tests/e2e/blueprint.json, many of which have problems on purpose.
 */

import { expect, openPost, test } from './helpers/fixtures.js';
import { TEST_USERS, expectNoPhpErrors, logIn } from './helpers/wordpress.js';

const PAGE = '/wp-admin/admin.php?page=sprocketry-routes-check';

/**
 * Opens the check page as an editor and waits for the file checks.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when every file has been checked.
 */
async function openCheck( page ) {
	await logIn( page, TEST_USERS.editor );
	await page.goto( PAGE );
	await expect( page.locator( '.spr-routes-check__files' ) ).toHaveText(
		'The contents of every GPX file used have been checked.'
	);
}

/**
 * The rows of one post.
 *
 * @param {import('@playwright/test').Page} page  Browser page.
 * @param {string}                          title Post title.
 * @return {import('@playwright/test').Locator} Its map rows.
 */
function rowsOf( page, title ) {
	return page.locator( 'tr.spr-routes-check__map', {
		has: page.getByRole( 'link', { name: title, exact: true } ),
	} );
}

test.describe( 'shortcode check page', () => {
	test( 'editors find it under GPX Files; authors and visitors cannot reach it (criteria 1, 16)', async ( {
		page,
	} ) => {
		await logIn( page, TEST_USERS.editor );
		await page.goto( '/wp-admin/admin.php?page=sprocketry-routes-files' );
		await page
			.locator( '#adminmenu' )
			.getByRole( 'link', { name: 'Shortcode check' } )
			.click();
		await expect(
			page.getByRole( 'heading', { name: 'Shortcode check', level: 1 } )
		).toBeVisible();
		await expectNoPhpErrors( page );

		await page.context().clearCookies();
		await logIn( page, TEST_USERS.author );
		expect( ( await page.goto( PAGE ) )?.status() ).toBe( 403 );

		await page.context().clearCookies();
		await page.goto( PAGE );
		await expect( page ).toHaveURL( /wp-login\.php/ );
	} );

	test( 'every problem is listed with the same message as on the post (criteria 3, 6–10)', async ( {
		page,
	} ) => {
		await openCheck( page );

		await expect( rowsOf( page, 'Missing file' ) ).toContainText(
			'Error: The file "missing.gpx" was not found in the uploads/gpx/e2e-tests/ folder.'
		);
		await expect( rowsOf( page, 'Unknown category' ) ).toContainText(
			'Error: There is no category called "Atlantis".'
		);
		await expect( rowsOf( page, 'Path traversal' ) ).toContainText(
			'Error: The gpx-file attribute must be a plain file name'
		);
		await expect( rowsOf( page, 'Broken file' ) ).toContainText(
			'Error: The GPX file could not be read:'
		);
		await expect( rowsOf( page, 'Glitch' ) ).toContainText( 'Data: ' );
		await expect( rowsOf( page, 'Bare shortcode' ) ).toContainText(
			'Note: A [gpx-view] shortcode with no attributes'
		);
		// A Trip overview with a colour (trip overview, criterion 11).
		await expect( rowsOf( page, 'Trip beside a map' ) ).toContainText(
			'Warning: The color attribute has no effect on a trip overview'
		);
		await expect( rowsOf( page, 'Draft with a problem' ) ).toContainText(
			'Warning: The shortcode attribute width="0" is not valid'
		);
		await expect(
			page
				.locator( 'tr', {
					has: page.getByRole( 'link', {
						name: 'Draft with a problem',
					} ),
				} )
				.locator( '.spr-routes-check__status' )
		).toHaveText( 'Draft' );

		// Trashed posts and escaped shortcodes are not checked.
		await expect( page.locator( '.spr-routes-check' ) ).not.toContainText(
			'Trashed-category'
		);
		await expect( page.locator( '.spr-routes-check' ) ).not.toContainText(
			'Escaped-category'
		);

		// The same wording as the editor notice on the post itself.
		const warning = await rowsOf( page, 'Invalid attributes' )
			.locator( 'li[data-severity="warning"]' )
			.first()
			.textContent();
		await expect(
			page.locator( '.spr-routes-check__summary' )
		).toContainText(
			/Posts checked: \d+\. Maps: \d+\. Errors: [1-9]\d*\. Warnings: [1-9]\d*\. Data problems: [1-9]\d*\./
		);
		await expectNoPhpErrors( page );

		await openPost( page, 'invalid-attributes' );
		await expect(
			page.locator( '.spr-routes-notice' ).first()
		).toContainText( ( warning ?? '' ).replace( /^Warning: /, '' ) );
	} );

	test( 'posts are worst first; clean maps appear only on request (criteria 11, 12, 17)', async ( {
		page,
	} ) => {
		await openCheck( page );

		const ranks = await page
			.locator( 'tbody.spr-routes-check__post' )
			.evaluateAll( ( groups ) =>
				groups.map( ( group ) =>
					Number( /** @type {HTMLElement} */ ( group ).dataset.rank )
				)
			);
		expect( ranks ).toEqual( [ ...ranks ].sort( ( a, b ) => b - a ) );

		const clean = rowsOf( page, 'Compatibility' );
		await expect( clean ).toBeHidden();

		const showAll = page.getByLabel( 'Show maps without problems too' );
		await showAll.focus();
		await page.keyboard.press( 'Space' );
		await expect( clean ).toBeVisible();
		await expect( clean ).toContainText( 'No problems' );

		await page.keyboard.press( 'Space' );
		await expect( clean ).toBeHidden();
	} );

	test( 'unused files are listed and the page changes nothing (criteria 13, 14)', async ( {
		page,
	} ) => {
		await openCheck( page );

		const unused = page.locator( '.spr-routes-check__unused' );
		await expect(
			unused.getByRole( 'row', { name: /unused\.gpx/ } )
		).toContainText( 'E2E Check' );
		await expect(
			unused.getByRole( 'link', { name: '2026-04-23_Kenting_Loop.gpx' } )
		).toHaveCount( 0 );

		await expect( page.locator( '.spr-routes-check form' ) ).toHaveCount(
			0
		);
		await page.getByRole( 'link', { name: 'Check again' } ).click();
		await expect( page ).toHaveURL( /page=sprocketry-routes-check$/ );
	} );
} );
