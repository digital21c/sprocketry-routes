/**
 * End-to-end tests for drag to zoom on the chart, on a desktop browser.
 *
 * Numbers in test names refer to the acceptance criteria in
 * docs/features/drag-to-zoom.md (section 6). Phone tests are in touch.spec.js.
 */

import { TILE_HOSTS, expect, openPost, test } from './helpers/fixtures.js';

const KENTING = '#spr-routes-viewer-2';
const SECOND = '#spr-routes-viewer-3';

/**
 * Locates a viewer's zoom-related elements.
 *
 * @param {import('@playwright/test').Page} page     Browser page.
 * @param {string}                          selector Viewer selector.
 */
function parts( page, selector ) {
	const root = page.locator( selector );

	return {
		root,
		chart: root.getByRole( 'slider' ),
		map: root.locator( '.spr-routes-viewer__map' ),
		line: root.locator( '.spr-routes-chart__line' ),
		section: root.locator( '.spr-routes-chart__section' ),
		highlight: root.locator( 'path.spr-routes-track-section' ),
		announce: root.locator( '.spr-routes-viewer__announce' ),
		button: ( /** @type {string} */ name ) =>
			root.getByRole( 'button', { name, exact: true } ),
	};
}

/**
 * The chart's range as numbers, from the slider.
 *
 * @param {import('@playwright/test').Locator} chart Chart slider.
 * @return {Promise<{min: number, max: number}>} The range shown.
 */
async function range( chart ) {
	return {
		min: Number( await chart.getAttribute( 'aria-valuemin' ) ),
		max: Number( await chart.getAttribute( 'aria-valuemax' ) ),
	};
}

/**
 * Whether the highlighted section fills a good part of the map, as it does
 * right after the map fits it.
 *
 * @param {ReturnType<typeof parts>} viewer Viewer parts.
 * @return {Promise<boolean>} Whether it is fitted.
 */
async function sectionFitted( viewer ) {
	const map = await viewer.map.boundingBox();
	/** @type {{x: number, y: number, width: number, height: number}[]} */
	const boxes = [];

	for ( const path of await viewer.highlight.all() ) {
		const box = await path.boundingBox();

		if ( box ) {
			boxes.push( box );
		}
	}

	if ( ! map || boxes.length === 0 ) {
		return false;
	}

	const left = Math.min( ...boxes.map( ( box ) => box.x ) );
	const top = Math.min( ...boxes.map( ( box ) => box.y ) );
	const right = Math.max( ...boxes.map( ( box ) => box.x + box.width ) );
	const bottom = Math.max( ...boxes.map( ( box ) => box.y + box.height ) );
	const inside =
		left >= map.x - 2 &&
		top >= map.y - 2 &&
		right <= map.x + map.width + 2 &&
		bottom <= map.y + map.height + 2;
	const large =
		right - left > map.width * 0.4 || bottom - top > map.height * 0.4;

	return inside && large;
}

test.describe( 'drag to zoom', () => {
	test( 'dragging across the chart zooms the chart and the map, and Whole route returns (criteria 1, 6, 8, 9, 12, 16)', async ( {
		page,
	} ) => {
		/** @type {string[]} */
		const errors = [];

		page.on( 'pageerror', ( error ) => errors.push( error.message ) );
		page.on( 'console', ( message ) => {
			if ( message.type() === 'error' ) {
				errors.push( message.text() );
			}
		} );

		await openPost( page, 'compat' );
		const address = page.url();
		const viewer = parts( page, KENTING );

		await viewer.chart.scrollIntoViewIfNeeded();
		const line = await viewer.line.boundingBox();

		expect( line ).not.toBeNull();
		const box =
			/** @type {{x: number, y: number, width: number, height: number}} */ (
				line
			);
		const y = box.y + box.height / 2;

		// Drag from a quarter of the way to half-way (about 10.7 to 21.4 km of 42.8 km).
		await page.mouse.move( box.x + box.width * 0.25, y );
		await page.mouse.down();
		await page.mouse.move( box.x + box.width * 0.5, y, { steps: 6 } );
		await expect(
			viewer.root.locator( '.spr-routes-chart__selection-label' )
		).toHaveText( /^\d+\.\d km – \d+\.\d km$/ );
		await page.mouse.up();

		await expect( viewer.chart ).not.toHaveAttribute(
			'aria-valuemin',
			'0'
		);
		const shown = await range( viewer.chart );

		expect( shown.min ).toBeGreaterThan( 9.5 );
		expect( shown.min ).toBeLessThan( 12 );
		expect( shown.max ).toBeGreaterThan( 20 );
		expect( shown.max ).toBeLessThan( 23 );
		await expect( viewer.section ).toHaveText(
			/^Section: \d+\.\d km · \+\d+ m · −\d+ m$/
		);
		await expect( viewer.announce ).toHaveText(
			/^Showing \d+\.\d km to \d+\.\d km of 42\.8 km\.$/
		);

		// The map fits the section, with the rest of the track fainter.
		await expect( viewer.map ).toHaveClass(
			/spr-routes-viewer__map--section/
		);
		await expect( viewer.highlight.first() ).toBeAttached();
		await expect.poll( () => sectionFitted( viewer ) ).toBe( true );
		await expect(
			viewer.root.locator( 'path.spr-routes-track-base' )
		).toHaveCSS( 'opacity', '0.35' );

		// Reset map view returns to the section, not the whole route.
		// Leaflet ignores zoom clicks while the map is still moving to the
		// section, so zoom out until the view has really changed.
		await expect
			.poll( async () => {
				await viewer.button( 'Zoom out' ).click();
				return sectionFitted( viewer );
			} )
			.toBe( false );
		// Reset map view fits the section again, not the whole route (which
		// would never pass this check). Clicked again if it came mid-animation.
		await expect
			.poll( async () => {
				await viewer.button( 'Reset map view' ).click();
				return sectionFitted( viewer );
			} )
			.toBe( true );

		await viewer.button( 'Whole route' ).click();
		await expect( viewer.chart ).toHaveAttribute( 'aria-valuemin', '0' );
		await expect( viewer.chart ).toHaveAttribute(
			'aria-valuemax',
			'42.78'
		);
		await expect( viewer.section ).toHaveCount( 0 );
		await expect( viewer.highlight ).toHaveCount( 0 );
		await expect( viewer.map ).not.toHaveClass(
			/spr-routes-viewer__map--section/
		);
		await expect( viewer.announce ).toHaveText(
			'Showing the whole route.'
		);
		expect( page.url() ).toBe( address );

		// Zoom is never remembered.
		await viewer.button( 'Zoom in on the chart' ).click();
		await expect( viewer.chart ).not.toHaveAttribute(
			'aria-valuemin',
			'0'
		);
		await page.reload();
		await expect( parts( page, KENTING ).chart ).toHaveAttribute(
			'aria-valuemin',
			'0'
		);
		expect( page.url() ).toBe( address );
		expect( errors ).toEqual( [] );
	} );

	test( 'a short drag moves the marker instead of zooming (criterion 2)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );

		await viewer.chart.scrollIntoViewIfNeeded();
		const box = await viewer.line.boundingBox();
		const x = ( box?.x ?? 0 ) + ( box?.width ?? 0 ) * 0.5;
		const y = ( box?.y ?? 0 ) + ( box?.height ?? 0 ) / 2;

		await page.mouse.move( x, y );
		await page.mouse.down();
		await page.mouse.move( x + 6, y );
		await page.mouse.up();

		await expect( viewer.chart ).toHaveAttribute( 'aria-valuemin', '0' );
		expect(
			Number( await viewer.chart.getAttribute( 'aria-valuenow' ) )
		).toBeGreaterThan( 20 );
	} );

	test( 'the zoom buttons and the + and − keys work with the keyboard alone (criteria 3, 5, 10)', async ( {
		page,
	} ) => {
		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );

		await expect(
			viewer.button( 'Zoom out on the chart' )
		).toHaveAttribute( 'aria-disabled', 'true' );

		await viewer.chart.focus();
		await page.keyboard.press( '+' );
		await expect( viewer.chart ).toHaveAttribute( 'aria-valuemin', /^\d/ );
		await expect( viewer.chart ).not.toHaveAttribute(
			'aria-valuemin',
			'0'
		);
		await expect( viewer.chart ).toBeFocused();
		await expect( viewer.announce ).toHaveText( /^Showing / );

		await page.keyboard.press( '-' );
		await expect( viewer.chart ).toHaveAttribute( 'aria-valuemin', '0' );
		await expect( viewer.chart ).toBeFocused();

		await viewer.button( 'Zoom in on the chart' ).focus();
		await page.keyboard.press( 'Enter' );
		await expect( viewer.chart ).not.toHaveAttribute(
			'aria-valuemin',
			'0'
		);
		await expect( viewer.button( 'Zoom in on the chart' ) ).toBeFocused();
		await expect(
			viewer.button( 'Zoom out on the chart' )
		).toHaveAttribute( 'aria-disabled', 'false' );

		await viewer.button( 'Whole route' ).focus();
		await page.keyboard.press( 'Enter' );
		await expect( viewer.chart ).toHaveAttribute( 'aria-valuemin', '0' );
		await expect( viewer.chart ).toBeFocused();
	} );

	test( 'zooming one map leaves the other alone; the section survives units, gradient and full screen (criteria 11, 13)', async ( {
		page,
	} ) => {
		await openPost( page, 'two-maps' );
		const first = parts( page, KENTING );
		const second = parts( page, SECOND );

		await first.button( 'Zoom in on the chart' ).click();
		await expect( first.chart ).not.toHaveAttribute( 'aria-valuemin', '0' );
		await expect( second.chart ).toHaveAttribute( 'aria-valuemin', '0' );
		await expect( second.map ).not.toHaveClass(
			/spr-routes-viewer__map--section/
		);
		await expect( second.section ).toHaveCount( 0 );

		await first
			.button( 'km / mi: show distances in miles and feet' )
			.click();
		await expect( first.section ).toContainText( ' mi ' );
		await expect( first.chart ).not.toHaveAttribute( 'aria-valuemin', '0' );

		await first.button( 'Gradient' ).click();
		await expect( first.chart ).not.toHaveAttribute( 'aria-valuemin', '0' );

		await first.button( 'Show map full screen' ).click();
		await expect( first.root ).toHaveClass(
			/spr-routes-viewer--fullscreen/
		);
		await expect( first.chart ).not.toHaveAttribute( 'aria-valuemin', '0' );
		await expect( first.highlight.first() ).toBeAttached();
		await first.button( 'Exit full screen' ).click();
		await expect( first.chart ).not.toHaveAttribute( 'aria-valuemin', '0' );
	} );

	test( 'zoom works when map tiles fail; maps without a chart have no zoom (criterion 14)', async ( {
		page,
	} ) => {
		await page.unroute( TILE_HOSTS );
		await page.route( TILE_HOSTS, ( route ) => route.abort() );

		await openPost( page, 'compat' );
		const viewer = parts( page, KENTING );

		await viewer.button( 'Zoom in on the chart' ).click();
		await expect( viewer.chart ).not.toHaveAttribute(
			'aria-valuemin',
			'0'
		);
		await expect( viewer.map ).toHaveClass(
			/spr-routes-viewer__map--section/
		);

		await openPost( page, 'parts-off' );
		await expect(
			page.getByRole( 'button', { name: 'Zoom in on the chart' } )
		).toHaveCount( 0 );
	} );
} );
