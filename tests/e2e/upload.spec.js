/**
 * End-to-end tests for the upload release: the GPX Files page, the save
 * endpoint and the folder protection. List mode, now the Trip overview
 * map, is tested in overview.spec.js.
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/upload-release.md (section 6). The test site's GPX library is
 * a fresh copy in .playground/9411/gpx/ (scripts/playground.mjs), so these
 * tests can read what the plugin wrote.
 */

import path from 'node:path';

import { expect, openPost, test } from './helpers/fixtures.js';
import { TEST_USERS, expectNoPhpErrors, logIn } from './helpers/wordpress.js';
import {
	expectExpiredNonceRefused,
	expectMethodOverrideRefused,
} from './helpers/security.js';

const FIXTURES = path.resolve( 'tests/fixtures/uploads/gpx' );
const PAGE = '/wp-admin/admin.php?page=sprocketry-routes-files';
const ENDPOINT = '/wp-json/sprocketry-routes/v1/tracks';
const KENTING = path.resolve(
	'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx'
);
const UPLOADED = 'e2e-uploads/kenting-upload.gpx';

/**
 * Reads a file from the test site's GPX library over HTTP.
 *
 * Files are read through the site rather than from this machine's disk:
 * WordPress Playground does not reliably write new files back to the folder
 * it was started with (docs/decisions.md), but the site's own view is always
 * consistent.
 *
 * @param {import('@playwright/test').APIRequestContext} request  HTTP client.
 * @param {string}                                       relative Path inside uploads/gpx, e.g. "e2e-uploads/a.gpx".
 * @return {Promise<{status: number, text: string}>} Status and body.
 */
async function libraryFile( request, relative ) {
	const response = await request.get(
		`/wp-content/uploads/gpx/${ relative }`
	);

	return { status: response.status(), text: await response.text() };
}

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
}

/**
 * Chooses a file and waits for the preview.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @param {string}                          file Path of the file to choose.
 * @return {Promise<void>} Resolves when the preview shows.
 */
async function chooseFile( page, file ) {
	await page.getByLabel( 'GPX file' ).setInputFiles( file );
	await expect( page.locator( '.spr-routes-admin__preview' ) ).toBeVisible();
}

/**
 * Ticks every warning acknowledgement on the page.
 *
 * The real Kenting Loop file, already reduced by GPX Viewer, has long straight
 * stretches and repeated points, which the data checks report.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @return {Promise<void>} Resolves when all are ticked.
 */
async function acknowledgeWarnings( page ) {
	for ( const box of await page
		.locator( '.spr-routes-admin__warnings input' )
		.all() ) {
		await box.check();
	}
}

/**
 * Reads the REST nonce the page gives the editor.
 *
 * @param {import('@playwright/test').Page} page Browser page on the GPX Files page.
 * @return {Promise<string>} The nonce.
 */
async function nonce( page ) {
	const config = JSON.parse(
		( await page.locator( '.spr-routes-admin__config' ).textContent() ) ??
			'{}'
	);

	return String( config.nonce );
}

/** A minimal valid save request. */
const BODY = {
	category: 'e2e-uploads',
	fileName: 'endpoint-test.gpx',
	trackName: 'Endpoint test',
	replace: false,
	segments: [
		[
			[ '22.0000000', '120.0000000', '10', null ],
			[ '22.0009000', '120.0000000', '12', null ],
		],
	],
	waypoints: [],
};

test.describe( 'access (criteria 1, 2)', () => {
	test( 'editors see the GPX Files page; authors and subscribers are refused', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		// The menu item and, since 0.5.0, the first item of its submenu.
		await expect(
			page
				.locator( '#adminmenu' )
				.getByRole( 'link', { name: 'GPX Files', exact: true } )
				.first()
		).toBeVisible();
		await expectNoPhpErrors( page );

		for ( const user of [ TEST_USERS.author, TEST_USERS.subscriber ] ) {
			await page.context().clearCookies();
			await logIn( page, user );
			await expect(
				page
					.locator( '#adminmenu' )
					.getByRole( 'link', { name: 'GPX Files' } )
			).toHaveCount( 0 );

			await page.goto( PAGE );
			await expect(
				page.getByText(
					'Sorry, you are not allowed to access this page.'
				)
			).toBeVisible();
		}
	} );

	test( 'the save endpoint refuses anyone without permission, a valid nonce and POST (timestamp removal criterion 11; SR-10, SR-14)', async ( {
		page,
		request,
	} ) => {
		test.slow();
		// Logged out.
		const anonymous = await request.post( ENDPOINT, { data: BODY } );
		expect( anonymous.status() ).toBe( 401 );

		await openAsEditor( page );
		const valid = await nonce( page );
		const api = page.request;

		// Logged in, but no nonce or a wrong one: WordPress treats the request as logged out.
		expect( ( await api.post( ENDPOINT, { data: BODY } ) ).status() ).toBe(
			401
		);
		expect(
			(
				await api.post( ENDPOINT, {
					data: BODY,
					headers: { 'X-WP-Nonce': 'wrong' },
				} )
			).status()
		).toBe( 403 );

		// Not POST.
		expect(
			(
				await api.get( ENDPOINT, { headers: { 'X-WP-Nonce': valid } } )
			).status()
		).toBe( 404 );
		await expectMethodOverrideRefused( api, ENDPOINT, valid );
		// Valid while fresh, the request is refused for its missing fields.
		await expectExpiredNonceRefused( api, ENDPOINT, {}, 400 );

		// Each role without edit_others_posts, with its own valid nonce
		// (code review CR-15 added the contributor and subscriber).
		for ( const user of [
			TEST_USERS.author,
			TEST_USERS.contributor,
			TEST_USERS.subscriber,
		] ) {
			await page.context().clearCookies();
			await logIn( page, user );
			// WordPress core hands any logged-in user a REST nonce here.
			const ownNonce = await (
				await api.get( '/wp-admin/admin-ajax.php?action=rest-nonce' )
			).text();
			const refused = await api.post( ENDPOINT, {
				data: BODY,
				headers: { 'X-WP-Nonce': ownNonce },
			} );
			expect( refused.status(), user ).toBe( 403 );
		}

		expect(
			( await libraryFile( request, 'e2e-uploads/endpoint-test.gpx' ) )
				.status
		).toBe( 404 );
	} );

	test( 'the save endpoint refuses invalid data even when the browser is bypassed (criterion 15)', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		const headers = { 'X-WP-Nonce': await nonce( page ) };

		/** @type {Array<[string, unknown]>} */
		const invalid = [
			[ 'fileName', '../escape.gpx' ],
			[ 'category', 'atlantis' ],
			[
				'segments',
				[
					[
						[ '91', '0', null, null ],
						[ '0', '0', null, null ],
					],
				],
			],
		];

		for ( const [ field, value ] of invalid ) {
			const response = await page.request.post( ENDPOINT, {
				data: { ...BODY, [ field ]: value },
				headers,
			} );

			expect( response.status() ).toBe( 400 );
		}

		expect(
			(
				await libraryFile(
					page.request,
					'e2e-uploads/endpoint-test.gpx'
				)
			).status
		).toBe( 404 );
		expect(
			( await libraryFile( page.request, 'escape.gpx' ) ).status
		).toBe( 404 );
	} );
} );

test.describe( 'upload (criteria 3–7, 12–14, 17, 18)', () => {
	/**
	 * Chooses the Kenting Loop file, names it kenting-upload.gpx in E2E Uploads
	 * and saves it, confirming the replacement if an earlier run left one.
	 *
	 * @param {import('@playwright/test').Page} page      Browser page.
	 * @param {string}                          trackName Track name to save.
	 * @return {Promise<void>} Resolves when the save succeeded.
	 */
	async function saveKenting( page, trackName ) {
		await page.getByLabel( 'Track name' ).fill( trackName );
		await page
			.getByLabel( 'Category' )
			.selectOption( { label: 'E2E Uploads' } );
		await page.getByLabel( 'File name' ).fill( 'kenting-upload.gpx' );
		await acknowledgeWarnings( page );

		const replace = page.getByLabel(
			/Replace the existing file of this name/
		);

		if ( await replace.isVisible() ) {
			await replace.check();
		}

		await page.getByRole( 'button', { name: 'Save to library' } ).click();
		await expect(
			page.locator( '.spr-routes-admin__result code' )
		).toHaveText(
			'[gpx-view category="E2E Uploads" gpx-file="kenting-upload.gpx"]'
		);
	}

	test( 'the real Kenting Loop ride uploads, saves cleanly and shows the same figures as the preview', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		await chooseFile( page, KENTING );

		await expect( page.getByLabel( 'Track name' ) ).toHaveValue(
			'Kenting Loop'
		);
		await expect( page.getByLabel( 'File name' ) ).toHaveValue(
			'2026-04-23_Kenting_Loop.gpx'
		);
		await expect(
			page.locator( '.spr-routes-admin__checks li' )
		).toHaveText( [
			'Start and end of every segment unchanged: Passed',
			'Every removed point within the tolerances: Passed',
			'No more points than the original: Passed',
		] );
		await expect(
			page.locator( '.spr-routes-admin__map .leaflet-overlay-pane path' )
		).toHaveCount( 2 );

		// A file GPX Viewer already reduced raises no data warnings (fewer-warnings 6).
		await expect(
			page.locator( '.spr-routes-admin__warnings input' )
		).toHaveCount( 0 );

		// The preview chart uses the viewer's colours: a dark line over the track colour.
		const chartLine = page.locator(
			'.spr-routes-admin__chart .spr-routes-chart__line'
		);
		await expect( chartLine ).toHaveCSS( 'stroke', 'rgb(30, 30, 30)' );
		await expect(
			page.locator( '.spr-routes-admin__chart .spr-routes-chart__area' )
		).toHaveCSS( 'fill', 'rgb(139, 0, 139)' );

		// The original track (grey, a little longer) stays inside the chart's frame.
		// Its coordinates are compared, not its drawn box, which includes line joins.
		const chartBorder = page.locator(
			'.spr-routes-admin__chart .spr-routes-chart__frame'
		);
		const right =
			Number( await chartBorder.getAttribute( 'x' ) ) +
			Number( await chartBorder.getAttribute( 'width' ) );
		const d =
			( await page
				.locator(
					'.spr-routes-admin__chart .spr-routes-chart__background'
				)
				.getAttribute( 'd' ) ) ?? '';
		const overhang =
			Math.max(
				...[ ...d.matchAll( /[ML]([\d.]+),/g ) ].map( ( match ) =>
					Number( match[ 1 ] )
				)
			) - right;

		expect( overhang ).toBeLessThanOrEqual( 0 );

		// Both tracks are drawn at a real size, not squashed into a map that was measured while hidden.
		for ( const line of [ 'original', 'reduced' ] ) {
			const box = await page
				.locator(
					`.spr-routes-admin__map path.spr-routes-preview__${ line }`
				)
				.boundingBox();

			expect( box?.width ?? 0 ).toBeGreaterThan( 100 );
			expect( box?.height ?? 0 ).toBeGreaterThan( 100 );
		}

		const reduced = ( /** @type {string} */ label ) =>
			page
				.locator( '.spr-routes-admin__comparison tr', {
					hasText: label,
				} )
				.locator( 'td' )
				.nth( 1 );
		const distance = await reduced( 'Distance' ).textContent();
		const gainLoss = await reduced( 'Elevation gain / loss' ).textContent();

		await saveKenting( page, 'Kenting Loop' );

		const saved = await libraryFile( page.request, UPLOADED );
		expect( saved.status ).toBe( 200 );
		expect( saved.text ).toMatch(
			/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<gpx version="1\.1" creator="Sprocketry Routes"/
		);
		expect( saved.text ).toContain( '<name>Kenting Loop</name>' );
		expect( saved.text ).not.toMatch( /extensions|gpxtpx|<metadata/ );
		// Timestamps are removed by default (timestamp removal criteria 1, 2).
		expect( saved.text ).not.toContain( '<time>' );

		await openPost( page, 'uploaded-ride' );
		const viewer = page.locator( '.spr-routes-viewer' );
		await expect( viewer.locator( '[data-stat="distance"]' ) ).toHaveText(
			distance ?? ''
		);
		await expect( viewer.locator( '[data-stat="gain"]' ) ).toHaveText(
			( gainLoss ?? '' ).split( ' / ' )[ 0 ] ?? ''
		);
		// No times, so no duration; the chart still works (timestamp removal criterion 12).
		await expect( viewer.locator( '[data-stat="duration"]' ) ).toHaveText(
			'—'
		);
		await expect( viewer.getByRole( 'slider' ) ).toBeVisible();
	} );

	test( 'unticking "Remove timestamps" keeps the times exactly as recorded (timestamp removal criteria 1, 3)', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		await chooseFile( page, KENTING );

		const removeTimes = page.getByLabel(
			'Remove timestamps (the date and time of each point)'
		);
		const duration = page
			.locator( '.spr-routes-admin__comparison tr', {
				hasText: 'Duration',
			} )
			.locator( 'td' );

		await expect( removeTimes ).toBeChecked();
		await expect( duration.nth( 1 ) ).toHaveText( '—' );
		await expect( duration.nth( 2 ) ).toHaveText( 'Removed' );

		await removeTimes.focus();
		await page.keyboard.press( 'Space' );
		await expect( removeTimes ).not.toBeChecked();
		await expect( duration.nth( 1 ) ).toHaveText(
			( await duration.nth( 0 ).textContent() ) ?? ''
		);

		await saveKenting( page, 'Kenting Loop' );

		const saved = await libraryFile( page.request, UPLOADED );
		expect( saved.text ).toContain( '<time>2026-04-23T' );

		await openPost( page, 'uploaded-ride' );
		await expect(
			page.locator( '.spr-routes-viewer [data-stat="duration"]' )
		).not.toHaveText( '—' );
		await expectNoPhpErrors( page );
	} );

	test( 'replacing a file needs confirmation (criterion 14)', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		await chooseFile( page, KENTING );
		await saveKenting( page, 'Kenting first' );

		await page.getByLabel( 'Track name' ).fill( 'Kenting again' );
		const save = page.getByRole( 'button', { name: 'Save to library' } );
		const replace = page.getByLabel(
			/Replace the existing file of this name/
		);

		await expect( replace ).toBeVisible();
		await expect( replace ).not.toBeChecked();
		await expect( save ).toBeDisabled();

		await replace.check();
		await save.click();
		await expect(
			page.locator( '.spr-routes-admin__result code' )
		).toBeVisible();
		expect(
			( await libraryFile( page.request, UPLOADED ) ).text
		).toContain( '<name>Kenting again</name>' );
	} );

	test( 'unusable files are refused with the reason (criterion 3)', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		await page
			.getByLabel( 'GPX file' )
			.setInputFiles( path.join( FIXTURES, 'e2e-tests', 'broken.gpx' ) );

		await expect( page.locator( '.spr-routes-admin__problem' ) ).toHaveText(
			"This file can't be used: the file is not well-formed XML."
		);
		await expect(
			page.locator( '.spr-routes-admin__preview' )
		).toBeHidden();
	} );

	test( 'tolerances and names are checked, and warnings must be acknowledged (criteria 6, 7, 18)', async ( {
		page,
	} ) => {
		await openAsEditor( page );
		await chooseFile(
			page,
			path.resolve( 'tests/fixtures/upload-inputs/zigzag.gpx' )
		);
		const save = page.getByRole( 'button', { name: 'Save to library' } );

		await page.getByLabel( 'Sideways (m)' ).fill( '0.4' );
		await expect(
			page.locator( '.spr-routes-admin__tolerance-problem' )
		).toHaveText( 'Each tolerance must be from 0.5 to 50 m.' );
		await expect( save ).toBeDisabled();

		await page.getByLabel( 'File name' ).fill( 'ride.php.gpx' );
		await expect(
			page.locator( '#spr-routes-file-name-problem' )
		).toHaveText(
			'The file name must not contain a script extension such as .php before .gpx.'
		);

		await page.getByLabel( 'File name' ).fill( 'zigzag.gpx' );
		await page.getByLabel( 'Sideways (m)' ).fill( '50' );
		await page.getByLabel( 'Elevation (m)' ).fill( '50' );
		await expect(
			page.locator( '.spr-routes-admin__warnings' )
		).toContainText( 'The distance changes by' );
		await expect( save ).toBeDisabled();

		await acknowledgeWarnings( page );
		await expect( save ).toBeEnabled();
	} );
} );

test.describe( 'library and protection (criteria 19–22)', () => {
	test( 'the library lists files with point counts, and Copy shortcode copies the minimal shortcode', async ( {
		page,
		context,
	} ) => {
		await context.grantPermissions( [
			'clipboard-read',
			'clipboard-write',
		] );
		await openAsEditor( page );

		const row = page.locator( '.spr-routes-admin__library tr', {
			hasText: '2026-04-23_Kenting_Loop.gpx',
		} );
		await expect( row.locator( 'td' ).nth( 3 ) ).toHaveText( '239' );

		await row.getByRole( 'button', { name: 'Copy shortcode' } ).click();
		await expect(
			row.getByRole( 'button', { name: 'Copied' } )
		).toBeVisible();
		expect(
			await page.evaluate( () => navigator.clipboard.readText() )
		).toBe(
			'[gpx-view category="GPX Cycling Taiwan" gpx-file="2026-04-23_Kenting_Loop.gpx"]'
		);
	} );

	test( 'the plugin writes only its own .htaccess block, and the status check reports what it finds', async ( {
		page,
	} ) => {
		await openAsEditor( page );

		const htaccess = ( await libraryFile( page.request, '.htaccess' ) )
			.text;
		expect( htaccess ).toContain( 'AddDefaultCharset UTF-8' );
		expect( htaccess ).toContain( '# BEGIN Sprocketry Routes' );
		expect( htaccess ).toContain( 'RewriteRule !\\.gpx$ - [F,NC]' );
		expect( htaccess ).toContain( '# END Sprocketry Routes' );

		// The local test site does not run Apache, so the rules cannot take effect there;
		// the status check must say so and name what is missing.
		const status = page.locator( '.spr-routes-admin__protection' );
		await expect( status ).toHaveAttribute( 'data-state', 'not-protected' );
		await expect( status ).toContainText(
			'files are not forced to download'
		);
	} );
} );

test.describe( 'shortcode reference (shortcode reference criteria 1, 3)', () => {
	test( 'the reference is closed until opened, and lists every display option', async ( {
		page,
	} ) => {
		await openAsEditor( page );

		const heading = page.getByRole( 'heading', {
			name: 'Shortcode reference',
			level: 2,
		} );
		const options = page.getByRole( 'table', { name: 'Display options' } );

		await expect( heading ).toBeVisible();
		await expect( options ).toBeHidden();

		// The keyboard opens it.
		await page.locator( '.spr-routes-admin__reference summary' ).focus();
		await page.keyboard.press( 'Enter' );
		await expect( options ).toBeVisible();
		await expect( options.locator( 'tbody tr' ) ).toHaveCount( 17 );
		await expect(
			options.getByRole( 'row', { name: /^map-height/ } )
		).toContainText( 'a whole number from 150 to 1200' );
		await expect(
			page.getByRole( 'link', {
				name: 'Shortcode check lists every problem on the site.',
			} )
		).toBeVisible();
		// Editors can't change settings, so they get no link to them.
		await expect(
			page.getByRole( 'link', {
				name: 'Change the site-wide settings and presets.',
			} )
		).toHaveCount( 0 );
	} );
} );
