/**
 * End-to-end tests for the settings release: the Settings → Sprocketry
 * Routes page, its form handler, and the effect of site-wide settings,
 * providers and presets on existing posts.
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/settings-release.md (section 5). Settings are site-wide, so
 * every test restores the built-in settings afterwards; the other specs
 * expect them.
 */

import path from 'node:path';

import { expect, openPost, test } from './helpers/fixtures.js';
import {
	TEST_USERS,
	expectNoPhpErrors,
	logIn,
	logInAsAdmin,
} from './helpers/wordpress.js';

const SETTINGS = '/wp-admin/options-general.php?page=sprocketry-routes';
const KENTING = path.resolve(
	'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx'
);

/** Tile host of the provider added in the tests; never contacted. */
const ADDED_TILES = /tiles\.example\.test/;

/**
 * Reads the configuration of the first viewer on the current page.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<{settings: Record<string, unknown>, tiles: Record<string, {url: string}>}>} Configuration.
 */
async function viewerConfig( page ) {
	const text = await page
		.locator( '.spr-routes-viewer__config' )
		.first()
		.textContent();

	return JSON.parse( text ?? '{}' );
}

/**
 * Opens the settings page as the administrator.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when the page has loaded.
 */
async function openSettings( page ) {
	await page.goto( SETTINGS );
	await expect(
		page.getByRole( 'heading', { name: 'Sprocketry Routes', level: 1 } )
	).toBeVisible();
}

/**
 * Confirms a pending change if the page asks for confirmation.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when no confirmation is pending.
 */
async function confirmIfAsked( page ) {
	const confirm = page.locator( '.spr-routes-settings__confirm' );

	if ( await confirm.isVisible() ) {
		await confirm.getByRole( 'button', { name: 'Confirm' } ).click();
	}
}

/**
 * Restores the built-in settings: display defaults, tolerances, all built-in
 * providers enabled with OpenStreetMap as default, and no added providers or
 * presets. GPX Viewer's option is left in place for the import test.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when done.
 */
async function restoreSettings( page ) {
	await page.context().clearCookies();
	await logInAsAdmin( page );
	await openSettings( page );
	await page
		.getByRole( 'button', { name: 'Restore built-in defaults' } )
		.click();

	await page.getByLabel( 'Sideways tolerance (m)' ).fill( '8' );
	await page.getByLabel( 'Elevation tolerance (m)' ).fill( '4' );
	await page
		.getByRole( 'button', { name: 'Save point reduction defaults' } )
		.click();

	for ( const name of [ 'OpenStreetMap', 'OpenTopoMap', 'CyclOSM' ] ) {
		await page.getByLabel( `Enable ${ name }` ).check();
	}

	await page.getByLabel( 'Make OpenStreetMap the default' ).check();
	await page.getByRole( 'button', { name: 'Save map providers' } ).click();
	await confirmIfAsked( page );

	for ( const label of [ /^Delete (?!preset)/, /^Delete preset / ] ) {
		for (;;) {
			const button = page.getByRole( 'button', { name: label } ).first();

			if ( ( await button.count() ) === 0 ) {
				break;
			}

			await button
				.locator( 'xpath=ancestor::details[1]/summary' )
				.click();
			await button.click();
			await confirmIfAsked( page );
		}
	}
}

/**
 * Opens a collapsed provider or preset form.
 *
 * @param {import('@playwright/test').Page} page    Browser page.
 * @param {string}                          summary Its summary text.
 * @return {Promise<import('@playwright/test').Locator>} The form's details element.
 */
async function openItem( page, summary ) {
	const item = page.locator( 'details.spr-routes-settings__item', {
		has: page.locator( 'summary', { hasText: summary } ),
	} );

	await item.locator( 'summary' ).click();

	return item;
}

test.describe( 'settings page', () => {
	test.beforeEach( async ( { page } ) => {
		await page.route( ADDED_TILES, ( route ) =>
			route.fulfill( { status: 404, body: '' } )
		);
		await logInAsAdmin( page );
	} );

	test.afterEach( async ( { page } ) => {
		await restoreSettings( page );
	} );

	test( 'administrators see the page under Settings; editors are refused (criteria 1, 23)', async ( {
		page,
	} ) => {
		await page.goto( '/wp-admin/options-general.php' );
		await page
			.locator( '#adminmenu' )
			.getByRole( 'link', { name: 'Sprocketry Routes' } )
			.click();
		await expect( page ).toHaveURL( /page=sprocketry-routes$/ );
		await expectNoPhpErrors( page );

		await page.context().clearCookies();
		await logIn( page, TEST_USERS.editor );
		await expect(
			page.locator( '#adminmenu' ).getByText( 'Sprocketry Routes' )
		).toHaveCount( 0 );

		const response = await page.goto( SETTINGS );
		expect( response?.status() ).toBe( 403 );
		await expect(
			page.getByRole( 'heading', { name: 'Sprocketry Routes' } )
		).toHaveCount( 0 );
	} );

	test( 'refused saves change nothing (criterion 2)', async ( {
		page,
		request,
	} ) => {
		const form = {
			action: 'sprocketry_routes_settings',
			operation: 'display',
			color: '#123456',
		};

		// Logged out, with a forged nonce.
		await request.post( '/wp-admin/admin-post.php', {
			form: { ...form, _wpnonce: 'forged' },
		} );

		// An editor's session, with a forged nonce.
		await page.context().clearCookies();
		await logIn( page, TEST_USERS.editor );
		await page.request.post( '/wp-admin/admin-post.php', {
			form: { ...form, _wpnonce: 'forged' },
		} );

		// The administrator, with a real nonce but a GET request.
		await page.context().clearCookies();
		await logInAsAdmin( page );
		await openSettings( page );
		const nonce = await page
			.locator( 'input[name="operation"][value="display"]' )
			.locator( 'xpath=..' )
			.locator( 'input[name="_wpnonce"]' )
			.inputValue();
		const get = await page.request.get(
			`/wp-admin/admin-post.php?${ new URLSearchParams( {
				...form,
				_wpnonce: nonce,
			} ) }`
		);
		expect( get.status() ).toBe( 403 );

		// The administrator, with a nonce for a different form.
		await page.request.post( '/wp-admin/admin-post.php', {
			form: {
				...form,
				_wpnonce: await page
					.locator( 'input[name="operation"][value="tolerances"]' )
					.locator( 'xpath=..' )
					.locator( 'input[name="_wpnonce"]' )
					.inputValue(),
			},
		} );

		await openPost( page, 'compat' );
		expect( ( await viewerConfig( page ) ).settings.color ).toBe(
			'#8b008b'
		);
	} );

	test( 'site-wide colour reaches existing posts; invalid fields are rejected one by one; restore resets (criteria 3, 4, 5, 22, 24)', async ( {
		page,
	} ) => {
		await openSettings( page );
		await page
			.locator( '#spr-routes-display' )
			.getByLabel( 'Track colour' )
			.fill( '#ff0000' );
		const width = page
			.locator( '#spr-routes-display' )
			.getByLabel( 'Track width (px)' );
		await width.evaluate( ( input ) => {
			/** @type {HTMLInputElement} */ ( input ).form?.setAttribute(
				'novalidate',
				''
			);
		} );
		await width.fill( '25' );
		await page
			.getByRole( 'button', { name: 'Save map display defaults' } )
			.click();

		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'If your site uses a page-caching plugin, clear its cache'
		);
		await expect( page.getByRole( 'alert' ).first() ).toContainText(
			'Not saved: enter a whole number from 1 to 20.'
		);
		await expect( width ).toHaveAttribute( 'aria-invalid', 'true' );
		await expect( width ).toHaveValue( '25' );
		await expect( width ).toHaveAccessibleDescription(
			/Not saved: enter a whole number from 1 to 20/
		);
		await expect(
			page.locator( '#spr-routes-display' ).getByLabel( 'Track colour' )
		).toHaveValue( '#ff0000' );
		await expectNoPhpErrors( page );

		await openPost( page, 'compat' );
		const changed = await viewerConfig( page );
		expect( changed.settings.color ).toBe( '#ff0000' );
		expect( changed.settings.width ).toBe( 5 );
		await expectNoPhpErrors( page );

		await openPost( page, 'two-maps' );
		expect( ( await viewerConfig( page ) ).settings.color ).toBe(
			'#ff0000'
		);

		await openSettings( page );
		await page.getByLabel( 'Sideways tolerance (m)' ).fill( '9' );
		await page
			.getByRole( 'button', { name: 'Save point reduction defaults' } )
			.click();
		await page
			.getByRole( 'button', { name: 'Restore built-in defaults' } )
			.click();
		await expect(
			page.locator( '#spr-routes-display' ).getByLabel( 'Track colour' )
		).toHaveValue( '#8b008b' );
		await expect( page.getByLabel( 'Sideways tolerance (m)' ) ).toHaveValue(
			'9'
		);

		await openPost( page, 'compat' );
		expect( ( await viewerConfig( page ) ).settings.color ).toBe(
			'#8b008b'
		);
	} );

	test( 'pins and direct scrolling (criteria 6, 7)', async ( { page } ) => {
		await openPost( page, 'compat' );
		await expect(
			page.locator( '.spr-routes-marker--start' ).first()
		).toBeVisible();

		await openSettings( page );
		await page
			.locator( '#spr-routes-display' )
			.getByLabel( 'Marker style' )
			.selectOption( 'pins' );
		await page
			.locator( '#spr-routes-display' )
			.getByLabel( 'Scrolling over maps' )
			.selectOption( 'direct' );
		await page
			.getByRole( 'button', { name: 'Save map display defaults' } )
			.click();

		await page.setViewportSize( { width: 1280, height: 600 } );
		await openPost( page, 'long-post' );
		const viewer = page.locator( '.spr-routes-viewer' ).first();
		await expect(
			viewer.locator( '.spr-routes-pin--start' )
		).toBeVisible();
		await expect(
			viewer.locator( '.spr-routes-marker--start' )
		).toHaveCount( 0 );

		const map = viewer.locator( '.spr-routes-viewer__map' );
		await map.scrollIntoViewIfNeeded();
		const box = await map.boundingBox();
		expect( box ).not.toBeNull();
		await page.mouse.move(
			( box?.x ?? 0 ) + ( box?.width ?? 0 ) / 2,
			( box?.y ?? 0 ) + ( box?.height ?? 0 ) / 2
		);

		const scale = viewer.locator( '.leaflet-control-scale-line' ).first();
		const scaleBefore = await scale.textContent();
		const scrollBefore = await page.evaluate( () => window.scrollY );
		await page.mouse.wheel( 0, 400 );

		// The wheel zooms the map (its scale changes) instead of scrolling the page.
		await expect( scale ).not.toHaveText( scaleBefore ?? '' );

		expect( await page.evaluate( () => window.scrollY ) ).toBe(
			scrollBefore
		);
		await expect(
			viewer.locator( '.spr-routes-viewer__hint' )
		).not.toHaveClass( /visible/ );
	} );

	test( 'the upload page starts with the saved tolerances (criterion 8)', async ( {
		page,
	} ) => {
		await openSettings( page );
		await page.getByLabel( 'Sideways tolerance (m)' ).fill( '12.5' );
		await page.getByLabel( 'Elevation tolerance (m)' ).fill( '2' );
		await page
			.getByRole( 'button', { name: 'Save point reduction defaults' } )
			.click();
		await expect( page.getByLabel( 'Sideways tolerance (m)' ) ).toHaveValue(
			'12.5'
		);

		await page.goto( '/wp-admin/admin.php?page=sprocketry-routes-files' );
		await page.getByLabel( 'GPX file' ).setInputFiles( KENTING );
		await expect( page.getByLabel( 'Sideways (m)' ) ).toHaveValue( '12.5' );
		await expect( page.getByLabel( 'Elevation (m)' ) ).toHaveValue( '2' );
	} );

	test( 'an added provider appears on every map, with its key masked in the admin (criteria 9, 11)', async ( {
		page,
	} ) => {
		await openSettings( page );
		const add = await openItem( page, 'Add a map provider' );
		await add.getByLabel( /^Short name/ ).fill( 'example-tiles' );
		// Markup in the name is shown as text, never run (code review CR-02).
		await add
			.getByLabel( 'Name shown on maps' )
			.fill( 'Example <i>tiles</i>' );
		await add
			.getByLabel( /^Tile address/ )
			.fill( 'https://tiles.example.test/{z}/{x}/{y}.png?key={apikey}' );
		await add
			.getByLabel( /^Attribution/ )
			.fill( '© <a href="https://example.test">Example</a>' );
		await add.getByLabel( /^Maximum zoom/ ).fill( '18' );
		await add
			.getByLabel( 'API key', { exact: true } )
			.fill( 'testkey9876' );
		await add.getByRole( 'button', { name: 'Add provider' } ).click();

		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Map provider "Example <i>tiles</i>" saved.'
		);
		expect( await page.content() ).not.toContain( 'testkey9876' );
		await expect( page.getByText( 'Saved key: ••••••76.' ) ).toBeAttached();

		await openPost( page, 'compat' );
		const config = await viewerConfig( page );
		expect( Object.keys( config.tiles ) ).toContain( 'example-tiles' );
		expect( config.tiles[ 'example-tiles' ]?.url ).toContain(
			'key=testkey9876'
		);
		await page.locator( '.leaflet-control-layers' ).first().hover();
		await expect(
			page.locator( '.leaflet-control-layers' ).first()
		).toContainText( 'Example <i>tiles</i>' );
		await expect( page.locator( '.leaflet-control-layers i' ) ).toHaveCount(
			0
		);

		// Disabled: the key is no longer in map pages.
		await openSettings( page );
		await page.getByLabel( 'Enable Example <i>tiles</i>' ).uncheck();
		await page
			.getByRole( 'button', { name: 'Save map providers' } )
			.click();
		await openPost( page, 'compat' );
		expect( await page.content() ).not.toContain( 'testkey9876' );
	} );

	test( 'disabling a provider used in posts asks first, then those maps fall back with an editor notice (criterion 13)', async ( {
		page,
	} ) => {
		await openSettings( page );
		await page.getByLabel( 'Enable CyclOSM' ).uncheck();
		await page
			.getByRole( 'button', { name: 'Save map providers' } )
			.click();

		const confirm = page.locator( '.spr-routes-settings__confirm' );
		await expect( confirm ).toContainText( 'Disabling these providers' );
		await expect(
			confirm.getByRole( 'link', { name: 'Tiles CycloSM' } )
		).toBeVisible();

		await openPost( page, 'tiles-cyclosm' );
		expect( ( await viewerConfig( page ) ).settings.tiles ).toBe(
			'cyclosm'
		);

		await openSettings( page );
		await page.getByLabel( 'Enable CyclOSM' ).uncheck();
		await page
			.getByRole( 'button', { name: 'Save map providers' } )
			.click();
		await confirm.getByRole( 'button', { name: 'Confirm' } ).click();
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Map providers saved.'
		);

		await openPost( page, 'tiles-cyclosm' );
		expect( ( await viewerConfig( page ) ).settings.tiles ).toBe( 'osm' );
		await expect( page.locator( '.spr-routes-notice' ) ).toContainText(
			'tiles="cyclosm" is not valid'
		);
	} );

	test( 'a preset applies to its posts; deleting it asks first, then those posts fall back with a notice (criteria 14, 16)', async ( {
		page,
	} ) => {
		await openSettings( page );
		const add = await openItem( page, 'Add a preset' );
		await add.getByLabel( /^Name/ ).fill( 'trip' );
		await add.getByLabel( 'Track colour' ).fill( '#0000ff' );
		await add.getByLabel( 'Marker style' ).selectOption( 'pins' );
		await add.getByRole( 'button', { name: 'Add preset' } ).click();
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			'Preset "trip" saved.'
		);

		await openPost( page, 'preset-trip' );
		const config = await viewerConfig( page );
		expect( config.settings.color ).toBe( '#0000ff' );
		expect( config.settings.markers ).toBe( 'pins' );
		expect( config.settings.width ).toBe( 5 );

		await openPost( page, 'compat' );
		expect( ( await viewerConfig( page ) ).settings.color ).toBe(
			'#8b008b'
		);

		await openSettings( page );
		await openItem( page, 'trip' );
		await page
			.getByRole( 'button', { name: 'Delete preset trip' } )
			.click();
		const confirm = page.locator( '.spr-routes-settings__confirm' );
		await expect(
			confirm.getByRole( 'link', { name: 'Preset trip' } )
		).toBeVisible();
		await confirm.getByRole( 'button', { name: 'Confirm' } ).click();

		await openPost( page, 'preset-trip' );
		expect( ( await viewerConfig( page ) ).settings.color ).toBe(
			'#8b008b'
		);
		await expect( page.locator( '.spr-routes-notice' ) ).toContainText(
			'The preset "trip" does not exist'
		);
	} );

	test( 'GPX Viewer settings are previewed and imported only on request (criterion 18)', async ( {
		page,
	} ) => {
		await openSettings( page );
		const section = page.locator( '#spr-routes-import' );
		await expect( section ).toContainText( 'Default map provider' );
		await expect(
			section.getByRole( 'row', { name: /Distance unit/ } )
		).toContainText( 'mi' );

		await openPost( page, 'compat' );
		expect( ( await viewerConfig( page ) ).settings.distanceUnit ).toBe(
			'km'
		);

		await openSettings( page );
		await section
			.getByRole( 'button', { name: /^Import( again)?$/ } )
			.click();
		await expect( page.getByRole( 'status' ).first() ).toContainText(
			"GPX Viewer's settings imported."
		);

		// After an import the section says when, and offers "Import again" (1.0.0).
		await expect( section ).toContainText( 'Imported on' );
		await expect( section ).toContainText(
			'Importing again overwrites any changes made to these settings since then.'
		);
		await expect(
			section.getByRole( 'button', { name: 'Import again', exact: true } )
		).toBeVisible();

		await openPost( page, 'compat' );
		const config = await viewerConfig( page );
		expect( config.settings.distanceUnit ).toBe( 'mi' );
		expect( config.settings.tiles ).toBe( 'opentopomap' );
		expect( config.settings.minElevationSpan ).toBe( 25 );
	} );
} );

test( 'shortcode markers and scroll attributes work on their own (criteria 6, 7)', async ( {
	page,
} ) => {
	await openPost( page, 'pins-direct' );
	const config = await viewerConfig( page );

	expect( config.settings.markers ).toBe( 'pins' );
	expect( config.settings.scroll ).toBe( 'direct' );
	await expect( page.locator( '.spr-routes-pin--finish' ) ).toBeVisible();
	await expectNoPhpErrors( page );
} );
