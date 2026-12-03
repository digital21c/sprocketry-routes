/**
 * End-to-end tests for the viewer polish set (0.7.0): gradient colouring,
 * distance markers and arrows, two-way hover, the units switch and the chart
 * text summary.
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/viewer-polish.md (section 6).
 */

import { expect, openPost, test } from './helpers/fixtures.js';
import { expectNoPhpErrors, logInAsAdmin } from './helpers/wordpress.js';

const KENTING = '#spr-routes-viewer-2';

/**
 * Screen position of a point part-way along a viewer's track on the map.
 *
 * @param {import('@playwright/test').Locator} viewer   Viewer root.
 * @param {number}                             fraction 0 (start) to 1 (finish) of the drawn line.
 * @return {Promise<{x: number, y: number}>} Position in CSS pixels.
 */
async function pointOnTrack( viewer, fraction ) {
	return viewer
		.locator( '.leaflet-overlay-pane path:not(.spr-routes-position)' )
		.first()
		.evaluate( ( path, part ) => {
			const line = /** @type {SVGPathElement} */ ( path );
			const point = line.getPointAtLength( line.getTotalLength() * part );
			const matrix = /** @type {DOMMatrix} */ ( line.getScreenCTM() );

			return {
				x: point.x * matrix.a + point.y * matrix.c + matrix.e,
				y: point.x * matrix.b + point.y * matrix.d + matrix.f,
			};
		}, fraction );
}

/**
 * The distance in a chart readout, as a number.
 *
 * @param {import('@playwright/test').Locator} viewer Viewer root.
 * @return {Promise<number>} Distance shown, or NaN.
 */
async function readoutDistance( viewer ) {
	const text =
		( await viewer
			.getByRole( 'slider' )
			.getAttribute( 'aria-valuetext' ) ) ?? '';

	return Number.parseFloat( text );
}

test.describe( 'gradient display (criteria 2, 3, 4, 6b)', () => {
	test( "the chart starts plain; the toggle shows the ride's bands, legend and 200 m note", async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = page.locator( KENTING );
		const toggle = viewer.getByRole( 'button', { name: 'Gradient' } );

		await expect( toggle ).toHaveAttribute( 'aria-pressed', 'false' );
		await expect( viewer.locator( '.spr-routes-chart__band' ) ).toHaveCount(
			0
		);
		await expect(
			viewer.locator( '.spr-routes-chart__legend' )
		).toHaveCount( 0 );

		// The readout gives the gradient whether or not colours are shown.
		await viewer.getByRole( 'slider' ).focus();
		await page.keyboard.press( 'End' );
		await expect( viewer.getByRole( 'slider' ) ).toHaveAttribute(
			'aria-valuetext',
			/^42\.8 km · \d+ m · -?\d+%$/
		);

		await toggle.focus();
		await page.keyboard.press( 'Enter' );

		await expect( toggle ).toHaveAttribute( 'aria-pressed', 'true' );
		await expect( toggle ).toBeFocused();
		await expect(
			viewer.locator( '.spr-routes-chart__band' ).first()
		).toBeAttached();

		const entries = viewer
			.getByRole( 'list', { name: 'Gradient' } )
			.getByRole( 'listitem' );

		await expect( entries ).toContainText( [ 'Flat (-2% to 3%)' ] );
		const labels = await entries.allTextContents();

		// Only bands this ride uses, each with its own range, steepest descent first.
		expect( labels.length ).toBeGreaterThanOrEqual( 3 );
		expect( labels.length ).toBeLessThanOrEqual( 7 );
		for ( const label of labels ) {
			expect( label ).toMatch(
				/^(Steep descent|Descent|Gentle descent|Flat|Gentle climb|Climb|Steep climb) \(-?\d+% (to -?\d+%|and over|or steeper)\)$/
			);
		}
		expect( labels[ labels.length - 1 ] ).toMatch( / and over\)$/ );
		await expect( viewer.locator( '.spr-routes-chart__note' ) ).toHaveText(
			'Gradients are worked out over 200 m sections.'
		);

		// The map track keeps the track colour unless the post colours it.
		await expect(
			viewer.locator( '.leaflet-overlay-pane .spr-routes-track' )
		).toHaveCount( 0 );

		await page.keyboard.press( 'Space' );
		await expect(
			viewer.locator( '.spr-routes-chart__legend' )
		).toHaveCount( 0 );
	} );

	test( 'with gradient-track="yes", the toggle colours the map track too', async ( {
		page,
	} ) => {
		await openPost( page, 'polish-track' );
		const track = page.locator( '.leaflet-overlay-pane .spr-routes-track' );

		await expect( track ).toHaveCount( 0 );
		await page.getByRole( 'button', { name: 'Gradient' } ).click();
		await expect( track.first() ).toBeAttached();
		await page.getByRole( 'button', { name: 'Gradient' } ).click();
		await expect( track ).toHaveCount( 0 );
	} );
} );

test.describe( 'distance markers and arrows (criteria 7, 8, 9)', () => {
	test( 'markers are labelled and spaced for the zoom; arrows keep clear of them', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = page.locator( KENTING );
		const markers = viewer.locator( '.spr-routes-distance span' );

		await expect( markers.first() ).toBeAttached();
		const labels = await markers.evaluateAll( ( spans ) =>
			spans.map( ( span ) => span.getAttribute( 'aria-label' ) )
		);
		expect( labels[ 0 ] ).toMatch( /^\d+ km along the route$/ );

		const before = await markers.count();
		await viewer
			.getByRole( 'button', { name: 'Zoom in', exact: true } )
			.click();
		await expect
			.poll( async () => {
				const values = await markers.allTextContents();
				const numbers = values.map( Number );

				return numbers.length > 1
					? ( numbers[ 1 ] ?? 0 ) - ( numbers[ 0 ] ?? 0 )
					: 0;
			} )
			.toBeLessThanOrEqual( 5 );
		expect( before ).toBeGreaterThan( 2 );

		const arrows = viewer.locator( '.spr-routes-arrow' );
		await expect( arrows.first() ).toBeAttached();
		await expect(
			arrows.first().locator( '.spr-routes-arrow__shape' )
		).toHaveAttribute( 'style', /rotate\(\d+deg\)/ );
	} );

	test( 'every arrow has a white outline, so it stands out on any track colour', async ( {
		page,
	} ) => {
		/**
		 * Fill, outline colour and outline width of every arrow on the page.
		 *
		 * @return {Promise<string[]>} One description per arrow.
		 */
		const arrowStyles = () =>
			page
				.locator( '.spr-routes-arrow__path' )
				.evaluateAll( ( elements ) =>
					elements.map( ( element ) => {
						const style = window.getComputedStyle( element );

						return `${ style.fill } ${ style.stroke } ${ style.strokeWidth }`;
					} )
				);
		const outlined = 'rgb(30, 30, 30) rgb(255, 255, 255) 2px';

		await openPost( page, 'compat' );
		await expect(
			page.locator( '.spr-routes-arrow__path' ).first()
		).toBeAttached();
		const plain = await arrowStyles();

		expect( plain.length ).toBeGreaterThan( 0 );
		expect( plain.every( ( style ) => style === outlined ) ).toBe( true );

		// On the gradient-coloured track too.
		await openPost( page, 'polish-track' );
		await page.getByRole( 'button', { name: 'Gradient' } ).click();
		await expect(
			page.locator( '.leaflet-overlay-pane .spr-routes-track' ).first()
		).toBeAttached();
		const coloured = await arrowStyles();

		expect( coloured.length ).toBeGreaterThan( 0 );
		expect( coloured.every( ( style ) => style === outlined ) ).toBe(
			true
		);
	} );

	test( 'distance-markers="no" and arrows="no" remove them', async ( {
		page,
	} ) => {
		await openPost( page, 'polish-off' );
		await expect( page.locator( '.spr-routes-distance' ) ).toHaveCount( 0 );
		await expect( page.locator( '.spr-routes-arrow' ) ).toHaveCount( 0 );
	} );
} );

test.describe( 'two-way hover (criteria 10, 12, 21)', () => {
	test( "pointing at the track moves that map's chart, and only that one", async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );
		const first = page.locator( '.spr-routes-viewer' ).first();
		const second = page.locator( '.spr-routes-viewer' ).nth( 1 );

		await first
			.locator( '.spr-routes-viewer__map' )
			.scrollIntoViewIfNeeded();
		const early = await pointOnTrack( first, 0.25 );
		await page.mouse.move( early.x, early.y );
		await expect
			.poll( () => readoutDistance( first ) )
			.toBeGreaterThan( 0 );
		const earlyDistance = await readoutDistance( first );

		const late = await pointOnTrack( first, 0.75 );
		await page.mouse.move( late.x, late.y );
		await expect
			.poll( () => readoutDistance( first ) )
			.toBeGreaterThan( earlyDistance );

		await expect( second.getByRole( 'slider' ) ).not.toHaveAttribute(
			'aria-valuetext',
			/./
		);
	} );

	test( 'far from the track nothing moves, and the chart still drives the map', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = page.locator( KENTING );
		const map = viewer.locator( '.spr-routes-viewer__map' );

		await map.scrollIntoViewIfNeeded();
		const box = await map.boundingBox();
		await page.mouse.move(
			( box?.x ?? 0 ) + 5,
			( box?.y ?? 0 ) + ( box?.height ?? 0 ) - 30
		);
		// Let the map handle the move: it reacts at most once per animation frame.
		await page.evaluate(
			() =>
				new Promise( ( resolve ) =>
					window.requestAnimationFrame( () =>
						window.requestAnimationFrame( resolve )
					)
				)
		);
		await expect( viewer.getByRole( 'slider' ) ).not.toHaveAttribute(
			'aria-valuetext',
			/./
		);

		await viewer.getByRole( 'slider' ).focus();
		await page.keyboard.press( 'Home' );
		await expect(
			viewer.locator( 'path.spr-routes-position' )
		).toBeAttached();
	} );
} );

test.describe( 'units switch and text summary (criteria 13, 14, 15, 18)', () => {
	test( 'the button switches only its own map, by keyboard, and announces its state', async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );
		const first = page.locator( '.spr-routes-viewer' ).first();
		const second = page.locator( '.spr-routes-viewer' ).nth( 1 );
		const button = first.getByRole( 'button', {
			name: 'km / mi: show distances in miles and feet',
		} );

		await expect( button ).toHaveAttribute( 'aria-pressed', 'false' );
		await button.focus();
		await page.keyboard.press( 'Enter' );

		await expect( button ).toHaveAttribute( 'aria-pressed', 'true' );
		await expect( first.locator( '[data-stat="distance"]' ) ).toHaveText(
			/ mi$/
		);
		await expect( first.locator( '[data-stat="gain"]' ) ).toHaveText(
			/ ft$/
		);
		await expect(
			first.locator( '.leaflet-control-scale-line' )
		).toHaveText( / (mi|ft)$/ );
		await expect(
			first.locator( '.spr-routes-viewer__summary' )
		).toContainText( ' mi.' );
		await expect(
			first.locator( '.spr-routes-distance span' ).first()
		).toHaveAttribute( 'aria-label', / mi along the route$/ );
		await expect( second.locator( '[data-stat="distance"]' ) ).toHaveText(
			/ km$/
		);

		await page.keyboard.press( 'Space' );
		await expect( first.locator( '[data-stat="distance"]' ) ).toHaveText(
			/ km$/
		);
	} );

	test( 'the summary describes the chart for screen readers and is not shown on screen', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = page.locator( KENTING );
		const summary = viewer.locator( '.spr-routes-viewer__summary' );

		await expect(
			viewer.getByRole( 'slider' )
		).toHaveAccessibleDescription(
			/^Elevation profile of 42\.8 km\. .* Total climb 338 m, total descent 337 m\. Steepest section \d+% at [\d.]+ km\.$/
		);
		expect(
			( await summary.boundingBox() )?.width ?? 0
		).toBeLessThanOrEqual( 1 );
	} );

	test( 'unit-switch="no" hides the button', async ( { page } ) => {
		await openPost( page, 'polish-off' );
		await expect(
			page.getByRole( 'button', {
				name: 'km / mi: show distances in miles and feet',
			} )
		).toHaveCount( 0 );
	} );
} );

test.describe( 'settings and errors (criteria 20, 22, 23)', () => {
	test( 'the new options are on the settings page, and an invalid value is reported to editors', async ( {
		page,
	} ) => {
		/** @type {string[]} */
		const errors = [];
		page.on( 'pageerror', ( error ) => errors.push( error.message ) );

		await logInAsAdmin( page );
		await page.goto(
			'/wp-admin/options-general.php?page=sprocketry-routes'
		);
		const display = page.locator( '#spr-routes-display' );

		for ( const label of [
			'Start with gradient colours shown on charts',
			'Colour the track on the map by gradient',
			'Show distance markers on the track',
			'Show direction arrows on the track',
			'Show the km / mi button on maps',
		] ) {
			await expect( display.getByLabel( label ) ).toBeAttached();
		}

		await expectNoPhpErrors( page );
		await openPost( page, 'polish-invalid' );
		await expect( page.locator( '.spr-routes-notice' ) ).toContainText(
			'The shortcode attribute gradient="maybe" is not valid (expected yes or no)'
		);
		expect( errors ).toEqual( [] );
	} );

	test( 'a 200,000-point file renders and follows the pointer quickly', async ( {
		page,
	} ) => {
		// A long, gently climbing ride generated in the test, served in place of the Kenting file.
		const points = [];

		for ( let i = 0; i < 200000; i++ ) {
			const lat = ( 21.9 + i * 0.000004 ).toFixed( 7 );
			const lon = ( 120.7 + Math.sin( i / 2000 ) * 0.05 ).toFixed( 7 );
			const ele = ( 10 + 300 * Math.sin( i / 20000 ) ** 2 ).toFixed( 1 );

			points.push(
				`<trkpt lat="${ lat }" lon="${ lon }"><ele>${ ele }</ele></trkpt>`
			);
		}

		const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Large</name><trkseg>${ points.join(
			''
		) }</trkseg></trk></gpx>`;

		await page.route( /2026-04-23_Kenting_Loop\.gpx$/, ( route ) =>
			route.fulfill( {
				status: 200,
				contentType: 'application/gpx+xml',
				body: gpx,
			} )
		);

		const started = Date.now();
		await openPost( page, 'compat' );
		expect( Date.now() - started ).toBeLessThan( 15000 );

		const viewer = page.locator( KENTING );
		await viewer
			.locator( '.spr-routes-viewer__map' )
			.scrollIntoViewIfNeeded();
		const target = await pointOnTrack( viewer, 0.5 );
		const moved = Date.now();

		await page.mouse.move( target.x, target.y );
		await expect
			.poll( () => readoutDistance( viewer ), { timeout: 2000 } )
			.toBeGreaterThan( 0 );
		expect( Date.now() - moved ).toBeLessThan( 2000 );
	} );
} );
