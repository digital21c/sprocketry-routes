/**
 * End-to-end tests on a phone (touch screen, mobile browser, narrow screen).
 *
 * Real touch input is sent through the Chrome DevTools Protocol, so the
 * browser applies its own touch handling (scrolling, touch-action) exactly as
 * on a phone.
 */

import { expect, openPost, test } from './helpers/fixtures.js';

const KENTING = '#spr-routes-viewer-2';

/**
 * Drags one finger between two points.
 *
 * @param {import('@playwright/test').Page} page Browser page.
 * @param {{x: number, y: number}}          from Start, in CSS pixels.
 * @param {{x: number, y: number}}          to   End, in CSS pixels.
 * @return {Promise<void>} Resolves when the finger is lifted.
 */
async function drag( page, from, to ) {
	const cdp = await page.context().newCDPSession( page );
	const steps = 8;

	await cdp.send( 'Input.dispatchTouchEvent', {
		type: 'touchStart',
		touchPoints: [ from ],
	} );

	for ( let step = 1; step <= steps; step++ ) {
		await cdp.send( 'Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [
				{
					x: from.x + ( ( to.x - from.x ) * step ) / steps,
					y: from.y + ( ( to.y - from.y ) * step ) / steps,
				},
			],
		} );
	}

	await cdp.send( 'Input.dispatchTouchEvent', {
		type: 'touchEnd',
		touchPoints: [],
	} );
	await cdp.detach();
}

test( 'dragging a finger along the chart moves the dot without scrolling sideways (criterion 10)', async ( {
	page,
} ) => {
	await openPost( page, 'compat' );
	const root = page.locator( KENTING );
	const chart = root.getByRole( 'slider' );

	await chart.scrollIntoViewIfNeeded();
	const box = await chart.boundingBox();
	expect( box ).not.toBeNull();

	const y = ( box?.y ?? 0 ) + ( box?.height ?? 0 ) / 2;

	await drag(
		page,
		{ x: ( box?.x ?? 0 ) + 40, y },
		{ x: ( box?.x ?? 0 ) + ( box?.width ?? 0 ) - 20, y }
	);

	await expect( root.locator( 'path.spr-routes-position' ) ).toHaveCount( 1 );
	expect(
		Number( await chart.getAttribute( 'aria-valuenow' ) )
	).toBeGreaterThan( 30 );
	expect( await page.evaluate( () => window.scrollX ) ).toBe( 0 );
	// A finger drag moves the marker; it never zooms (drag to zoom, decision Q1).
	await expect( chart ).toHaveAttribute( 'aria-valuemin', '0' );
} );

test( 'tapping the zoom buttons zooms the chart and map (drag to zoom criterion 5)', async ( {
	page,
} ) => {
	await openPost( page, 'compat' );
	const root = page.locator( KENTING );
	const chart = root.getByRole( 'slider' );

	await root.getByRole( 'button', { name: 'Zoom in on the chart' } ).tap();
	await expect( chart ).not.toHaveAttribute( 'aria-valuemin', '0' );
	await expect( root.locator( '.spr-routes-viewer__map' ) ).toHaveClass(
		/spr-routes-viewer__map--section/
	);

	await root.getByRole( 'button', { name: 'Whole route' } ).tap();
	await expect( chart ).toHaveAttribute( 'aria-valuemin', '0' );
} );

test( 'one finger on the map scrolls the page and shows the two-finger hint (criterion 33)', async ( {
	page,
} ) => {
	await openPost( page, 'long-post' );
	const root = page.locator( '#spr-routes-viewer-2' );
	const map = root.locator( '.spr-routes-viewer__map' );

	await map.scrollIntoViewIfNeeded();
	const box = await map.boundingBox();
	expect( box ).not.toBeNull();

	const x = ( box?.x ?? 0 ) + ( box?.width ?? 0 ) / 2;
	const top = ( box?.y ?? 0 ) + ( box?.height ?? 0 ) * 0.8;
	const before = await page.evaluate( () => window.scrollY );

	await drag( page, { x, y: top }, { x, y: top - 150 } );

	await expect(
		root.locator( '.spr-routes-viewer__hint--visible' )
	).toHaveText( 'Use two fingers to move the map' );
	await expect
		.poll( () => page.evaluate( () => window.scrollY ) )
		.toBeGreaterThan( before );
} );

test( 'tapping the track moves the chart marker (viewer polish criterion 11)', async ( {
	page,
} ) => {
	await openPost( page, 'compat' );
	const root = page.locator( KENTING );

	await root.locator( '.spr-routes-viewer__map' ).scrollIntoViewIfNeeded();
	const point = await root
		.locator( '.leaflet-overlay-pane path:not(.spr-routes-position)' )
		.first()
		.evaluate( ( path ) => {
			const line = /** @type {SVGPathElement} */ ( path );
			const at = line.getPointAtLength( line.getTotalLength() * 0.5 );
			const matrix = /** @type {DOMMatrix} */ ( line.getScreenCTM() );

			return {
				x: at.x * matrix.a + at.y * matrix.c + matrix.e,
				y: at.x * matrix.b + at.y * matrix.d + matrix.f,
			};
		} );

	await page.touchscreen.tap( point.x, point.y );

	await expect( root.getByRole( 'slider' ) ).toHaveAttribute(
		'aria-valuetext',
		/^\d+\.\d km · /
	);
} );

test( 'on a phone the credit line keeps clear of the scale bar and the track (1.0.0)', async ( {
	page,
} ) => {
	// CyclOSM's credit line wraps onto two lines at phone width, and this
	// short, straight ride runs from the map's top edge to its bottom edge.
	await openPost( page, 'units' );
	const map = page.locator( '.spr-routes-viewer__map' ).first();

	await expect( map.locator( '.spr-routes-marker--start' ) ).toBeAttached();

	/**
	 * How the credit line sits against the scale bar and the ride's ends.
	 *
	 * @return {Promise<Record<string, boolean>>} Each check, true when it holds.
	 */
	const layout = async () => {
		const boxes = await map.evaluate( ( host ) => {
			/**
			 * Screen box of the first element matching a selector.
			 *
			 * @param {string} selector CSS selector.
			 * @return {{left: number, right: number, top: number, bottom: number}} The box (all zero if missing).
			 */
			const box = ( selector ) => {
				const found = host.querySelector( selector );
				const { left, right, top, bottom } = found
					? found.getBoundingClientRect()
					: { left: 0, right: 0, top: 0, bottom: 0 };

				return { left, right, top, bottom };
			};

			return {
				credit: box( '.leaflet-control-attribution' ),
				scale: box( '.leaflet-control-scale' ),
				start: box( '.spr-routes-marker--start' ),
				finish: box( '.spr-routes-marker--finish' ),
			};
		} );

		return {
			// The credit line wraps beside the scale bar instead of covering it.
			creditBesideScale: boxes.credit.left >= boxes.scale.right,
			// The ride's ends are fitted above the credit line.
			startAboveCredit: boxes.start.bottom <= boxes.credit.top,
			finishAboveCredit: boxes.finish.bottom <= boxes.credit.top,
		};
	};

	// Polled, so the map's markers have settled into their final place.
	await expect.poll( layout ).toEqual( {
		creditBesideScale: true,
		startAboveCredit: true,
		finishAboveCredit: true,
	} );
} );
