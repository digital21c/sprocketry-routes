/**
 * End-to-end tests for the single-map viewer, on a desktop browser.
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/single-map-viewer.md (section 7). Test posts are created by
 * tests/e2e/blueprint.json; GPX files come from tests/fixtures/uploads/gpx/.
 */

import { TILE_HOSTS, expect, openPost, test } from './helpers/fixtures.js';
import { expectNoPhpErrors, logInAsAdmin } from './helpers/wordpress.js';

const KENTING = '#spr-routes-viewer-2';
const UNAVAILABLE = 'This route map is unavailable.';
const NOTICE = '.spr-routes-notice';

/**
 * Locates a viewer's elements.
 *
 * @param {import('@playwright/test').Page} page     Browser page.
 * @param {string}                          selector Viewer selector.
 */
function parts( page, selector ) {
	const root = page.locator( selector );

	return {
		root,
		chart: root.getByRole( 'slider' ),
		dot: root.locator( 'path.spr-routes-position' ),
		track: root.locator(
			'.leaflet-overlay-pane path:not(.spr-routes-position)'
		),
		scale: root.locator( '.leaflet-control-scale-line' ).first(),
		stat: ( /** @type {string} */ key ) =>
			root.locator( `[data-stat="${ key }"]` ),
	};
}

/**
 * Moves the mouse to a fraction of the way across a chart.
 *
 * @param {import('@playwright/test').Page}    page     Browser page.
 * @param {import('@playwright/test').Locator} chart    Chart slider.
 * @param {number}                             fraction 0 (left edge) to 1 (right edge).
 * @return {Promise<void>} Resolves after the move.
 */
async function hoverChart( page, chart, fraction ) {
	await chart.scrollIntoViewIfNeeded();
	const box = await chart.boundingBox();

	expect( box ).not.toBeNull();

	if ( box ) {
		await page.mouse.move(
			box.x + box.width * fraction,
			box.y + box.height / 2
		);
	}
}

test.describe( 'existing posts (criteria 1–8)', () => {
	test( 'the Kenting Loop shortcode shows map, header, chart and the same figures as before', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );

		await expect( viewer.track ).toHaveCount( 1 );
		await expect( viewer.track ).toHaveAttribute( 'stroke', '#8b008b' );
		await expect( viewer.track ).toHaveAttribute( 'stroke-width', '5' );
		await expect(
			viewer.root.locator( '.spr-routes-marker--start' )
		).toHaveCount( 1 );
		await expect(
			viewer.root.locator( '.spr-routes-marker--finish' )
		).toHaveCount( 1 );
		await expect(
			viewer.root.locator( '.spr-routes-viewer__title' )
		).toHaveText( '2026-04-23_Kenting_Loop' );
		await expect( viewer.chart ).toBeVisible();

		const figures = {
			name: 'Kenting Loop',
			distance: '42.8 km',
			'min-elevation': '8 m',
			'max-elevation': '120 m',
			gain: '338 m',
			loss: '337 m',
			duration: '5 h 46 min',
		};

		for ( const [ key, value ] of Object.entries( figures ) ) {
			await expect( viewer.stat( key ) ).toHaveText( value );
		}

		await expectNoPhpErrors( page );
	} );

	test( 'the download button downloads exactly that file (criterion 5)', async ( {
		page,
		request,
	} ) => {
		await openPost( page, 'compat' );
		const link = page.locator(
			`${ KENTING } .spr-routes-viewer__download`
		);

		await expect( link ).toHaveText( 'Download GPX' );
		await expect( link ).toHaveAttribute(
			'download',
			'2026-04-23_Kenting_Loop.gpx'
		);

		const response = await request.get(
			( await link.getAttribute( 'href' ) ) ?? ''
		);

		expect( response.status() ).toBe( 200 );
		expect( await response.text() ).toContain(
			'<name>Kenting Loop</name>'
		);
	} );

	test( 'colour and width apply to one viewer only (criterion 3)', async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );

		await expect( parts( page, KENTING ).track ).toHaveAttribute(
			'stroke',
			'#8b008b'
		);
		await expect(
			parts( page, '#spr-routes-viewer-3' ).track.first()
		).toHaveAttribute( 'stroke', '#ff0000' );
		await expect(
			parts( page, '#spr-routes-viewer-3' ).track.first()
		).toHaveAttribute( 'stroke-width', '3' );
	} );

	test( 'units, initial tiles and map height follow the attributes (criteria 7, 15, 17)', async ( {
		page,
	} ) => {
		await openPost( page, 'units' );
		const viewer = parts( page, '#spr-routes-viewer-2' );

		await expect(
			viewer.root.locator( '.leaflet-tile-pane img' ).first()
		).toHaveAttribute( 'src', /tile-cyclosm/ );
		await expect( viewer.stat( 'distance' ) ).toHaveText( '6.2 mi' );
		await expect( viewer.stat( 'max-elevation' ) ).toHaveText( '361 ft' );
		await expect( viewer.scale ).toHaveText( /mi|ft/ );
		await expect(
			viewer.root.locator( '.spr-routes-chart__title' ).first()
		).toHaveText( 'Distance (mi)' );

		const height = await viewer.root
			.locator( '.spr-routes-viewer__map' )
			.evaluate( ( map ) => map.clientHeight );

		expect( height ).toBeCloseTo( 300, 0 );
	} );

	test( 'chart, statistics and download can each be switched off (criterion 8)', async ( {
		page,
	} ) => {
		await openPost( page, 'parts-off' );
		const root = page.locator( '#spr-routes-viewer-2' );

		await expect( root.locator( '.leaflet-container' ) ).toBeVisible();
		await expect(
			root.locator( '.spr-routes-viewer__title' )
		).toBeVisible();
		await expect( root.getByRole( 'slider' ) ).toHaveCount( 0 );
		await expect( root.locator( '.spr-routes-viewer__stats' ) ).toHaveCount(
			0
		);
		await expect(
			root.locator( '.spr-routes-viewer__download' )
		).toHaveCount( 0 );
	} );
} );

test.describe( 'linked chart and map (criteria 9–13, 32)', () => {
	test( 'hovering the chart moves the dot and shows the readout (criteria 9, 32)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );

		await hoverChart( page, viewer.chart, 0.3 );
		await expect( viewer.dot ).toHaveCount( 1 );
		const firstPosition = await viewer.dot.getAttribute( 'd' );

		// Distance, elevation and, since 0.7.0, the gradient.
		await expect( viewer.chart ).toHaveAttribute(
			'aria-valuetext',
			/^\d+\.\d km · \d+ m · -?\d+%$/
		);
		await expect(
			viewer.root.locator( '.spr-routes-chart__readout' )
		).toHaveText( /^\d+\.\d km · \d+ m · -?\d+%$/ );

		await hoverChart( page, viewer.chart, 0.7 );
		await expect( viewer.dot ).not.toHaveAttribute(
			'd',
			firstPosition ?? ''
		);
	} );

	test( 'the keyboard moves along the route (criteria 11, 32)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const { chart } = parts( page, KENTING );

		await chart.focus();
		await page.keyboard.press( 'End' );
		expect(
			Number( await chart.getAttribute( 'aria-valuenow' ) )
		).toBeCloseTo( 42.8, 1 );
		await expect( chart ).toHaveAttribute(
			'aria-valuetext',
			/^42\.8 km · \d+ m · -?\d+%$/
		);

		await page.keyboard.press( 'Home' );
		await expect( chart ).toHaveAttribute( 'aria-valuenow', '0' );

		await page.keyboard.press( 'ArrowRight' );
		const after = Number( await chart.getAttribute( 'aria-valuenow' ) );

		expect( after ).toBeGreaterThan( 0 );
		expect( after ).toBeLessThan( 1.5 );
	} );

	test( 'two viewers on one page are independent (criterion 12)', async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );
		const first = parts( page, KENTING );
		const second = parts( page, '#spr-routes-viewer-3' );

		await expect( first.stat( 'distance' ) ).toHaveText( '42.8 km' );
		await expect( second.stat( 'distance' ) ).toHaveText( '10.0 km' );

		await hoverChart( page, first.chart, 0.5 );
		await expect( first.dot ).toHaveCount( 1 );
		await expect( second.dot ).toHaveCount( 0 );

		await second.chart.scrollIntoViewIfNeeded();
		await hoverChart( page, second.chart, 0.5 );
		await expect( second.dot ).toHaveCount( 1 );
	} );

	test( 'the same file twice on one page gives two working viewers (criterion 13)', async ( {
		page,
	} ) => {
		await openPost( page, 'same-twice' );
		const first = parts( page, KENTING );
		const second = parts( page, '#spr-routes-viewer-3' );

		await expect( first.stat( 'gain' ) ).toHaveText( '338 m' );
		await expect( second.stat( 'gain' ) ).toHaveText( '338 m' );

		await second.chart.scrollIntoViewIfNeeded();
		await hoverChart( page, second.chart, 0.5 );
		await expect( second.dot ).toHaveCount( 1 );
		await expect( first.dot ).toHaveCount( 0 );
	} );
} );

test.describe( 'map controls (criteria 14–18, 33)', () => {
	test( 'zoom and reset view return to the starting view (criterion 14)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );
		const initial = await viewer.scale.textContent();

		await viewer.root
			.getByRole( 'button', { name: 'Zoom in', exact: true } )
			.click();
		await expect( viewer.scale ).not.toHaveText( initial ?? '' );

		await viewer.root
			.getByRole( 'button', { name: 'Reset map view' } )
			.click();
		await expect( viewer.scale ).toHaveText( initial ?? '' );
	} );

	test( 'the layer switcher offers the three providers (criterion 15)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const root = page.locator( KENTING );

		await root.locator( '.leaflet-control-layers' ).hover();
		await expect( root.getByLabel( 'OpenStreetMap' ) ).toBeChecked();
		await expect( root.getByLabel( 'OpenTopoMap' ) ).toBeVisible();

		await root.getByLabel( 'CyclOSM' ).check();
		await expect(
			root
				.locator( '.leaflet-tile-pane img[src*="tile-cyclosm"]' )
				.first()
		).toBeAttached();
	} );

	test( 'full screen shows only this viewer, with a chart toggle (criterion 16)', async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );
		const root = page.locator( KENTING );
		const chartPanel = root.locator( '.spr-routes-viewer__chart' );
		const toggle = root.getByRole( 'button', {
			name: 'Show or hide the elevation chart',
		} );

		await expect( toggle ).toBeHidden();
		await root
			.getByRole( 'button', { name: 'Show map full screen' } )
			.click();

		await expect( root ).toHaveClass( /spr-routes-viewer--fullscreen/ );
		expect(
			await page.evaluate( () => document.fullscreenElement?.id )
		).toBe( 'spr-routes-viewer-2' );
		await expect( page.locator( '#spr-routes-viewer-3' ) ).not.toHaveClass(
			/fullscreen/
		);

		await toggle.click();
		await expect( chartPanel ).toBeHidden();
		await toggle.click();
		await expect( chartPanel ).toBeVisible();

		await root.getByRole( 'button', { name: 'Exit full screen' } ).click();
		await expect( root ).not.toHaveClass( /spr-routes-viewer--fullscreen/ );
		expect(
			await page.evaluate( () => document.fullscreenElement )
		).toBeNull();
	} );

	test( 'in full screen the chart position follows the pointer to both ends', async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );
		const root = page.locator( KENTING );
		const chart = root.getByRole( 'slider' );

		await root
			.getByRole( 'button', { name: 'Show map full screen' } )
			.click();
		await expect( root ).toHaveClass( /spr-routes-viewer--fullscreen/ );

		// Full screen caps the chart's height, so the drawing is centred with
		// empty space either side; the profile line marks where it really is.
		const svgBox = await root
			.locator( 'svg.spr-routes-chart' )
			.boundingBox();
		const line = await root
			.locator( '.spr-routes-chart__line' )
			.boundingBox();
		expect( svgBox && line ).toBeTruthy();
		const frame =
			/** @type {{x: number, y: number, width: number, height: number}} */ (
				line
			);
		expect( frame.width ).toBeLessThan( ( svgBox?.width ?? 0 ) * 0.9 );

		const max = Number( await chart.getAttribute( 'aria-valuemax' ) );
		const y = frame.y + frame.height / 2;
		const valueAt = async ( /** @type {number} */ x ) => {
			await page.mouse.move( x, y );
			return Number( await chart.getAttribute( 'aria-valuenow' ) );
		};

		expect( await valueAt( frame.x + 1 ) ).toBeLessThan( max * 0.01 );
		expect( await valueAt( frame.x + frame.width / 2 ) ).toBeCloseTo(
			max / 2,
			-1
		);
		expect( await valueAt( frame.x + frame.width - 1 ) ).toBeGreaterThan(
			max * 0.99
		);

		await root.getByRole( 'button', { name: 'Exit full screen' } ).click();
	} );

	test( 'controls have accessible names and the chart is reachable by keyboard (criterion 18)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const root = page.locator( KENTING );

		for ( const name of [
			'Zoom in',
			'Zoom out',
			'Reset map view',
			'Show map full screen',
			'Gradient',
			'Zoom in on the chart',
			'Zoom out on the chart',
		] ) {
			await expect(
				root.getByRole( 'button', { name, exact: true } )
			).toHaveCount( 1 );
		}

		await expect(
			root.getByRole( 'slider', { name: /Elevation chart/ } )
		).toHaveCount( 1 );
		// Tab order below the map: Download, the Gradient toggle (since 0.7.0),
		// the chart's zoom buttons (since 0.9.0), then the chart.
		await root.getByRole( 'link', { name: 'Download GPX' } ).focus();

		for ( const name of [
			'Gradient',
			'Zoom in on the chart',
			'Zoom out on the chart',
		] ) {
			await page.keyboard.press( 'Tab' );
			await expect( root.getByRole( 'button', { name } ) ).toBeFocused();
		}

		await page.keyboard.press( 'Tab' );
		await expect( root.getByRole( 'slider' ) ).toBeFocused();
	} );

	test( 'scrolling over a map scrolls the page; Ctrl + scroll zooms (criterion 33)', async ( {
		page,
	} ) => {
		await openPost( page, 'long-post' );
		const viewer = parts( page, '#spr-routes-viewer-2' );
		const map = viewer.root.locator( '.spr-routes-viewer__map' );

		await map.scrollIntoViewIfNeeded();
		const box = await map.boundingBox();
		expect( box ).not.toBeNull();
		await page.mouse.move( ( box?.x ?? 0 ) + 100, ( box?.y ?? 0 ) + 100 );

		const scale = await viewer.scale.textContent();
		const before = await page.evaluate( () => window.scrollY );

		await page.mouse.wheel( 0, 200 );
		await expect(
			viewer.root.locator( '.spr-routes-viewer__hint--visible' )
		).toHaveText( 'Use Ctrl + scroll to zoom the map' );
		await expect
			.poll( () => page.evaluate( () => window.scrollY ) )
			.toBeGreaterThan( before );
		await expect( viewer.scale ).toHaveText( scale ?? '' );

		const scrolled = await page.evaluate( () => window.scrollY );

		await page.keyboard.down( 'Control' );
		await page.mouse.wheel( 0, -200 );
		await page.keyboard.up( 'Control' );

		await expect( viewer.scale ).not.toHaveText( scale ?? '' );
		expect( await page.evaluate( () => window.scrollY ) ).toBe( scrolled );
	} );
} );

test.describe( 'failures (criteria 19–23)', () => {
	/** @type {Array<[string, string]>} */
	const lookupFailures = [
		[
			'missing-file',
			'The file "missing.gpx" was not found in the uploads/gpx/e2e-tests/ folder.',
		],
		[ 'unknown-category', 'There is no category called "Atlantis".' ],
		[ 'path-traversal', 'must be a plain file name ending in .gpx' ],
	];

	for ( const [ slug, editorText ] of lookupFailures ) {
		test( `${ slug }: readers see a short message, editors see why (criteria 19, 23, 25)`, async ( {
			page,
		} ) => {
			await openPost( page, slug, false );
			await expect(
				page.locator( '.spr-routes-viewer--unavailable' )
			).toHaveText( UNAVAILABLE );
			await expect( page.locator( NOTICE ) ).toHaveCount( 0 );

			await logInAsAdmin( page );
			await openPost( page, slug, false );
			await expect( page.locator( NOTICE ) ).toContainText( editorText );
			await expectNoPhpErrors( page );
		} );
	}

	test( 'a broken GPX file shows the message, and the reason to editors (criterion 19)', async ( {
		page,
	} ) => {
		await openPost( page, 'broken-file' );
		await expect(
			page.locator( '.spr-routes-viewer--failed .spr-routes-viewer__map' )
		).toHaveText( UNAVAILABLE );
		await expect( page.locator( NOTICE ) ).toHaveCount( 0 );

		await logInAsAdmin( page );
		await openPost( page, 'broken-file' );
		await expect( page.locator( NOTICE ) ).toContainText(
			'The GPX file could not be read: the file is not well-formed XML'
		);
	} );

	test( 'a file without elevation shows the map and dashes (criterion 20)', async ( {
		page,
	} ) => {
		await openPost( page, 'no-elevation' );
		const viewer = parts( page, '#spr-routes-viewer-2' );

		await expect(
			viewer.root.locator( '.leaflet-container' )
		).toBeVisible();
		await expect(
			viewer.root.locator( '.spr-routes-viewer__chart' )
		).toHaveText( 'No elevation data in this track.' );
		await expect( viewer.stat( 'gain' ) ).toHaveText( '—' );
		await expect( viewer.stat( 'distance' ) ).toHaveText( '2.0 km' );
	} );

	test( 'blocked map tiles leave everything else working (criterion 21)', async ( {
		page,
	} ) => {
		await page.unroute( TILE_HOSTS );
		await page.route( TILE_HOSTS, ( route ) => route.abort() );

		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );

		await expect( viewer.track ).toHaveCount( 1 );
		await expect( viewer.stat( 'gain' ) ).toHaveText( '338 m' );
		await hoverChart( page, viewer.chart, 0.5 );
		await expect( viewer.dot ).toHaveCount( 1 );
		await expect(
			viewer.root.locator( '.spr-routes-viewer__download' )
		).toBeVisible();
	} );

	test( 'without JavaScript the title and download link still work (criterion 22)', async ( {
		browser,
	} ) => {
		const context = await browser.newContext( {
			javaScriptEnabled: false,
		} );
		const page = await context.newPage();

		await page.goto( '/?name=compat' );
		const root = page.locator( KENTING );

		await expect(
			root.locator( '.spr-routes-viewer__title' )
		).toBeVisible();
		await expect(
			root.getByRole( 'link', { name: 'Download GPX' } )
		).toBeVisible();
		await expect( root.locator( '.spr-routes-viewer__map' ) ).toBeHidden();
		await context.close();
	} );

	test( 'invalid attributes fall back to defaults and are explained to editors (criterion 24)', async ( {
		page,
	} ) => {
		await openPost( page, 'invalid-attributes' );
		await expect(
			parts( page, '#spr-routes-viewer-2' ).track.first()
		).toHaveAttribute( 'stroke-width', '5' );
		await expect( page.locator( NOTICE ) ).toHaveCount( 0 );

		await logInAsAdmin( page );
		await openPost( page, 'invalid-attributes' );
		await expect( page.locator( NOTICE ) ).toContainText(
			'width="99" is not valid'
		);
		await expect( page.locator( NOTICE ) ).toContainText(
			'"colour" is not recognised'
		);
	} );

	test( 'implausible data is reported to editors only', async ( {
		page,
	} ) => {
		await openPost( page, 'glitch' );
		await expect( page.locator( NOTICE ) ).toHaveCount( 0 );

		await logInAsAdmin( page );
		await openPost( page, 'glitch' );
		await expect( page.locator( NOTICE ) ).toContainText(
			'Implausible elevation at 1.0 km.'
		);
	} );

	for ( const slug of [ 'bare' ] ) {
		test( `${ slug }: nothing for readers, an explanation for editors`, async ( {
			page,
		} ) => {
			await openPost( page, slug, false );
			await expect(
				page.locator( '.spr-routes-viewer, .spr-routes-notice' )
			).toHaveCount( 0 );

			await logInAsAdmin( page );
			await openPost( page, slug, false );
			await expect( page.locator( NOTICE ) ).toHaveCount( 1 );
		} );
	}
} );

test.describe( 'security (criteria 26–28)', () => {
	test( 'names from GPX files are shown as text, never run (criterion 26)', async ( {
		page,
	} ) => {
		/** @type {string[]} */
		const dialogs = [];
		page.on( 'dialog', ( dialog ) => {
			dialogs.push( dialog.message() );
			void dialog.dismiss();
		} );

		await openPost( page, 'hostile-names' );
		const viewer = parts( page, '#spr-routes-viewer-2' );

		await expect( viewer.stat( 'name' ) ).toHaveText(
			'Two segments <b>bold</b>'
		);
		await expect(
			viewer.root.locator( '.spr-routes-viewer__stats b' )
		).toHaveCount( 0 );

		await viewer.root
			.locator( '.spr-routes-marker--waypoint' )
			.last()
			.click();
		await expect(
			viewer.root.locator( '.leaflet-popup-content' )
		).toHaveText( '<img src=x onerror=alert(1)> Station' );
		await expect( page.locator( 'img[src="x"]' ) ).toHaveCount( 0 );
		expect( dialogs ).toEqual( [] );
	} );

	test( 'pages never reveal server file paths (criterion 27)', async ( {
		page,
	} ) => {
		for ( const slug of [ 'compat', 'missing-file' ] ) {
			await logInAsAdmin( page );
			await openPost( page, slug, false );

			expect( await page.content() ).not.toContain(
				'/wordpress/wp-content'
			);
		}
	} );

	test( 'no PHP errors on any test page (criterion 28; upload release 26; timestamp removal 13)', async ( {
		page,
	} ) => {
		await logInAsAdmin( page );

		for ( const slug of [
			'two-maps',
			'units',
			'parts-off',
			'invalid-attributes',
			'no-elevation',
			'glitch',
			'list-mode',
			'bare',
		] ) {
			await openPost( page, slug, false );
			await expectNoPhpErrors( page );
		}
	} );

	test( 'scripts load only on pages with a map', async ( { page } ) => {
		// WordPress's default "Hello world!" post has no map.
		await page.goto( '/?p=1' );
		const home = await page.content();

		await openPost( page, 'list-mode' );
		const overview = await page.content();

		expect( home ).not.toContain( 'leaflet.js' );
		// list mode is now the Trip overview map, which needs the scripts.
		expect( overview ).toContain( 'leaflet.js' );
	} );
} );
