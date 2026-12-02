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

/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').ViewerMap} ViewerMap */
/** @typedef {import('../../../../plugin/assets/js/viewer/map.js').MapOptions} MapOptions */

/**
 * A map stand-in that records positions.
 *
 * @return {{createMap: import('vitest').Mock<(host: HTMLElement, root: HTMLElement, options: MapOptions) => ViewerMap>, showPosition: import('vitest').Mock<ViewerMap['showPosition']>}} Spies.
 */
function fakeMap() {
	/** @type {import('vitest').Mock<ViewerMap['showPosition']>} */
	const showPosition = vi.fn();
	/** @type {import('vitest').Mock<(host: HTMLElement, root: HTMLElement, options: MapOptions) => ViewerMap>} */
	const createMap = vi.fn( () => ( { showPosition } ) );

	return { createMap, showPosition };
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
		expect(
			root.style.getPropertyValue( '--spr-routes-track-color' )
		).toBe( '#00ff00' );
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
			'1 empty track segment(s) were ignored.',
			'1 point(s) have missing or unreadable timestamps.',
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
			{ credentials: 'same-origin' }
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
} );
