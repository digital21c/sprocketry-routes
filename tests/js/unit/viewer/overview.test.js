/**
 * Unit tests for viewer/overview.js, the Trip overview map, with a stand-in
 * for the Leaflet map (docs/features/trip-overview.md).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { initOverview } from '../../../../plugin/assets/js/viewer/overview.js';
import { gpxTrack } from '../../helpers/gpx.js';
import { overviewConfig, overviewRoot } from '../../helpers/viewer.js';

/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').ViewerMap} ViewerMap */
/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').OverviewMap} OverviewMap */
/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').OverviewMapOptions} OverviewMapOptions */
/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').PickedRide} PickedRide */

/**
 * A ride north from a latitude, about 1.1 km per 0.01°, climbing 10 m a point.
 *
 * @param {number}  from      Starting latitude.
 * @param {number}  count     Number of points.
 * @param {boolean} elevation Whether the points have elevations.
 * @return {string} GPX text.
 */
function ride( from, count, elevation = true ) {
	return gpxTrack( [
		Array.from( { length: count }, ( _value, i ) => ( {
			lat: from + i * 0.01,
			lon: 120.79,
			ele: elevation ? 10 + i * 10 : null,
		} ) ),
	] );
}

/**
 * Three rides of 2.2, 1.1 and 3.3 km, climbing 20, 10 and 30 m.
 *
 * @type {Record<string, string>}
 */
const RIDES = {
	'https://example.test/gpx/trip/day-1.gpx': ride( 21.9, 3 ),
	'https://example.test/gpx/trip/day-2.gpx': ride( 21.95, 2 ),
	'https://example.test/gpx/trip/day-3.gpx': ride( 22, 4 ),
};

/**
 * Loads a ride from RIDES, or fails like an unreadable file.
 *
 * @param {string} url File URL.
 * @return {Promise<string>} GPX text.
 */
async function loadRide( url ) {
	return RIDES[ url ] ?? '<gpx';
}

/**
 * A stand-in for the overview map that records what it is asked to do.
 */
function fakeMap() {
	/** @type {import('vitest').Mock<ViewerMap['showPosition']>} */
	const showPosition = vi.fn();
	/** @type {import('vitest').Mock<ViewerMap['showSection']>} */
	const showSection = vi.fn();
	/** @type {import('vitest').Mock<ViewerMap['setGradient']>} */
	const setGradient = vi.fn();
	/** @type {import('vitest').Mock<OverviewMap['pick']>} */
	const pick = vi.fn( () => ( {
		showPosition,
		showSection,
		setGradient,
		setUnits: vi.fn(),
	} ) );
	/** @type {import('vitest').Mock<OverviewMap['showAll']>} */
	const showAll = vi.fn();
	/** @type {import('vitest').Mock<OverviewMap['setUnits']>} */
	const setUnits = vi.fn();
	/** @type {import('vitest').Mock<(host: HTMLElement, root: HTMLElement, options: OverviewMapOptions) => OverviewMap>} */
	const createMap = vi.fn( () => ( { pick, showAll, setUnits } ) );

	return {
		createMap,
		pick,
		showAll,
		setUnits,
		showPosition,
		showSection,
		setGradient,
		/** @return {OverviewMapOptions} What the overview passed to the map. */
		options: () =>
			/** @type {OverviewMapOptions} */ (
				createMap.mock.calls[ 0 ]?.[ 2 ]
			),
		/**
		 * What the overview passed for a pick.
		 *
		 * @param {number} call Which pick, from 0.
		 * @return {PickedRide} The picked ride.
		 */
		picked: ( call ) =>
			/** @type {PickedRide} */ ( pick.mock.calls[ call ]?.[ 1 ] ),
	};
}

/**
 * Sets up an overview and waits for it.
 *
 * @param {Parameters<typeof overviewConfig>}  args  Arguments for overviewConfig.
 * @param {Parameters<typeof overviewRoot>[1]} parts Parts to render.
 */
async function setUp( args = [], parts = {} ) {
	const root = overviewRoot( overviewConfig( ...args ), parts );
	const map = fakeMap();
	const state = await initOverview( root, {
		createMap: map.createMap,
		fetchText: loadRide,
	} );

	return { root, map, state };
}

/**
 * The text of every element matching a selector in the overview.
 *
 * @param {HTMLElement} root     Overview root.
 * @param {string}      selector CSS selector.
 * @return {string[]} Their text.
 */
function texts( root, selector ) {
	return [ ...root.querySelectorAll( selector ) ].map(
		( element ) => element.textContent ?? ''
	);
}

/**
 * The ride buttons.
 *
 * @param {HTMLElement} root Overview root.
 * @return {HTMLButtonElement[]} The buttons, in order.
 */
function buttons( root ) {
	return [
		...root.querySelectorAll(
			/** @type {'button'} */ ( 'button.spr-routes-overview__pick' )
		),
	];
}

/**
 * An element that must exist.
 *
 * @param {HTMLElement} root     Overview root.
 * @param {string}      selector CSS selector.
 * @return {HTMLElement} The element.
 */
function part( root, selector ) {
	const found = root.querySelector( selector );

	if ( ! ( found instanceof HTMLElement ) ) {
		throw new Error( `Missing ${ selector }` );
	}

	return found;
}

/**
 * Presses a key on an element.
 *
 * @param {Element} element Element with the focus.
 * @param {string}  key     Key name.
 */
function press( element, key ) {
	element.dispatchEvent(
		new KeyboardEvent( 'keydown', { key, bubbles: true, cancelable: true } )
	);
}

afterEach( () => {
	document.body.replaceChildren();
	vi.unstubAllGlobals();
} );

describe( 'initOverview: the whole trip (criteria 1–3)', () => {
	it( 'lists every ride with its figures and adds up the trip', async () => {
		const { root, map, state } = await setUp();

		expect( state ).toEqual( { status: 'ready', rides: 3 } );
		expect( root.classList ).toContain( 'spr-routes-viewer--js' );
		expect( root.classList ).toContain( 'spr-routes-viewer--ready' );
		expect( texts( root, '.spr-routes-overview__figures' ) ).toEqual( [
			'2.2 km · +20 m',
			'1.1 km · +10 m',
			'3.3 km · +30 m',
		] );
		expect( part( root, '.spr-routes-overview__totals' ).textContent ).toBe(
			'Rides: 3 · Distance: 6.7 km · Climbing: 60 m'
		);
		// The number and name become the button; the links stay outside it.
		expect( texts( root, 'button.spr-routes-overview__pick' ) ).toEqual( [
			'1 day-1',
			'2 day-2',
			'3 day-3',
		] );
		expect(
			buttons( root ).map( ( button ) =>
				button.getAttribute( 'aria-pressed' )
			)
		).toEqual( [ 'false', 'false', 'false' ] );
		expect(
			root.querySelectorAll(
				'.spr-routes-overview__pick .spr-routes-overview__download'
			)
		).toHaveLength( 0 );
		// No chart until a ride is picked (Q3).
		expect( part( root, '.spr-routes-overview__hint' ).hidden ).toBe(
			false
		);
		expect( part( root, '.spr-routes-overview__picked' ).hidden ).toBe(
			true
		);
		expect( part( root, '.spr-routes-overview__all' ).hidden ).toBe( true );
		expect( map.createMap ).toHaveBeenCalledWith(
			part( root, '.spr-routes-viewer__map' ),
			root,
			expect.objectContaining( { onPick: expect.any( Function ) } )
		);
		expect( map.options().rides ).toHaveLength( 3 );
		expect( map.options().rides[ 1 ]?.profile.totals.gain ).toBe( 10 );
	} );

	it( 'loads the rides with the browser’s fetch by default', async () => {
		const root = overviewRoot( overviewConfig( [ 'day-2' ] ) );
		const map = fakeMap();
		const fetchMock = vi.fn(
			async () =>
				new Response(
					RIDES[ 'https://example.test/gpx/trip/day-2.gpx' ]
				)
		);

		vi.stubGlobal( 'fetch', fetchMock );

		const state = await initOverview( root, { createMap: map.createMap } );

		expect( state ).toEqual( { status: 'ready', rides: 1 } );
		expect( fetchMock ).toHaveBeenCalledWith(
			'https://example.test/gpx/trip/day-2.gpx',
			{ credentials: 'same-origin', signal: expect.any( AbortSignal ) }
		);
	} );

	it( 'shows no hint without a chart, and no map without its host', async () => {
		const { root, map } = await setUp(
			[ undefined, {}, { chart: false } ],
			{ chart: false, map: false }
		);

		expect( part( root, '.spr-routes-overview__hint' ).hidden ).toBe(
			true
		);
		expect( map.createMap ).not.toHaveBeenCalled();

		// Picking still works without the map.
		buttons( root )[ 0 ]?.click();
		expect( part( root, '.spr-routes-overview__hint' ).hidden ).toBe(
			true
		);
		expect( part( root, '[data-stat="distance"]' ).textContent ).toBe(
			'2.2 km'
		);
	} );

	it( 'shows a dash for climbing when no ride has elevations', async () => {
		RIDES[ 'https://example.test/gpx/trip/flat.gpx' ] = ride(
			22,
			3,
			false
		);

		try {
			const { root } = await setUp( [ [ 'flat' ] ] );

			expect( texts( root, '.spr-routes-overview__figures' ) ).toEqual( [
				'2.2 km · +—',
			] );
			expect(
				part( root, '.spr-routes-overview__totals' ).textContent
			).toBe( 'Rides: 1 · Distance: 2.2 km · Climbing: —' );

			// The picked ride says it has no elevation data.
			buttons( root )[ 0 ]?.click();
			expect(
				part( root, '.spr-routes-viewer__chart' ).textContent
			).toBe( 'No elevation data in this track.' );
		} finally {
			delete RIDES[ 'https://example.test/gpx/trip/flat.gpx' ];
		}
	} );
} );

describe( 'initOverview: picking a ride (criteria 5–7, Q4)', () => {
	it( 'shows the picked ride’s chart and statistics, and fits the map to it', async () => {
		const { root, map } = await setUp();

		buttons( root )[ 1 ]?.click();

		expect( map.pick ).toHaveBeenCalledWith(
			1,
			expect.objectContaining( { showGradient: false } )
		);
		expect( map.picked( 0 ).ride.profile.totals.gain ).toBe( 10 );
		expect( part( root, '.spr-routes-overview__picked' ).hidden ).toBe(
			false
		);
		expect( part( root, '.spr-routes-viewer__title' ).textContent ).toBe(
			'day-2'
		);
		expect( part( root, '[data-stat="name"]' ).textContent ).toBe(
			'Test ride'
		);
		expect( part( root, '[data-stat="distance"]' ).textContent ).toBe(
			'1.1 km'
		);
		expect( root.querySelector( '[role="slider"]' ) ).not.toBeNull();
		// Element ids are the overview's own, so several overviews can share a page.
		expect(
			root.querySelector( '#spr-routes-overview-1-picked-summary' )
		).not.toBeNull();
		expect(
			buttons( root ).map( ( button ) =>
				button.getAttribute( 'aria-pressed' )
			)
		).toEqual( [ 'false', 'true', 'false' ] );
		expect(
			root
				.querySelectorAll( '.spr-routes-overview__ride' )[ 1 ]
				?.classList.contains( 'spr-routes-overview__ride--picked' )
		).toBe( true );
		expect( part( root, '.spr-routes-overview__all' ).hidden ).toBe(
			false
		);
		expect( part( root, '.spr-routes-overview__hint' ).hidden ).toBe(
			true
		);
		expect(
			part( root, '.spr-routes-overview__rides [role="status"]' )
				.textContent
		).toBe( 'Showing ride 2: day-2.' );
	} );

	it( 'picks a ride clicked on the map', async () => {
		const { root, map } = await setUp();

		map.options().onPick( 2 );

		expect( map.pick ).toHaveBeenCalledWith( 2, expect.anything() );
		expect( buttons( root )[ 2 ]?.getAttribute( 'aria-pressed' ) ).toBe(
			'true'
		);
	} );

	it( 'switches to another ride, keeping the reader’s gradient choice', async () => {
		const { root, map } = await setUp();

		buttons( root )[ 0 ]?.click();
		/** @type {HTMLElement} */ (
			root.querySelector( '.spr-routes-chart__toggle' )
		).click();
		expect( map.setGradient ).toHaveBeenCalledWith( true );

		buttons( root )[ 2 ]?.click();

		expect( map.picked( 1 ).showGradient ).toBe( true );
		expect( map.showAll ).not.toHaveBeenCalled();
		expect( part( root, '.spr-routes-viewer__title' ).textContent ).toBe(
			'day-3'
		);
		expect( part( root, '[data-stat="distance"]' ).textContent ).toBe(
			'3.3 km'
		);
		// The first ride's panel is gone: one summary, one chart.
		expect(
			root.querySelectorAll( '.spr-routes-viewer__summary' )
		).toHaveLength( 1 );
		expect( root.querySelectorAll( '[role="slider"]' ) ).toHaveLength( 1 );
	} );

	it( 'links two-way hover between the map and the picked ride’s chart', async () => {
		const { root, map } = await setUp();

		buttons( root )[ 2 ]?.click();
		map.picked( 0 ).onTrackPosition( 2 );

		expect(
			part( root, '[role="slider"]' ).getAttribute( 'aria-valuenow' )
		).not.toBe( '0' );
		expect( map.showPosition ).toHaveBeenCalledWith(
			expect.objectContaining( { lat: 22.02 } )
		);
	} );

	it( 'zooms the picked ride on its chart and map', async () => {
		const { root, map } = await setUp();

		buttons( root )[ 2 ]?.click();
		/** @type {HTMLElement} */ (
			root.querySelector( '.spr-routes-chart__button--zoom-in' )
		).click();

		expect( map.showSection ).toHaveBeenCalledWith(
			expect.objectContaining( { from: expect.any( Number ) } )
		);
	} );
} );

describe( 'initOverview: back to the whole trip (Q4)', () => {
	it( 'goes back with the All rides button, returning the focus to the ride', async () => {
		const { root, map } = await setUp();
		const all = part( root, '.spr-routes-overview__all' );

		buttons( root )[ 1 ]?.click();
		all.focus();
		all.click();

		expect( map.showAll ).toHaveBeenCalledTimes( 1 );
		expect( part( root, '.spr-routes-overview__picked' ).hidden ).toBe(
			true
		);
		expect( all.hidden ).toBe( true );
		expect( part( root, '.spr-routes-overview__hint' ).hidden ).toBe(
			false
		);
		expect( document.activeElement ).toBe( buttons( root )[ 1 ] );
		expect(
			buttons( root ).map( ( button ) =>
				button.getAttribute( 'aria-pressed' )
			)
		).toEqual( [ 'false', 'false', 'false' ] );
		expect( root.querySelector( '[role="slider"]' ) ).toBeNull();
		expect(
			part( root, '.spr-routes-overview__rides [role="status"]' )
				.textContent
		).toBe( 'Showing all rides.' );
	} );

	it( 'goes back when the picked ride is picked again', async () => {
		const { root, map } = await setUp();

		buttons( root )[ 0 ]?.click();
		buttons( root )[ 0 ]?.focus();
		buttons( root )[ 0 ]?.click();

		expect( map.showAll ).toHaveBeenCalledTimes( 1 );
		expect( buttons( root )[ 0 ]?.getAttribute( 'aria-pressed' ) ).toBe(
			'false'
		);
		expect( document.activeElement ).toBe( buttons( root )[ 0 ] );
	} );

	it( 'goes back with Escape in the list, and ignores Escape otherwise', async () => {
		const { root, map } = await setUp();
		const list = part( root, '.spr-routes-overview__list' );

		press( list, 'Escape' );
		expect( map.showAll ).not.toHaveBeenCalled();

		buttons( root )[ 2 ]?.click();
		press( list, 'Enter' );
		expect( map.showAll ).not.toHaveBeenCalled();

		press( /** @type {Element} */ ( buttons( root )[ 0 ] ), 'Escape' );
		expect( map.showAll ).toHaveBeenCalledTimes( 1 );
		expect( document.activeElement ).toBe( buttons( root )[ 2 ] );
	} );
} );

describe( 'initOverview: units (criterion 6)', () => {
	it( 'switches the figures, the totals, the picked ride and the map', async () => {
		const { root, map } = await setUp();

		buttons( root )[ 2 ]?.click();
		map.options().onUnitsToggle?.();

		expect( texts( root, '.spr-routes-overview__figures' )[ 2 ] ).toBe(
			'2.1 mi · +98 ft'
		);
		expect( part( root, '.spr-routes-overview__totals' ).textContent ).toBe(
			'Rides: 3 · Distance: 4.1 mi · Climbing: 197 ft'
		);
		expect( part( root, '[data-stat="distance"]' ).textContent ).toBe(
			'2.1 mi'
		);
		expect( map.setUnits ).toHaveBeenCalledWith( 'mi' );

		// A ride picked afterwards opens in the reader's units.
		buttons( root )[ 0 ]?.click();
		expect( part( root, '[data-stat="distance"]' ).textContent ).toBe(
			'1.4 mi'
		);
	} );
} );

describe( 'initOverview: rides that can’t be read (criterion 13)', () => {
	it( 'marks an unreadable ride and leaves it out of the totals', async () => {
		const { root, state } = await setUp( [
			[ 'day-1', 'broken', 'day-3' ],
		] );

		expect( state ).toEqual( { status: 'ready', rides: 2 } );
		expect( texts( root, '.spr-routes-overview__figures' )[ 1 ] ).toBe(
			'Route not available'
		);
		expect(
			root
				.querySelectorAll( '.spr-routes-overview__ride' )[ 1 ]
				?.classList.contains( 'spr-routes-overview__ride--unavailable' )
		).toBe( true );
		expect( buttons( root ) ).toHaveLength( 2 );
		expect( part( root, '.spr-routes-overview__totals' ).textContent ).toBe(
			'Rides: 2 · Distance: 5.6 km · Climbing: 50 m'
		);
		// Readers see no reason.
		expect( root.querySelector( '.spr-routes-notice' ) ).toBeNull();
	} );

	it( 'tells editors why a ride can’t be read', async () => {
		const { root, map } = await setUp( [
			[ 'day-1', 'broken' ],
			{ isEditor: true },
		] );

		expect( texts( root, '.spr-routes-notice__list li' ) ).toEqual( [
			expect.stringMatching(
				/^The GPX file of broken could not be read: \S/
			),
		] );
		// The map gets a gap where the unreadable ride would be.
		expect( map.options().rides[ 1 ] ).toBeNull();
		map.options().onPick( 1 );
		expect( map.pick ).not.toHaveBeenCalled();
	} );

	it( 'shows the unavailable message when no ride can be read', async () => {
		const { root, map, state } = await setUp( [
			[ 'broken', 'missing' ],
			{ isEditor: true },
		] );

		expect( state ).toEqual( { status: 'failed', rides: 0 } );
		expect( map.createMap ).not.toHaveBeenCalled();
		expect( root.classList ).toContain( 'spr-routes-viewer--failed' );
		expect(
			root.querySelector( '.spr-routes-overview__layout' )
		).toBeNull();
		expect(
			root.querySelector( '.spr-routes-overview__picked' )
		).toBeNull();
		expect( part( root, '.spr-routes-viewer__message' ).textContent ).toBe(
			'This route map is unavailable.'
		);
		expect(
			root.querySelectorAll( '.spr-routes-notice__list li' )
		).toHaveLength( 2 );
	} );

	it( 'fails safely on an unreadable configuration', async () => {
		const root = overviewRoot( '{"rides": []}', { titles: [ 'day-1' ] } );
		const map = fakeMap();
		const state = await initOverview( root, {
			createMap: map.createMap,
			fetchText: loadRide,
		} );

		expect( state ).toEqual( { status: 'failed', rides: 0 } );
		expect( part( root, '.spr-routes-viewer__message' ).textContent ).toBe(
			'This route map is unavailable.'
		);
	} );
} );
