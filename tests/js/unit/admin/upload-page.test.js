/**
 * Unit tests for admin/upload-page.js, with stand-ins for the map, network
 * and clipboard (upload release criteria 3–7, 14, 17, 19, 22).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	initUploadPage,
	readAdminConfig,
	readFilesConfig,
} from '../../../../plugin/assets/js/admin/upload-page.js';
import { ADMIN_STRINGS, adminConfig, adminRoot } from '../../helpers/admin.js';
import { gpxTrack } from '../../helpers/gpx.js';

/** A 300-point winding climb, one point every 5 m, one second apart. */
const RIDE = gpxTrack(
	[
		Array.from( { length: 300 }, ( _, i ) => ( {
			lat: 22 + i * 0.00005,
			lon: 120 + 0.0003 * Math.sin( i / 40 ),
			ele: Number( ( 100 + 40 * Math.sin( i / 100 ) ).toFixed( 1 ) ),
			time: new Date( Date.UTC( 2026, 3, 23 ) + i * 1000 )
				.toISOString()
				.replace( '.000', '' ),
		} ) ),
	],
	'',
	'Morning ride'
);

/**
 * A GPX response for the protection check.
 *
 * @param {Record<string, string>} headers Response headers.
 * @param {number}                 status  HTTP status.
 * @return {Response} Response.
 */
function response( headers = {}, status = 200 ) {
	return /** @type {Response} */ (
		/** @type {unknown} */ ( {
			status,
			headers: new Headers( headers ),
			json: async () => ( {} ),
		} )
	);
}

/**
 * Starts the page with stand-ins.
 *
 * @param {Object}                                  [options]        Options.
 * @param {Record<string, unknown>}                 [options.config] Configuration overrides.
 * @param {(url: string, init?: object) => unknown} [options.fetch]  Network stand-in.
 * @return {{root: HTMLElement, show: ReturnType<typeof vi.fn>, fetch: ReturnType<typeof vi.fn>, copy: ReturnType<typeof vi.fn>, ready: Promise<void>}} Page and spies.
 */
function start( options = {} ) {
	const root = adminRoot( adminConfig( options.config ) );
	const show = vi.fn();
	const fetch = vi.fn( options.fetch ?? ( async () => response( {}, 404 ) ) );
	const copy = vi.fn( async () => {} );
	const { ready } = initUploadPage( root, {
		createMap: () => ( { show } ),
		fetch: /** @type {typeof globalThis.fetch} */ (
			/** @type {unknown} */ ( fetch )
		),
		copy,
		now: () => Date.UTC( 2026, 11, 2 ),
	} );

	return { root, show, fetch, copy, ready };
}

/**
 * Chooses a file in the page's file input and waits for it to be read.
 *
 * @param {HTMLElement} root Page root.
 * @param {string}      text File contents.
 * @param {string}      name File name.
 * @return {Promise<void>} Resolves when the preview is ready.
 */
async function choose( root, text, name = 'Morning Ride.gpx' ) {
	const input = /** @type {HTMLInputElement} */ (
		root.querySelector( '#spr-routes-file' )
	);

	Object.defineProperty( input, 'files', {
		configurable: true,
		value: [ new File( [ text ], name ) ],
	} );
	input.dispatchEvent( new Event( 'change' ) );
	await vi.waitFor( () => {
		const problem = /** @type {HTMLElement} */ (
			root.querySelector( '.spr-routes-admin__problem' )
		);

		expect( problem.textContent === 'Reading the file…' ).toBe( false );
	} );
}

/**
 * Chooses a prepared File in the page's file input and waits for the result.
 *
 * @param {HTMLElement} root Page root.
 * @param {File}        file The file.
 * @return {Promise<HTMLElement>} The problem line.
 */
async function chooseFile( root, file ) {
	const input = /** @type {HTMLInputElement} */ (
		root.querySelector( '#spr-routes-file' )
	);
	const problem = /** @type {HTMLElement} */ (
		root.querySelector( '.spr-routes-admin__problem' )
	);

	Object.defineProperty( input, 'files', {
		configurable: true,
		value: [ file ],
	} );
	input.dispatchEvent( new Event( 'change' ) );
	await vi.waitFor( () =>
		expect( problem.textContent === 'Reading the file…' ).toBe( false )
	);

	return problem;
}

/**
 * Typed element lookup.
 *
 * @template {HTMLElement} T
 * @param {HTMLElement} root     Page root.
 * @param {string}      selector Selector.
 * @return {T} Element.
 */
function $( root, selector ) {
	return /** @type {T} */ ( root.querySelector( selector ) );
}

/**
 * Sets a field's value and fires the event the page listens for.
 *
 * @param {HTMLElement} root     Page root.
 * @param {string}      selector Field selector.
 * @param {string}      value    New value.
 * @param {string}      type     Event type.
 */
function setField( root, selector, value, type = 'input' ) {
	const field = /** @type {HTMLInputElement} */ ( $( root, selector ) );

	field.value = value;
	field.dispatchEvent( new Event( type ) );
}

afterEach( () => {
	document.body.replaceChildren();
	vi.useRealTimers();
} );

// Security review SR-43: file actions start even if the upload part can't.
describe( 'readFilesConfig', () => {
	it( 'reads what file actions need, whatever is wrong with the rest', () => {
		const config = adminConfig( {
			limits: { maxBytes: 0, maxPoints: 10 },
			tile: 'missing',
			categories: 5,
		} );

		expect( readFilesConfig( adminRoot( config ) ) ).toEqual( {
			filesUrl: config.filesUrl,
			nonce: config.nonce,
			strings: config.strings,
		} );
	} );

	it.each( [
		[ 'a files address that is not a web address', { filesUrl: 'x' } ],
		[ 'a missing nonce', { nonce: 5 } ],
		[ 'a string that is not text', { strings: { reading: 5 } } ],
	] )( 'refuses %s', ( _label, overrides ) => {
		expect( () =>
			readFilesConfig( adminRoot( adminConfig( overrides ) ) )
		).toThrow( 'configuration is missing or invalid' );
	} );

	it( 'refuses a missing configuration', () => {
		expect( () => readFilesConfig( adminRoot( null ) ) ).toThrow(
			'configuration is missing'
		);
	} );
} );

describe( 'readAdminConfig', () => {
	it( 'refuses a missing or broken configuration', () => {
		expect( () => readAdminConfig( adminRoot( null ) ) ).toThrow(
			'configuration is missing'
		);
		expect( () =>
			readAdminConfig( adminRoot( '{"categories": 5}' ) )
		).toThrow( 'configuration is missing' );
	} );

	// Code review CR-27: the page's configuration is re-checked, as the viewer's is.
	it.each( [
		[
			'a save address that is not a web address',
			{ restUrl: 'javascript:alert(1)' },
		],
		[ 'a missing nonce', { nonce: 5 } ],
		[
			'a category without a name',
			{ categories: [ { slug: 'a', files: {} } ] },
		],
		[
			'a category whose files are a list',
			{ categories: [ { slug: 'a', name: 'A', files: [] } ] },
		],
		[ 'zero limits', { limits: { maxBytes: 0, maxPoints: 10 } } ],
		[
			'an http tile URL',
			{
				tiles: {
					osm: {
						label: 'OSM',
						url: 'http://t/{z}/{x}/{y}.png',
						attribution: 'x',
						maxZoom: 19,
					},
				},
			},
		],
		[ 'a preview provider that is not listed', { tile: 'missing' } ],
		[ 'a string that is not text', { strings: { reading: 5 } } ],
	] )( 'refuses %s', ( _label, overrides ) => {
		expect( () =>
			readAdminConfig( adminRoot( adminConfig( overrides ) ) )
		).toThrow( 'configuration is missing or invalid' );
	} );

	it( 'accepts the save address WordPress gives, http or https', () => {
		for ( const restUrl of [
			'http://127.0.0.1:9411/wp-json/sprocketry-routes/v1/tracks',
			'https://example.test/wp-json/sprocketry-routes/v1/tracks',
			'/?rest_route=/sprocketry-routes/v1/tracks',
		] ) {
			expect(
				readAdminConfig( adminRoot( adminConfig( { restUrl } ) ) )
					.restUrl
			).toBe( restUrl );
		}
	} );

	it( 'falls back to English for a locale the browser cannot use (CR-07)', () => {
		expect(
			readAdminConfig(
				adminRoot( adminConfig( { locale: 'pt-PT-ao90' } ) )
			).locale
		).toBe( 'en' );
	} );

	it( 'refuses a page with missing elements', () => {
		const root = adminRoot( adminConfig() );

		root.querySelector( '#spr-routes-category' )?.remove();
		expect( () =>
			initUploadPage( root, {
				createMap: vi.fn(),
				fetch: vi.fn(),
				copy: vi.fn(),
				now: Date.now,
			} )
		).toThrow( 'element missing: #spr-routes-category' );
	} );
} );

describe( 'choosing a file', () => {
	// Security review SR-45: translators can change the join.
	it( 'joins gain and loss with the translated template', async () => {
		const { root } = start( {
			config: {
				strings: { ...ADMIN_STRINGS, gainLoss: '{gain} ↑ {loss} ↓' },
			},
		} );

		await choose( root, RIDE );

		const gainLoss = root.querySelectorAll(
			'.spr-routes-admin__comparison tr'
		)[ 3 ];

		expect( gainLoss?.children[ 1 ]?.textContent ).toMatch(
			/^\S+ m ↑ \S+ m ↓$/
		);
	} );

	it( 'fills in the options and shows the before/after preview (criteria 4, 5)', async () => {
		const { root, show } = start();

		await choose( root, RIDE );

		expect( $( root, '.spr-routes-admin__options' ).hidden ).toBe( false );
		expect( $( root, '.spr-routes-admin__preview' ).hidden ).toBe( false );
		expect(
			/** @type {HTMLInputElement} */ (
				$( root, '#spr-routes-file-name' )
			).value
		).toBe( 'Morning Ride.gpx' );
		expect(
			/** @type {HTMLInputElement} */ (
				$( root, '#spr-routes-track-name' )
			).value
		).toBe( 'Morning ride' );
		expect(
			/** @type {HTMLInputElement} */ ( $( root, '#spr-routes-lateral' ) )
				.value
		).toBe( '8' );
		expect(
			/** @type {HTMLInputElement} */ (
				$( root, '#spr-routes-elevation' )
			).value
		).toBe( '4' );
		expect(
			[ ...root.querySelectorAll( '#spr-routes-category option' ) ].map(
				( o ) => o.textContent
			)
		).toEqual( [ 'GPX Cycling Taiwan', 'E2E Uploads' ] );

		const rows = [
			...root.querySelectorAll( '.spr-routes-admin__comparison tr' ),
		].map( ( row ) =>
			[ ...row.children ].map( ( cell ) => cell.textContent )
		);

		expect( rows.map( ( row ) => row[ 0 ] ) ).toEqual( [
			'Points',
			'File size',
			'Distance',
			'Elevation gain / loss',
			'Duration',
		] );
		expect( rows[ 0 ]?.[ 1 ] ).toBe( '300' );
		// Timestamps are removed by default (timestamp removal, decision Q1).
		const removeTimes = /** @type {HTMLInputElement} */ (
			$( root, '#spr-routes-remove-times' )
		);

		expect( removeTimes.checked ).toBe( true );
		expect( rows[ 4 ]?.slice( 1 ) ).toEqual( [
			'0 h 4 min',
			'—',
			'Removed',
		] );
		expect( $( root, '.spr-routes-admin__no-times' ).hidden ).toBe( true );

		// Unticking keeps the times, and the preview (map included) updates at once.
		removeTimes.checked = false;
		removeTimes.dispatchEvent( new Event( 'change' ) );
		expect(
			[ ...root.querySelectorAll( '.spr-routes-admin__comparison tr' ) ]
				.at( 4 )
				?.textContent?.includes( '0 h 4 min0 h 4 min—' )
		).toBe( true );
		expect(
			[ ...root.querySelectorAll( '.spr-routes-admin__checks li' ) ].map(
				( li ) => li.textContent
			)
		).toEqual( [
			'Start and end of every segment unchanged: Passed',
			'Every removed point within the tolerances: Passed',
			'No more points than the original: Passed',
		] );
		expect( show ).toHaveBeenCalledTimes( 2 );
		expect(
			root.querySelector( '.spr-routes-admin__chart [role="slider"]' )
		).not.toBeNull();
		expect(
			root.querySelector( '.spr-routes-chart__background' )
		).not.toBeNull();
		expect(
			/** @type {HTMLButtonElement} */ (
				$( root, '.spr-routes-admin__save' )
			).disabled
		).toBe( false );
	} );

	it.each( [
		[
			'broken XML',
			'<gpx><trk>',
			"This file can't be used: the file is not well-formed XML.",
		],
		[
			'no distance',
			gpxTrack( [
				[
					{ lat: 1, lon: 1 },
					{ lat: 1, lon: 1 },
				],
			] ),
			'The track covers no distance: all its points are in the same place.',
		],
	] )(
		'refuses %s with the reason (criterion 3)',
		async ( _label, text, message ) => {
			const { root } = start();

			await choose( root, text );

			expect( $( root, '.spr-routes-admin__problem' ).textContent ).toBe(
				message
			);
			expect( $( root, '.spr-routes-admin__options' ).hidden ).toBe(
				true
			);
			expect( $( root, '.spr-routes-admin__preview' ).hidden ).toBe(
				true
			);
		}
	);

	it( 'refuses files over the size and point limits (criterion 3)', async () => {
		const small = start( {
			config: { limits: { maxBytes: 100, maxPoints: 200000 } },
		} );
		await choose( small.root, RIDE );
		expect(
			$( small.root, '.spr-routes-admin__problem' ).textContent
		).toBe( 'The file is larger than 0 MB.' );

		document.body.replaceChildren();
		const few = start( {
			config: { limits: { maxBytes: 20971520, maxPoints: 10 } },
		} );
		await choose( few.root, RIDE );
		expect( $( few.root, '.spr-routes-admin__problem' ).textContent ).toBe(
			'The file has more than 10 points.'
		);
	} );

	it( 'does nothing when the selection is cleared', async () => {
		const { root } = start();
		const input = /** @type {HTMLInputElement} */ (
			$( root, '#spr-routes-file' )
		);

		Object.defineProperty( input, 'files', {
			configurable: true,
			value: [],
		} );
		input.dispatchEvent( new Event( 'change' ) );

		expect( $( root, '.spr-routes-admin__options' ).hidden ).toBe( true );
	} );

	it( 'explains when the file has no elevation', async () => {
		const { root } = start();

		await choose(
			root,
			gpxTrack( [
				[
					{ lat: 22, lon: 120 },
					{ lat: 22.001, lon: 120 },
				],
			] )
		);

		expect( $( root, '.spr-routes-admin__chart' ).textContent ).toBe(
			'No elevation data in this track.'
		);
	} );
} );

describe( 'form checks', () => {
	it.each( [
		[ '', 'Enter a file name.' ],
		[ 'ride.txt', 'The file name must end in .gpx.' ],
		[
			'../ride.gpx',
			'Use only letters, digits, spaces and . _ ( ) -, starting with a letter or digit.',
		],
		[
			'ride.php.gpx',
			'The file name must not contain a script extension such as .php before .gpx.',
		],
		[
			`${ 'a'.repeat( 197 ) }.gpx`,
			'The file name must be at most 200 characters.',
		],
	] )(
		'explains the file name %j and blocks saving',
		async ( name, message ) => {
			const { root } = start();
			await choose( root, RIDE );

			setField( root, '#spr-routes-file-name', name );

			expect(
				$( root, '#spr-routes-file-name-problem' ).textContent
			).toBe( message );
			expect(
				$( root, '#spr-routes-file-name' ).getAttribute(
					'aria-invalid'
				)
			).toBe( 'true' );
			expect(
				/** @type {HTMLButtonElement} */ (
					$( root, '.spr-routes-admin__save' )
				).disabled
			).toBe( true );
		}
	);

	it( 'explains bad track names', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		const { root } = start();
		await choose( root, RIDE );

		setField( root, '#spr-routes-track-name', 'tab\there' );
		await vi.advanceTimersByTimeAsync( 300 );
		expect( $( root, '#spr-routes-track-name-problem' ).textContent ).toBe(
			'The track name must not contain tabs or line breaks.'
		);

		setField( root, '#spr-routes-track-name', 'x'.repeat( 201 ) );
		await vi.advanceTimersByTimeAsync( 300 );
		expect( $( root, '#spr-routes-track-name-problem' ).textContent ).toBe(
			'The track name must be at most 200 characters.'
		);
	} );

	it.each( [
		[ 'the saved defaults', { lateral: 12.5, elevation: 2 }, '12.5', '2' ],
		[
			'built-in defaults when the saved ones are damaged',
			{ lateral: 99, elevation: 2 },
			'8',
			'4',
		],
		[ 'built-in defaults when none are given', undefined, '8', '4' ],
	] )(
		'starts with %s (settings release criterion 8)',
		async ( _label, tolerances, lateral, elevation ) => {
			const { root } = start( { config: { tolerances } } );
			await choose( root, RIDE );

			expect(
				/** @type {HTMLInputElement} */ (
					$( root, '#spr-routes-lateral' )
				).value
			).toBe( lateral );
			expect(
				/** @type {HTMLInputElement} */ (
					$( root, '#spr-routes-elevation' )
				).value
			).toBe( elevation );
		}
	);

	it( 'refuses out-of-range tolerances and recalculates valid ones (criterion 6)', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		const { root, show } = start();
		await choose( root, RIDE );

		setField( root, '#spr-routes-lateral', '0.4' );
		await vi.advanceTimersByTimeAsync( 300 );
		expect(
			$( root, '.spr-routes-admin__tolerance-problem' ).textContent
		).toBe( 'Each tolerance must be from 0.5 to 50 m.' );
		expect(
			/** @type {HTMLButtonElement} */ (
				$( root, '.spr-routes-admin__save' )
			).disabled
		).toBe( true );

		setField( root, '#spr-routes-lateral', '20' );
		await vi.advanceTimersByTimeAsync( 300 );
		expect(
			$( root, '.spr-routes-admin__tolerance-problem' ).textContent
		).toBe( '' );
		expect( show ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'needs confirmation to replace an existing file (criterion 14)', async () => {
		const { root } = start();
		await choose( root, RIDE );

		setField( root, '#spr-routes-file-name', 'existing.gpx' );

		const save = /** @type {HTMLButtonElement} */ (
			$( root, '.spr-routes-admin__save' )
		);
		expect( $( root, '.spr-routes-admin__replace' ).hidden ).toBe( false );
		expect( $( root, 'label[for="spr-routes-replace"]' ).textContent ).toBe(
			'Replace the existing file of this name (2.0 KB, saved 1 May 2026 10:00)'
		);
		expect( save.disabled ).toBe( true );

		/** @type {HTMLInputElement} */ (
			$( root, '#spr-routes-replace' )
		).checked = true;
		$( root, '#spr-routes-replace' ).dispatchEvent( new Event( 'change' ) );
		expect( save.disabled ).toBe( false );

		/** @type {HTMLSelectElement} */ (
			$( root, '#spr-routes-category' )
		).value = 'e2e-uploads';
		$( root, '#spr-routes-category' ).dispatchEvent(
			new Event( 'change' )
		);
		expect( $( root, '.spr-routes-admin__replace' ).hidden ).toBe( true );
	} );

	it( 'needs every warning acknowledged before saving (criterion 7)', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		const { root } = start();
		await choose( root, RIDE );

		setField( root, '#spr-routes-lateral', '50' );
		setField( root, '#spr-routes-elevation', '50' );
		await vi.advanceTimersByTimeAsync( 300 );

		const boxes = /** @type {HTMLInputElement[]} */ ( [
			...root.querySelectorAll( '.spr-routes-admin__warnings input' ),
		] );
		const save = /** @type {HTMLButtonElement} */ (
			$( root, '.spr-routes-admin__save' )
		);

		expect(
			$( root, '.spr-routes-admin__warnings' ).textContent
		).toContain( 'The elevation gain changes by' );
		expect( save.disabled ).toBe( true );

		for ( const box of boxes ) {
			box.checked = true;
			box.dispatchEvent( new Event( 'change' ) );
		}
		expect( save.disabled ).toBe( false );

		const first = /** @type {HTMLInputElement} */ ( boxes[ 0 ] );
		first.checked = false;
		first.dispatchEvent( new Event( 'change' ) );
		expect( save.disabled ).toBe( true );
	} );

	it( 'shows data warnings from the file', async () => {
		const { root } = start();
		const glitch = gpxTrack( [
			[
				{ lat: 22, lon: 120, ele: 10, time: '2026-04-23T00:00:00Z' },
				{
					lat: 22.0001,
					lon: 120,
					ele: 20000,
					time: '2026-04-23T00:00:10Z',
				},
				{
					lat: 22.0002,
					lon: 120,
					ele: 12,
					time: '2026-04-23T00:00:20Z',
				},
			],
		] );

		await choose( root, glitch );

		expect(
			$( root, '.spr-routes-admin__warnings label' ).textContent
		).toBe( 'Implausible elevation at 0.0 km. I have checked this' );
	} );
} );

describe( 'saving', () => {
	it( 'sends the reduced track and shows the minimal shortcode (criterion 17)', async () => {
		const { root, fetch } = start( {
			fetch: async ( url ) =>
				String( url ).includes( 'sprocketry-routes/v1' )
					? {
							status: 201,
							json: async () => ( {
								category: 'e2e-uploads',
								fileName: 'Morning Ride.gpx',
								bytes: 4096,
								points: 30,
								shortcode:
									'[gpx-view category="E2E Uploads" gpx-file="Morning Ride.gpx"]',
							} ),
						}
					: response( {}, 404 ),
		} );
		await choose( root, RIDE );
		/** @type {HTMLSelectElement} */ (
			$( root, '#spr-routes-category' )
		).value = 'e2e-uploads';

		$( root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () =>
			expect( $( root, '.spr-routes-admin__result code' ) ).not.toBeNull()
		);

		const call = fetch.mock.calls.find( ( [ url ] ) =>
			String( url ).includes( 'sprocketry-routes/v1' )
		);
		const body = JSON.parse( String( call?.[ 1 ]?.body ) );

		expect( call?.[ 1 ]?.method ).toBe( 'POST' );
		expect( call?.[ 1 ]?.headers ).toEqual( {
			'Content-Type': 'application/json',
			'X-WP-Nonce': 'nonce123',
		} );
		expect( body ).toMatchObject( {
			category: 'e2e-uploads',
			fileName: 'Morning Ride.gpx',
			trackName: 'Morning ride',
			replace: false,
			removeTimestamps: true,
		} );
		expect( body.segments[ 0 ].length ).toBeLessThan( 300 );
		expect( body.segments[ 0 ][ 0 ] ).toEqual( [
			'22',
			'120',
			'100',
			null,
		] );
		expect(
			body.segments
				.flat()
				.every(
					( /** @type {unknown[]} */ point ) => point[ 3 ] === null
				)
		).toBe( true );
		expect( $( root, '.spr-routes-admin__result p' ).textContent ).toBe(
			'Saved Morning Ride.gpx (4.0 KB, 30 points). Shortcode:'
		);
		expect( $( root, '.spr-routes-admin__result code' ).textContent ).toBe(
			'[gpx-view category="E2E Uploads" gpx-file="Morning Ride.gpx"]'
		);

		// Saving the same name again now needs the replace confirmation.
		expect( $( root, '.spr-routes-admin__replace' ).hidden ).toBe( false );
		expect(
			/** @type {HTMLButtonElement} */ (
				$( root, '.spr-routes-admin__save' )
			).disabled
		).toBe( true );
	} );

	it( 'shows the server’s reason when saving is refused', async () => {
		const { root } = start( {
			fetch: async ( url ) =>
				String( url ).includes( 'sprocketry-routes/v1' )
					? {
							status: 409,
							json: async () => ( {
								code: 'exists',
								message: 'A file called "x" already exists.',
							} ),
						}
					: response( {}, 404 ),
		} );
		await choose( root, RIDE );

		$( root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () =>
			expect( $( root, '.spr-routes-admin__result' ).textContent ).toBe(
				'A file called "x" already exists.'
			)
		);
	} );

	// Code review CR-26: someone else saved the same name meanwhile.
	it( 'offers the replace confirmation when the server reports an existing file', async () => {
		const { root } = start( {
			fetch: async ( url ) =>
				String( url ).includes( 'sprocketry-routes/v1' )
					? {
							status: 409,
							json: async () => ( {
								code: 'exists',
								message: 'A file called "x" already exists.',
								size: '12 KB',
								modified: '3 December 2026 10:00',
							} ),
						}
					: response( {}, 404 ),
		} );
		await choose( root, RIDE );

		$( root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () =>
			expect( $( root, '.spr-routes-admin__replace' ).hidden ).toBe(
				false
			)
		);
		expect( $( root, 'label[for="spr-routes-replace"]' ).textContent ).toBe(
			'Replace the existing file of this name (12 KB, saved 3 December 2026 10:00)'
		);
	} );

	// Code review CR-25: Save clicked during the recalculation delay saves
	// what the fields say, not the previous calculation.
	it( 'saves with the tolerances just typed', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		/** @type {string[]} */
		const bodies = [];
		const { root, show } = start( {
			fetch: async ( url, init ) => {
				if ( String( url ).includes( 'sprocketry-routes/v1' ) ) {
					bodies.push(
						String( /** @type {{body: string}} */ ( init ).body )
					);
				}

				return response( {}, 500 );
			},
		} );
		await choose( root, RIDE );
		const first = show.mock.calls.at( -1 )?.[ 1 ].segments[ 0 ].length;

		setField( root, '#spr-routes-lateral', '20' );
		$( root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () => expect( bodies ).toHaveLength( 1 ) );

		const shown = show.mock.calls.at( -1 )?.[ 1 ].segments[ 0 ].length;

		expect( shown ).not.toBe( first );
		expect( JSON.parse( bodies[ 0 ] ?? '{}' ).segments[ 0 ].length ).toBe(
			shown
		);
	} );

	it( 'shows a generic message when the network fails or the reply is unreadable', async () => {
		const offline = start( {
			fetch: async ( url ) => {
				if ( String( url ).includes( 'sprocketry-routes/v1' ) ) {
					throw new Error( 'offline' );
				}
				return response( {}, 404 );
			},
		} );
		await choose( offline.root, RIDE );
		$( offline.root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () =>
			expect(
				$( offline.root, '.spr-routes-admin__result' ).textContent
			).toBe( 'The file could not be saved. Nothing was changed.' )
		);

		document.body.replaceChildren();
		const garbled = start( {
			fetch: async ( url ) =>
				String( url ).includes( 'sprocketry-routes/v1' )
					? {
							status: 500,
							json: async () => {
								throw new Error( 'not JSON' );
							},
						}
					: response( {}, 404 ),
		} );
		await choose( garbled.root, RIDE );
		$( garbled.root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () =>
			expect(
				$( garbled.root, '.spr-routes-admin__result' ).textContent
			).toBe( 'The file could not be saved. Nothing was changed.' )
		);
	} );

	it( 'does nothing when save is clicked while disabled', async () => {
		const { root, fetch } = start();

		$( root, '.spr-routes-admin__save' ).click();

		expect(
			fetch.mock.calls.filter( ( [ url ] ) =>
				String( url ).includes( 'sprocketry-routes/v1' )
			)
		).toEqual( [] );
	} );
} );

describe( 'library and protection', () => {
	it( 'copies the minimal shortcode (criterion 19)', async () => {
		const { root, copy } = start();
		const button = /** @type {HTMLButtonElement} */ (
			$( root, '.spr-routes-admin__copy' )
		);

		button.click();
		await vi.waitFor( () => expect( button.textContent ).toBe( 'Copied' ) );
		expect( copy ).toHaveBeenCalledWith(
			'[gpx-view category="GPX Cycling Taiwan" gpx-file="existing.gpx"]'
		);
	} );

	// Code review CR-35: a failure is said, and the outcome is announced.
	it( 'says when copying fails', async () => {
		const { root, copy } = start();
		const button = /** @type {HTMLButtonElement} */ (
			$( root, '.spr-routes-admin__copy' )
		);

		copy.mockRejectedValueOnce( new Error( 'no clipboard' ) );
		button.click();
		await vi.waitFor( () =>
			expect( button.textContent ).toBe(
				'Could not copy; select the shortcode and copy it yourself'
			)
		);
		expect( button.getAttribute( 'aria-live' ) ).toBe( 'polite' );
	} );

	it( 'reports a protected folder (criterion 22)', async () => {
		const { root, ready } = start( {
			fetch: async ( url ) =>
				String( url ).endsWith( '.gpx' )
					? response( {
							'content-disposition': 'attachment',
							'content-type': 'application/gpx+xml',
							'x-content-type-options': 'nosniff',
						} )
					: response( {}, 403 ),
		} );

		await ready;

		expect( $( root, '.spr-routes-admin__protection' ).dataset.state ).toBe(
			'protected'
		);
		expect(
			$( root, '.spr-routes-admin__protection' ).textContent
		).toContain( 'Protected' );
	} );

	it( 'names each missing protection (criterion 22)', async () => {
		const { root, ready } = start( {
			fetch: async () => response( {}, 200 ),
		} );

		await ready;

		expect( $( root, '.spr-routes-admin__protection' ).textContent ).toBe(
			'Not protected: files are not forced to download; files are not sent as GPX; browsers may treat files as web pages; the folder can be listed.'
		);
	} );

	it( 'reports a broken server and an empty library', async () => {
		const broken = start( {
			fetch: async () => {
				throw new Error( 'offline' );
			},
		} );
		await broken.ready;
		expect(
			$( broken.root, '.spr-routes-admin__protection' ).dataset.state
		).toBe( 'broken' );

		document.body.replaceChildren();
		const empty = start( {
			config: {
				probe: {
					fileUrl: null,
					folderUrl: 'https://example.test/gpx/',
				},
			},
		} );
		await empty.ready;
		expect(
			$( empty.root, '.spr-routes-admin__protection' ).textContent
		).toBe( 'Not checked yet: upload a file first.' );
	} );
} );

describe( 'timestamp removal (timestamp removal criteria 1, 3, 6, 7)', () => {
	it( 'keeps the times when unticked, and sends that choice', async () => {
		const { root, fetch } = start( {
			fetch: async ( url ) =>
				String( url ).includes( 'sprocketry-routes/v1' )
					? {
							status: 201,
							json: async () => ( {
								shortcode:
									'[gpx-view category="E2E Uploads" gpx-file="Morning Ride.gpx"]',
							} ),
						}
					: response( {}, 404 ),
		} );
		await choose( root, RIDE );
		/** @type {HTMLSelectElement} */ (
			$( root, '#spr-routes-category' )
		).value = 'e2e-uploads';

		const removeTimes = /** @type {HTMLInputElement} */ (
			$( root, '#spr-routes-remove-times' )
		);

		removeTimes.checked = false;
		removeTimes.dispatchEvent( new Event( 'change' ) );
		$( root, '.spr-routes-admin__save' ).click();
		await vi.waitFor( () =>
			expect( $( root, '.spr-routes-admin__result code' ) ).not.toBeNull()
		);

		const call = fetch.mock.calls.find( ( [ url ] ) =>
			String( url ).includes( 'sprocketry-routes/v1' )
		);
		const body = JSON.parse( String( call?.[ 1 ]?.body ) );

		expect( body.removeTimestamps ).toBe( false );
		expect( body.segments[ 0 ][ 0 ][ 3 ] ).toBe( '2026-04-23T00:00:00Z' );
	} );

	it( 'is ticked again for each new file', async () => {
		const { root } = start();
		await choose( root, RIDE );

		const removeTimes = /** @type {HTMLInputElement} */ (
			$( root, '#spr-routes-remove-times' )
		);

		removeTimes.checked = false;
		await choose( root, RIDE, 'Evening Ride.gpx' );

		expect( removeTimes.checked ).toBe( true );
	} );

	it( 'notes a file without timestamps and shows no "Removed"', async () => {
		const { root } = start();
		const untimed = gpxTrack( [
			[
				{ lat: 22, lon: 120, ele: 10 },
				{ lat: 22.001, lon: 120, ele: 12 },
				{ lat: 22.002, lon: 120, ele: 14 },
			],
		] );

		await choose( root, untimed, 'Plan.gpx' );

		expect( $( root, '.spr-routes-admin__no-times' ).hidden ).toBe( false );
		expect(
			[
				...root.querySelectorAll( '.spr-routes-admin__comparison tr' ),
			].at( 4 )?.lastElementChild?.textContent
		).toBe( '—' );
	} );

	describe( 'reading the chosen file (code review CR-05, CR-24)', () => {
		/**
		 * A small GPX file whose track is named "Café", as single bytes.
		 *
		 * @param {string} encoding Encoding named in the XML declaration.
		 * @return {Uint8Array<ArrayBuffer>} File contents, é written as the byte E9.
		 */
		const latin1 = ( encoding ) => {
			const text = gpxTrack(
				[
					[
						{ lat: 21.95, lon: 120.79, ele: 10, time: null },
						{ lat: 21.96, lon: 120.8, ele: 20, time: null },
					],
				],
				'',
				'Caf\u00e9'
			).replace( 'encoding="UTF-8"', `encoding="${ encoding }"` );

			return Uint8Array.from( text, ( c ) => c.charCodeAt( 0 ) );
		};

		it( 'reads a file in the encoding it declares', async () => {
			const { root } = start();

			await chooseFile(
				root,
				new File( [ latin1( 'ISO-8859-1' ) ], 'Ride.gpx' )
			);

			expect(
				/** @type {HTMLInputElement} */ (
					$( root, '#spr-routes-track-name' )
				).value
			).toBe( 'Caf\u00e9' );
		} );

		it( 'refuses a file whose bytes do not match its encoding', async () => {
			const { root } = start();
			const problem = await chooseFile(
				root,
				new File( [ latin1( 'UTF-8' ) ], 'Ride.gpx' )
			);

			expect( problem.textContent ).toBe(
				"This file can't be used: its text doesn't match its declared character encoding (UTF-8)."
			);
		} );

		it( 'refuses a file over the size limit without reading it', async () => {
			const { root } = start( {
				config: { limits: { maxBytes: 10, maxPoints: 200000 } },
			} );
			const file = new File( [ 'x'.repeat( 11 ) ], 'Big.gpx' );
			const bytes = vi.spyOn( file, 'arrayBuffer' );
			const text = vi.spyOn( file, 'text' );

			const problem = await chooseFile( root, file );

			expect( problem.textContent ).toBe(
				'The file is larger than 0 MB.'
			);
			expect( bytes ).not.toHaveBeenCalled();
			expect( text ).not.toHaveBeenCalled();
		} );

		it( 'says so when the file cannot be read', async () => {
			const { root } = start();
			const file = new File( [ 'x' ], 'Gone.gpx' );

			vi.spyOn( file, 'arrayBuffer' ).mockRejectedValue(
				new Error( 'NotReadableError' )
			);

			const problem = await chooseFile( root, file );

			expect( problem.textContent ).toBe(
				"The file couldn't be read. Choose it again."
			);
		} );
	} );
} );
