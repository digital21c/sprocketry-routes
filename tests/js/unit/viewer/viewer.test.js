/**
 * Unit tests for viewer/viewer.js, with a stand-in for the Leaflet map.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { initViewer } from '../../../../plugin/assets/js/viewer/viewer.js';
import { gpxTrack } from '../../helpers/gpx.js';
import { config, viewerRoot } from '../../helpers/viewer.js';

const NOW = Date.UTC( 2026, 10, 30 );

/** A 2-point climb north: about 0.6 km from 10 m to 60 m in 10 minutes. */
const RIDE = gpxTrack( [
	[
		{ lat: 21.95, lon: 120.79, ele: 10, time: '2026-04-23T00:00:00Z' },
		{ lat: 21.955, lon: 120.79, ele: 60, time: '2026-04-23T00:10:00Z' },
	],
] );

/**
 * A 10 km ride north, climbing 10 m every kilometre: long enough to zoom.
 * One degree of latitude is about 111.2 km.
 */
const LONG_RIDE = gpxTrack( [
	Array.from( { length: 11 }, ( _, i ) => ( {
		lat: 21.95 + ( i * 1000 ) / 111195,
		lon: 120.79,
		ele: 10 + i * 10,
	} ) ),
] );

/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').ViewerMap} ViewerMap */
/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').MapOptions} MapOptions */

/**
 * A map stand-in that records positions and unit changes.
 *
 * @return {{createMap: import('vitest').Mock<(host: HTMLElement, root: HTMLElement, options: MapOptions) => ViewerMap>, showPosition: import('vitest').Mock<ViewerMap['showPosition']>, setUnits: import('vitest').Mock<ViewerMap['setUnits']>, setGradient: import('vitest').Mock<ViewerMap['setGradient']>, showSection: import('vitest').Mock<ViewerMap['showSection']>, options: () => MapOptions}} Spies, and the options the viewer passed.
 */
function fakeMap() {
	/** @type {import('vitest').Mock<ViewerMap['showPosition']>} */
	const showPosition = vi.fn();
	/** @type {import('vitest').Mock<ViewerMap['setUnits']>} */
	const setUnits = vi.fn();
	/** @type {import('vitest').Mock<ViewerMap['setGradient']>} */
	const setGradient = vi.fn();
	/** @type {import('vitest').Mock<ViewerMap['showSection']>} */
	const showSection = vi.fn();
	/** @type {import('vitest').Mock<(host: HTMLElement, root: HTMLElement, options: MapOptions) => ViewerMap>} */
	const createMap = vi.fn( () => ( {
		showPosition,
		setUnits,
		setGradient,
		showSection,
	} ) );
	const options = () =>
		/** @type {MapOptions} */ ( createMap.mock.calls[ 0 ]?.[ 2 ] );

	return {
		createMap,
		showPosition,
		setUnits,
		setGradient,
		showSection,
		options,
	};
}

/**
 * Text of a statistics cell.
 *
 * @param {HTMLElement} root Viewer root.
 * @param {string}      key  Statistic key.
 * @return {string|null} Cell text.
 */
function stat( root, key ) {
	return root.querySelector( `[data-stat="${ key }"]` )?.textContent ?? null;
}

afterEach( () => {
	document.body.replaceChildren();
	vi.unstubAllGlobals();
} );

describe( 'initViewer', () => {
	it( 'uses the track colour and width the theme sets (code review CR-10)', async () => {
		const root = viewerRoot( config() );
		const map = fakeMap();

		root.style.setProperty( '--spr-routes-track-color', '#123456' );
		root.style.setProperty( '--spr-routes-track-width', '9px' );
		await initViewer( root, {
			createMap: map.createMap,
			fetchText: async () => RIDE,
			now: () => NOW,
		} );

		expect( map.options().config.settings ).toMatchObject( {
			color: '#123456',
			width: 9,
		} );
	} );

	it( 'fills in the statistics, map and chart', async () => {
		const root = viewerRoot( config() );
		const map = fakeMap();
		const fetchText = vi.fn( async () => RIDE );

		const state = await initViewer( root, {
			createMap: map.createMap,
			fetchText,
			now: () => NOW,
		} );

		expect( state ).toEqual( { status: 'ready', warnings: [] } );
		expect( fetchText ).toHaveBeenCalledWith(
			'https://example.test/gpx/taiwan/loop.gpx'
		);
		expect( root.classList ).toContain( 'spr-routes-viewer--js' );
		expect( root.classList ).toContain( 'spr-routes-viewer--ready' );
		// Without theme adjustments the track uses the settings (CR-10).
		expect( map.options().config.settings.color ).toBe( '#00ff00' );
		expect( map.createMap ).toHaveBeenCalledWith(
			root.querySelector( '.spr-routes-viewer__map' ),
			root,
			expect.objectContaining( {
				config: expect.objectContaining( { locale: 'en-AU' } ),
			} )
		);
		expect( stat( root, 'name' ) ).toBe( 'Test ride' );
		expect( stat( root, 'distance' ) ).toBe( '0.6 km' );
		expect( stat( root, 'min-elevation' ) ).toBe( '10 m' );
		expect( stat( root, 'max-elevation' ) ).toBe( '60 m' );
		expect( stat( root, 'gain' ) ).toBe( '50 m' );
		expect( stat( root, 'loss' ) ).toBe( '0 m' );
		expect( stat( root, 'duration' ) ).toBe( '0 h 10 min' );
		expect( root.querySelector( '[role="slider"]' ) ).not.toBeNull();
	} );

	it( 'moves the map dot when the chart position changes (criterion 9)', async () => {
		const root = viewerRoot( config() );
		const map = fakeMap();

		await initViewer( root, {
			createMap: map.createMap,
			fetchText: async () => RIDE,
		} );
		root.querySelector( '[role="slider"]' )?.dispatchEvent(
			new KeyboardEvent( 'keydown', { key: 'End' } )
		);

		expect( map.showPosition ).toHaveBeenLastCalledWith(
			expect.objectContaining( { lat: 21.955, ele: 60 } )
		);
	} );

	it( 'keeps two viewers on one page independent (criterion 12)', async () => {
		const first = viewerRoot( config() );
		const second = viewerRoot( config() );
		const mapOne = fakeMap();
		const mapTwo = fakeMap();

		await initViewer( first, {
			createMap: mapOne.createMap,
			fetchText: async () => RIDE,
		} );
		await initViewer( second, {
			createMap: mapTwo.createMap,
			fetchText: async () => RIDE,
		} );
		first
			.querySelector( '[role="slider"]' )
			?.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'End' } ) );

		expect( mapOne.showPosition ).toHaveBeenCalledTimes( 1 );
		expect( mapTwo.showPosition ).not.toHaveBeenCalled();
	} );

	it( 'shows the no-elevation message and dashes without elevation data', async () => {
		const root = viewerRoot( config() );
		const flat = gpxTrack( [
			[
				{ lat: 21.95, lon: 120.79 },
				{ lat: 21.96, lon: 120.79 },
			],
		] );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => flat,
		} );

		expect(
			root.querySelector( '.spr-routes-viewer__chart' )?.textContent
		).toBe( 'No elevation data in this track.' );
		expect( stat( root, 'gain' ) ).toBe( '—' );
		expect( stat( root, 'min-elevation' ) ).toBe( '—' );
		expect( stat( root, 'duration' ) ).toBe( '—' );
	} );

	it( 'works without chart, statistics or map elements', async () => {
		const root = viewerRoot( config(), {
			chart: false,
			stats: false,
			map: false,
		} );
		const map = fakeMap();

		const state = await initViewer( root, {
			createMap: map.createMap,
			fetchText: async () => RIDE,
		} );

		expect( state.status ).toBe( 'ready' );
		expect( map.createMap ).not.toHaveBeenCalled();
	} );

	it( 'links the chart safely when there is no map', async () => {
		const root = viewerRoot( config(), { map: false } );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => RIDE,
		} );

		expect( () =>
			root
				.querySelector( '[role="slider"]' )
				?.dispatchEvent(
					new KeyboardEvent( 'keydown', { key: 'End' } )
				)
		).not.toThrow();
	} );

	it( 'shows a dash for a file with no name', async () => {
		const root = viewerRoot( config() );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => RIDE.replace( '<name>Test ride</name>', '' ),
		} );

		expect( stat( root, 'name' ) ).toBe( '—' );
	} );

	it( 'shows data warnings to editors only', async () => {
		const glitchy = gpxTrack( [
			[
				{
					lat: 21.95,
					lon: 120.79,
					ele: 10,
					time: '2026-04-23T00:00:00Z',
				},
				{
					lat: 21.96,
					lon: 120.79,
					ele: 20000,
					time: '2026-04-23T00:00:05Z',
				},
			],
		] );
		const editor = viewerRoot( config( { isEditor: true } ) );
		const reader = viewerRoot( config() );

		const state = await initViewer( editor, {
			createMap: fakeMap().createMap,
			fetchText: async () => glitchy,
			now: () => NOW,
		} );
		await initViewer( reader, {
			createMap: fakeMap().createMap,
			fetchText: async () => glitchy,
			now: () => NOW,
		} );

		const items = [
			...editor.querySelectorAll( '.spr-routes-notice li' ),
		].map( ( li ) => li.textContent );

		// Between timestamped points a long gap is judged by speed, not distance.
		expect( state.warnings.map( ( w ) => w.kind ) ).toEqual( [
			'elevation',
			'speed',
		] );
		expect( items ).toEqual( [
			'Implausible elevation at 1.1 km.',
			'Implausible speed of 801 km/h at 1.1 km (possible GPS glitch).',
		] );
		expect( editor.firstElementChild?.getAttribute( 'role' ) ).toBe(
			'note'
		);
		expect( reader.querySelector( '.spr-routes-notice' ) ).toBeNull();
	} );

	it( 'formats counted warnings', async () => {
		const partial = gpxTrack( [
			[
				{
					lat: 21.95,
					lon: 120.79,
					ele: 10,
					time: '2026-04-23T00:00:00Z',
				},
				{ lat: 21.951, lon: 120.79, ele: 11, time: null },
			],
			[],
		] );
		const root = viewerRoot( config( { isEditor: true } ) );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => partial,
			now: () => NOW,
		} );

		const items = [
			...root.querySelectorAll( '.spr-routes-notice li' ),
		].map( ( li ) => li.textContent );

		expect( items ).toEqual( [
			'Empty track segments ignored: 1.',
			'Points with missing or unreadable timestamps: 1.',
		] );
	} );

	it( 'uses the string key when a warning text is missing', async () => {
		const strings = { ...config().strings };
		delete strings.warnJump;
		const root = viewerRoot( config( { isEditor: true, strings } ) );
		// Two untimed points about 6.7 km apart: a gap warning.
		const twice = gpxTrack( [
			[
				{ lat: 1, lon: 1 },
				{ lat: 1.06, lon: 1 },
			],
		] );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => twice,
			now: () => NOW,
		} );

		expect(
			root.querySelector( '.spr-routes-notice li' )?.textContent
		).toBe( 'warnJump' );
	} );

	it( 'shows the unavailable message for a broken file, with the reason for editors', async () => {
		const editor = viewerRoot( config( { isEditor: true } ) );
		const reader = viewerRoot( config() );

		const state = await initViewer( editor, {
			createMap: fakeMap().createMap,
			fetchText: async () => '<gpx><trk>',
		} );
		await initViewer( reader, {
			createMap: fakeMap().createMap,
			fetchText: async () => '<gpx><trk>',
		} );

		expect( state.status ).toBe( 'failed' );
		expect( editor.classList ).toContain( 'spr-routes-viewer--failed' );
		expect(
			editor.querySelector( '.spr-routes-viewer__map' )?.textContent
		).toBe( 'This route map is unavailable.' );
		expect(
			editor.querySelector( '.spr-routes-viewer__chart' )
		).toBeNull();
		expect(
			editor.querySelector( '.spr-routes-viewer__stats' )
		).toBeNull();
		expect(
			editor.querySelector( '.spr-routes-notice li' )?.textContent
		).toBe(
			'The GPX file could not be read: the file is not well-formed XML'
		);
		expect( reader.querySelector( '.spr-routes-notice' ) ).toBeNull();
	} );

	it( 'reports download failures', async () => {
		const root = viewerRoot( config( { isEditor: true } ) );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => {
				throw new Error(
					'the file could not be downloaded (HTTP 404)'
				);
			},
		} );

		expect(
			root.querySelector( '.spr-routes-notice li' )?.textContent
		).toContain( 'HTTP 404' );
	} );

	it( 'reports non-Error failures', async () => {
		const root = viewerRoot( config( { isEditor: true } ) );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: () => Promise.reject( 'offline' ),
		} );

		expect(
			root.querySelector( '.spr-routes-notice li' )?.textContent
		).toContain( 'offline' );
	} );

	it( 'fails safely with an unreadable configuration', async () => {
		for ( const json of [ '{ broken', '' ] ) {
			const root = viewerRoot( json );
			const map = fakeMap();

			const state = await initViewer( root, {
				createMap: map.createMap,
			} );

			expect( state.status ).toBe( 'failed' );
			expect(
				root.querySelector( '.spr-routes-viewer__map' )?.textContent
			).toBe( 'This route map is unavailable.' );
			expect( root.querySelector( '.spr-routes-notice' ) ).toBeNull();
			expect( map.createMap ).not.toHaveBeenCalled();
		}
	} );

	it( 'downloads the file from the same site by default', async () => {
		const fetchMock = vi.fn( async () => ( {
			ok: true,
			status: 200,
			text: async () => RIDE,
		} ) );
		vi.stubGlobal( 'fetch', fetchMock );

		const state = await initViewer( viewerRoot( config() ), {
			createMap: fakeMap().createMap,
		} );

		expect( state.status ).toBe( 'ready' );
		expect( fetchMock ).toHaveBeenCalledWith(
			'https://example.test/gpx/taiwan/loop.gpx',
			{ credentials: 'same-origin', signal: expect.any( AbortSignal ) }
		);
	} );

	it( 'treats an HTTP error as a failure', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn( async () => ( {
				ok: false,
				status: 404,
				text: async () => '',
			} ) )
		);
		const root = viewerRoot( config( { isEditor: true } ) );

		const state = await initViewer( root, {
			createMap: fakeMap().createMap,
		} );

		expect( state.status ).toBe( 'failed' );
		expect(
			root.querySelector( '.spr-routes-notice li' )?.textContent
		).toBe(
			'The GPX file could not be read: the file could not be downloaded (HTTP 404)'
		);
	} );

	it( 'falls back to built-in text when strings are missing', async () => {
		const root = viewerRoot( config( { isEditor: true, strings: {} } ) );

		await initViewer( root, {
			createMap: fakeMap().createMap,
			fetchText: async () => 'nope',
		} );

		expect(
			root.querySelector( '.spr-routes-viewer__map' )?.textContent
		).toBe( 'This route map is unavailable.' );
		expect(
			root.querySelector( '.spr-routes-notice li' )?.textContent
		).toBe( 'the file is not well-formed XML' );
	} );

	describe( 'viewer polish (criteria 10, 13, 18)', () => {
		it( 'gives the chart a text summary that screen readers read with it', async () => {
			const root = viewerRoot( config() );

			root.id = 'spr-routes-viewer-7';
			await initViewer( root, {
				createMap: fakeMap().createMap,
				fetchText: async () => RIDE,
			} );

			const summary = root.querySelector( '.spr-routes-viewer__summary' );

			expect( summary?.id ).toBe( 'spr-routes-viewer-7-summary' );
			expect( summary?.textContent ).toMatch(
				/^Elevation profile of 0\.6 km\. Starts at 10 m/
			);
			expect(
				root
					.querySelector( '[role="slider"]' )
					?.getAttribute( 'aria-describedby' )
			).toBe( 'spr-routes-viewer-7-summary' );
		} );

		it( 'passes the profile and gradients to the map', async () => {
			const root = viewerRoot( config() );
			const map = fakeMap();

			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => RIDE,
			} );

			expect( map.options().profile?.points ).toHaveLength( 2 );
			expect( map.options().gradients?.sections.length ).toBeGreaterThan(
				0
			);
		} );

		it( 'moves the chart when the map reports a point on the track (two-way hover)', async () => {
			const root = viewerRoot( config() );
			const map = fakeMap();

			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => RIDE,
			} );
			map.options().onTrackPosition?.( 1 );

			expect(
				root
					.querySelector( '[role="slider"]' )
					?.getAttribute( 'aria-valuetext' )
			).toMatch( /^0\.6 km · 60 m/ );
			expect( map.showPosition ).toHaveBeenLastCalledWith(
				expect.objectContaining( { ele: 60 } )
			);
		} );

		it( 'moves just the dot when the map reports a point and there is no chart', async () => {
			const root = viewerRoot( config( {}, { chart: false } ) );
			const map = fakeMap();

			root.querySelector( '.spr-routes-viewer__chart' )?.remove();
			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => RIDE,
			} );
			map.options().onTrackPosition?.( 1 );

			expect( map.showPosition ).toHaveBeenLastCalledWith(
				expect.objectContaining( { ele: 60 } )
			);
		} );

		it( 'switches this map between metric and imperial, keeping the position', async () => {
			const root = viewerRoot( config() );
			const other = viewerRoot( config() );
			const map = fakeMap();

			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => RIDE,
			} );
			await initViewer( other, {
				createMap: fakeMap().createMap,
				fetchText: async () => RIDE,
			} );
			map.options().onTrackPosition?.( 1 );
			map.options().onUnitsToggle?.();

			expect( map.setUnits ).toHaveBeenLastCalledWith( 'mi' );
			expect( stat( root, 'distance' ) ).toBe( '0.3 mi' );
			expect( stat( root, 'max-elevation' ) ).toBe( '197 ft' );
			expect(
				root
					.querySelector( '[role="slider"]' )
					?.getAttribute( 'aria-valuetext' )
			).toMatch( /^0\.3 mi · 197 ft/ );
			expect(
				root.querySelector( '.spr-routes-viewer__summary' )?.textContent
			).toContain( '0.3 mi' );
			expect( stat( other, 'distance' ) ).toBe( '0.6 km' );

			map.options().onUnitsToggle?.();

			expect( map.setUnits ).toHaveBeenLastCalledWith( 'km' );
			expect( stat( root, 'distance' ) ).toBe( '0.6 km' );
		} );

		it( 'switches gradient display on and off for this map, chart and track together', async () => {
			const root = viewerRoot( config() );
			const map = fakeMap();

			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => RIDE,
			} );

			expect( map.options().showGradient ).toBe( false );
			expect( map.options().bands?.ranges.length ).toBeGreaterThan( 0 );

			const toggle = () =>
				/** @type {HTMLButtonElement} */ (
					root.querySelector( '.spr-routes-chart__toggle' )
				);

			expect( toggle().getAttribute( 'aria-pressed' ) ).toBe( 'false' );

			toggle().click();

			expect( toggle().getAttribute( 'aria-pressed' ) ).toBe( 'true' );
			expect(
				root.querySelector( '.spr-routes-chart__legend' )
			).not.toBeNull();
			expect( map.setGradient ).toHaveBeenLastCalledWith( true );
			expect( document.activeElement ).toBe( toggle() );

			toggle().click();

			expect(
				root.querySelector( '.spr-routes-chart__legend' )
			).toBeNull();
			expect( map.setGradient ).toHaveBeenLastCalledWith( false );
		} );

		it( 'starts with gradient display on when the setting says so', async () => {
			const root = viewerRoot( config( {}, { gradient: true } ) );
			const map = fakeMap();

			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => RIDE,
			} );

			expect( map.options().showGradient ).toBe( true );
			expect(
				root.querySelector( '.spr-routes-chart__legend' )
			).not.toBeNull();
		} );
	} );

	describe( 'zoom (drag to zoom design note)', () => {
		/**
		 * A ready viewer of the 10 km ride.
		 *
		 * @return {Promise<{root: HTMLElement, map: ReturnType<typeof fakeMap>}>} The viewer and its map.
		 */
		const zoomViewer = async () => {
			const root = viewerRoot( config() );
			const map = fakeMap();

			document.body.append( root );
			await initViewer( root, {
				createMap: map.createMap,
				fetchText: async () => LONG_RIDE,
			} );

			return { root, map };
		};

		/**
		 * A chart button by its accessible name.
		 *
		 * @param {HTMLElement} root Viewer root.
		 * @param {string}      name Accessible name.
		 * @return {HTMLButtonElement} The button.
		 */
		const button = ( root, name ) =>
			/** @type {HTMLButtonElement} */ (
				root.querySelector( `button[aria-label="${ name }"]` )
			);

		/**
		 * The chart's slider.
		 *
		 * @param {HTMLElement} root Viewer root.
		 * @return {HTMLElement} The slider.
		 */
		const slider = ( root ) =>
			/** @type {HTMLElement} */ (
				root.querySelector( '[role="slider"]' )
			);

		it( 'zooms the chart and the map together, and announces it (criteria 1, 8, 10, 12)', async () => {
			const { root, map } = await zoomViewer();
			const announce = root.querySelector(
				'.spr-routes-viewer__announce'
			);

			expect( announce?.getAttribute( 'role' ) ).toBe( 'status' );
			expect( announce?.textContent ).toBe( '' );

			button( root, 'Zoom in on the chart' ).click();

			expect( slider( root ).getAttribute( 'aria-valuemin' ) ).toBe(
				'2.5'
			);
			expect( slider( root ).getAttribute( 'aria-valuemax' ) ).toBe(
				'7.5'
			);
			expect( map.showSection.mock.lastCall?.[ 0 ]?.from ).toBeCloseTo(
				2500,
				1
			);
			expect( announce?.textContent ).toBe(
				'Showing 2.5 km to 7.5 km of 10.0 km.'
			);
			expect(
				root.querySelector( '.spr-routes-chart__section' )?.textContent
			).toBe( 'Section: 5.0 km · +50 m · −0 m' );
			expect( root.querySelector( 'clipPath' )?.id ).toBe(
				'spr-routes-viewer-1-chart-clip'
			);

			button( root, 'Whole route' ).click();

			expect( map.showSection ).toHaveBeenLastCalledWith( null );
			expect( slider( root ).getAttribute( 'aria-valuemin' ) ).toBe(
				'0'
			);
			expect( announce?.textContent ).toBe( 'Showing the whole route.' );
		} );

		it( 'keeps the keyboard focus on the pressed control, or on the chart if it goes (criterion 5)', async () => {
			const { root } = await zoomViewer();

			button( root, 'Zoom in on the chart' ).focus();
			button( root, 'Zoom in on the chart' ).click();
			expect( document.activeElement ).toBe(
				button( root, 'Zoom in on the chart' )
			);

			slider( root ).focus();
			slider( root ).dispatchEvent(
				new KeyboardEvent( 'keydown', { key: '+' } )
			);
			expect( document.activeElement ).toBe( slider( root ) );
			expect( slider( root ).getAttribute( 'aria-valuemin' ) ).not.toBe(
				'2.5'
			);

			button( root, 'Whole route' ).focus();
			button( root, 'Whole route' ).click();
			expect( button( root, 'Whole route' ) ).toBeNull();
			expect( document.activeElement ).toBe( slider( root ) );

			// Without focus in the chart, nothing takes it.
			slider( root ).blur();
			button( root, 'Zoom in on the chart' ).click();
			expect( document.activeElement ).toBe( document.body );
		} );

		it( 'keeps the section when the units or gradient display change (criterion 11)', async () => {
			const { root, map } = await zoomViewer();

			button( root, 'Zoom in on the chart' ).click();
			map.options().onUnitsToggle?.();

			expect( slider( root ).getAttribute( 'aria-valuemin' ) ).toBe(
				'1.55'
			);
			expect(
				root.querySelector( '.spr-routes-chart__section' )?.textContent
			).toMatch( /^Section: 3\.1 mi/ );

			/** @type {HTMLButtonElement} */ (
				root.querySelector( '.spr-routes-chart__toggle' )
			).click();

			expect( slider( root ).getAttribute( 'aria-valuemin' ) ).toBe(
				'1.55'
			);
		} );

		it( "ignores pointing at the map's track outside the section (criterion 7)", async () => {
			const { root, map } = await zoomViewer();

			button( root, 'Zoom in on the chart' ).click();
			map.showPosition.mockClear();

			map.options().onTrackPosition?.( 1 );
			expect( map.showPosition ).not.toHaveBeenCalled();

			map.options().onTrackPosition?.( 5 );
			expect( map.showPosition ).toHaveBeenCalledTimes( 1 );
			expect( slider( root ).getAttribute( 'aria-valuenow' ) ).toBe(
				'5'
			);
		} );

		it( 'zooms one map only (criterion 13)', async () => {
			const one = await zoomViewer();
			const other = viewerRoot( config() );

			other.id = 'spr-routes-viewer-2';
			document.body.append( other );
			await initViewer( other, {
				createMap: fakeMap().createMap,
				fetchText: async () => LONG_RIDE,
			} );

			button( one.root, 'Zoom in on the chart' ).click();

			expect( slider( other ).getAttribute( 'aria-valuemin' ) ).toBe(
				'0'
			);
			expect(
				other.querySelector( '.spr-routes-viewer__announce' )
					?.textContent
			).toBe( '' );
		} );

		it( 'offers no zoom on a ride under 1 km (criterion 4)', async () => {
			const root = viewerRoot( config() );

			await initViewer( root, {
				createMap: fakeMap().createMap,
				fetchText: async () => RIDE,
			} );

			expect(
				root.querySelector( '.spr-routes-chart__tools' )
			).not.toBeNull();
			expect( button( root, 'Zoom in on the chart' ) ).toBeNull();
		} );
	} );
} );
