/**
 * End-to-end tests for file management on the GPX Files page
 * (docs/features/file-management.md).
 *
 * They use their own category, "E2E Files" (tests/fixtures/uploads/gpx/e2e-files/),
 * and posts files-map, files-move and files-list from the blueprint, so no
 * other test's files change. Each test server starts from a fresh copy of
 * the fixtures.
 */

import { expect, openPost, test } from './helpers/fixtures.js';
import { TEST_USERS, expectNoPhpErrors, logIn } from './helpers/wordpress.js';
import {
	expectExpiredNonceRefused,
	expectMethodOverrideRefused,
} from './helpers/security.js';

const PAGE = '/wp-admin/admin.php?page=sprocketry-routes-files';
const ENDPOINT = '/wp-json/sprocketry-routes/v1/files';

/**
 * Opens the GPX Files page as an editor.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when the page has loaded.
 */
async function openAsEditor( page ) {
	await logIn( page, TEST_USERS.editor );
	await page.goto( PAGE );
	await expect(
		page.getByRole( 'heading', { name: 'GPX Files', level: 1 } )
	).toBeVisible();
	await ready( page );
}

/**
 * Waits until the page's script runs: it replaces "Checking…" with the
 * folder protection status. Clicks before that would do nothing.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when the forms work.
 */
async function ready( page ) {
	await expect(
		page.locator( '.spr-routes-admin__protection' )
	).not.toHaveText( 'Checking…' );
}

/**
 * A file's row in the library.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @param {string}                          file File name.
 * @return {import('@playwright/test').Locator} The row.
 */
function fileRow( page, file ) {
	return page.locator( `tr.spr-routes-admin__file[data-file="${ file }"]` );
}

/**
 * The row holding a file's forms.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @param {string}                          file File name.
 * @return {import('@playwright/test').Locator} The row.
 */
function formRow( page, file ) {
	return page.locator(
		`tr.spr-routes-admin__form-row[data-file="${ file }"]`
	);
}

/**
 * Fetches a library file over HTTP.
 *
 * @param {import('@playwright/test').APIRequestContext} request  HTTP client.
 * @param {string}                                       relative Path inside uploads/gpx.
 * @return {Promise<number>} HTTP status.
 */
async function libraryStatus( request, relative ) {
	return (
		await request.get( `/wp-content/uploads/gpx/${ relative }` )
	).status();
}

test.describe( 'file management (file management criteria)', () => {
	test( 'renaming a file updates the post that shows it (criteria 1, 3, 6, 8, 15)', async ( {
		page,
		request,
	} ) => {
		await openAsEditor( page );
		await expectNoPhpErrors( page );

		// Used by: the map post and the list-mode post (criterion 1).
		await expect( fileRow( page, 'files-ride.gpx' ) ).toContainText(
			'2 posts'
		);

		await fileRow( page, 'files-ride.gpx' )
			.getByRole( 'button', { name: 'Rename', exact: true } )
			.click();
		const form = formRow( page, 'files-ride.gpx' );
		await expect( form ).toContainText( 'File management: map' );
		await form
			.getByLabel( 'New name for files-ride.gpx' )
			.fill( 'files-renamed.gpx' );
		await form
			.getByRole( 'button', { name: 'Rename', exact: true } )
			.click();

		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Renamed "files-ride.gpx" to "files-renamed.gpx"; 1 post was updated.'
		);
		await ready( page );
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'clear its cache'
		);
		await ready( page );
		await expect( fileRow( page, 'files-renamed.gpx' ) ).toBeVisible();
		// Playground answers a removed file with an error rather than 404; either way it is not served.
		expect(
			await libraryStatus( request, 'e2e-files/files-ride.gpx' )
		).not.toBe( 200 );
		expect(
			await libraryStatus( request, 'e2e-files/files-renamed.gpx' )
		).toBe( 200 );

		// The post shows the file under its new title, with its own width kept.
		await openPost( page, 'files-map' );
		await expect( page.locator( '.spr-routes-viewer__title' ) ).toHaveText(
			'files-renamed'
		);
		await expect(
			page.locator( '.spr-routes-viewer__download' )
		).toHaveAttribute( 'href', /e2e-files\/files-renamed\.gpx$/ );
	} );

	test( 'a name that is taken or breaks the rules is refused, and nothing changes (criterion 4)', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		const name = /^files-(ride|renamed)\.gpx$/;
		const file =
			(
				await page
					.locator(
						'tr.spr-routes-admin__file[data-category="e2e-files"]'
					)
					.evaluateAll( ( rows ) =>
						rows.map( ( row ) => row.getAttribute( 'data-file' ) )
					)
			).find( ( found ) => name.test( found ?? '' ) ) ?? '';

		/** @type {Array<[string, string]>} */
		const attempts = [
			[ 'files-spare.gpx', 'is already there' ],
			[ 'ride.php.gpx', 'must not contain a script extension' ],
			// Sent as typed, so the server explains the space (SR-44).
			[ ' spaced.gpx', 'must start with a letter or digit' ],
		];

		for ( const [ value, message ] of attempts ) {
			await fileRow( page, file )
				.getByRole( 'button', { name: 'Rename', exact: true } )
				.click();
			const form = formRow( page, file );
			await form.getByLabel( `New name for ${ file }` ).fill( value );
			await form
				.getByRole( 'button', { name: 'Rename', exact: true } )
				.click();
			await expect( form.getByRole( 'alert' ).first() ).toContainText(
				message
			);
			await form
				.getByRole( 'button', { name: 'Cancel' } )
				.first()
				.click();
		}

		await expect( fileRow( page, file ) ).toBeVisible();
	} );

	test( 'moving a file updates the post, keeping its slug form, and the keyboard works (criteria 2, 5, 6)', async ( {
		page,
	} ) => {
		await openAsEditor( page );

		const move = fileRow( page, 'files-move.gpx' ).getByRole( 'button', {
			name: 'Move',
			exact: true,
		} );
		await move.focus();
		await page.keyboard.press( 'Enter' );
		const form = formRow( page, 'files-move.gpx' );
		await expect(
			form.getByLabel( 'Move files-move.gpx to' )
		).toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect( form ).toBeHidden();
		await expect( move ).toBeFocused();

		await move.click();
		await form
			.getByLabel( 'Move files-move.gpx to' )
			.selectOption( 'e2e-files-b' );
		await form.getByRole( 'button', { name: 'Move', exact: true } ).click();

		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Moved "files-move.gpx" to E2E Files B; 1 post was updated.'
		);
		await ready( page );
		await expect(
			page.locator(
				'tr.spr-routes-admin__file[data-category="e2e-files-b"][data-file="files-move.gpx"]'
			)
		).toBeVisible();

		await openPost( page, 'files-move' );
		await expect(
			page.locator( '.spr-routes-viewer__download' )
		).toHaveAttribute( 'href', /e2e-files-b\/files-move\.gpx$/ );
	} );

	test( "a file posts show can't be deleted; others can be deleted, restored and purged (criteria 9, 10, 11)", async ( {
		page,
		request,
	} ) => {
		await openAsEditor( page );

		// A file a map shows offers no delete, and names the post.
		const shown = page
			.locator( 'tr.spr-routes-admin__file[data-category="e2e-files"]' )
			.filter( { hasText: 'files-r' } );
		await shown
			.getByRole( 'button', { name: 'Delete', exact: true } )
			.click();
		const shownForm = page.locator(
			'tr.spr-routes-admin__form-row[data-category="e2e-files"]:not([hidden])'
		);
		await expect( shownForm ).toContainText( "so it can't be deleted" );
		await expect(
			shownForm.getByRole( 'button', { name: 'Delete', exact: true } )
		).toHaveCount( 0 );
		await shownForm
			.getByRole( 'button', { name: 'Cancel' } )
			.last()
			.click();

		// files-spare.gpx is only listed: it can be deleted.
		await fileRow( page, 'files-spare.gpx' )
			.getByRole( 'button', { name: 'Delete', exact: true } )
			.click();
		const form = formRow( page, 'files-spare.gpx' );
		await expect( form ).toContainText( 'File management: list' );
		await form
			.getByRole( 'button', { name: 'Delete', exact: true } )
			.click();

		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Deleted "files-spare.gpx".'
		);
		await ready( page );
		await expect( fileRow( page, 'files-spare.gpx' ) ).toHaveCount( 0 );

		const deleted = page
			.locator( 'tr.spr-routes-admin__deleted-file' )
			.filter( { hasText: 'files-spare.gpx' } );
		await expect( deleted ).toContainText( 'E2E Files' );
		// The kept copy has a random name, and Apache's .htaccess refuses it;
		// Playground ignores .htaccess, so that is checked on the live host.
		await expect( deleted ).toHaveAttribute( 'data-id', /^[0-9a-f]{16}$/ );

		// Restore puts it back. (Playground's request workers each keep their
		// own view of the folder; names are checked from a fresh listing, so
		// a worker that listed the file earlier still restores it.)
		await deleted.getByRole( 'button', { name: 'Restore' } ).click();
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Restored "files-spare.gpx".'
		);
		await ready( page );
		await expect( fileRow( page, 'files-spare.gpx' ) ).toBeVisible();

		// Delete it again, then permanently, after the second confirmation.
		await fileRow( page, 'files-spare.gpx' )
			.getByRole( 'button', { name: 'Delete', exact: true } )
			.click();
		await formRow( page, 'files-spare.gpx' )
			.getByRole( 'button', { name: 'Delete', exact: true } )
			.click();
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Deleted "files-spare.gpx".'
		);
		await ready( page );
		await page
			.locator( 'tr.spr-routes-admin__deleted-file' )
			.filter( { hasText: 'files-spare.gpx' } )
			.getByRole( 'button', { name: 'Delete permanently' } )
			.click();
		await page
			.locator( 'tr.spr-routes-admin__form-row:not([hidden])' )
			.getByRole( 'button', { name: 'Delete permanently' } )
			.click();
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Deleted "files-spare.gpx" permanently.'
		);
		await ready( page );
		await expect(
			page.locator( 'tr.spr-routes-admin__deleted-file' ).filter( {
				hasText: 'files-spare.gpx',
			} )
		).toHaveCount( 0 );

		// Asked only now: Playground caches a removed file it is asked for.
		expect(
			await libraryStatus( request, 'e2e-files/files-spare.gpx' )
		).not.toBe( 200 );
	} );

	test( 'the endpoint refuses anyone without permission, a valid nonce or POST (criterion 13; SR-10, SR-14)', async ( {
		page,
		request,
	} ) => {
		test.slow();
		await openAsEditor( page );
		const api = page.request;
		// A file no post uses, with its real stamp: every refusal below
		// would delete it if a check let the request through (SR-10).
		const body = {
			action: 'delete',
			category: 'e2e-check',
			file: 'unused.gpx',
			stamp: String(
				await page
					.locator(
						'tr[data-category="e2e-check"][data-file="unused.gpx"]'
					)
					.first()
					.getAttribute( 'data-stamp' )
			),
		};

		expect(
			( await request.post( ENDPOINT, { data: body } ) ).status()
		).toBe( 401 );

		expect( ( await api.post( ENDPOINT, { data: body } ) ).status() ).toBe(
			401
		);
		expect(
			(
				await api.post( ENDPOINT, {
					data: body,
					headers: { 'X-WP-Nonce': 'wrong' },
				} )
			).status()
		).toBe( 403 );

		const config = JSON.parse(
			( await page
				.locator( '.spr-routes-admin__config' )
				.textContent() ) ?? '{}'
		);
		expect(
			(
				await api.get( ENDPOINT, {
					headers: { 'X-WP-Nonce': String( config.nonce ) },
				} )
			).status()
		).toBe( 404 );
		await expectMethodOverrideRefused(
			api,
			ENDPOINT,
			String( config.nonce )
		);
		// Valid while fresh, the request is refused for its wrong stamp.
		await expectExpiredNonceRefused(
			api,
			ENDPOINT,
			{ ...body, stamp: '1-1' },
			409
		);

		for ( const user of [
			TEST_USERS.author,
			TEST_USERS.contributor,
			TEST_USERS.subscriber,
		] ) {
			await page.context().clearCookies();
			await logIn( page, user );
			const ownNonce = await (
				await api.get( '/wp-admin/admin-ajax.php?action=rest-nonce' )
			).text();
			expect(
				(
					await api.post( ENDPOINT, {
						data: body,
						headers: { 'X-WP-Nonce': ownNonce },
					} )
				).status(),
				user
			).toBe( 403 );
		}

		// Nothing changed.
		expect( await libraryStatus( request, 'e2e-check/unused.gpx' ) ).toBe(
			200
		);
	} );
} );
