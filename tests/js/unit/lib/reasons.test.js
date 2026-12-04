/**
 * Tests for lib/reasons.js (code review CR-13 and CR-29).
 */

import { describe, expect, it, vi } from 'vitest';

import { GpxError, parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import {
	DownloadError,
	FETCH_TIME_LIMIT_MS,
	PARALLEL_DOWNLOADS,
	fetchText,
	mapLimited,
	reasonText,
} from '../../../../plugin/assets/js/lib/reasons.js';

const STRINGS = {
	reasonMalformed: 'XML kaputt',
	reasonNotGpx: 'kein GPX',
	reasonBadCoordinate: 'Punkt {point} falsch',
	reasonTooFewPoints: 'zu wenige Punkte',
	reasonDownload: 'Download fehlgeschlagen (HTTP {status})',
};

/**
 * The error a call throws.
 *
 * @param {() => unknown} call Call.
 * @return {unknown} The error.
 */
function thrown( call ) {
	try {
		call();
	} catch ( error ) {
		return error;
	}

	throw new Error( 'expected a throw' );
}

describe( 'reasonText', () => {
	it.each( [
		[ '<gpx>', 'XML kaputt' ],
		[ '<kml/>', 'kein GPX' ],
		[ '<gpx><trk><trkseg/></trk></gpx>', 'zu wenige Punkte' ],
		[
			'<gpx><trk><trkseg><trkpt lat="1" lon="1"/><trkpt lat="99" lon="1"/></trkseg></trk></gpx>',
			'Punkt 2 falsch',
		],
	] )( 'translates the reading error for %j', ( text, expected ) => {
		expect(
			reasonText(
				thrown( () => parseGpx( text ) ),
				STRINGS
			)
		).toBe( expected );
	} );

	it( 'translates a failed download', () => {
		expect( reasonText( new DownloadError( 404 ), STRINGS ) ).toBe(
			'Download fehlgeschlagen (HTTP 404)'
		);
	} );

	it( 'falls back to the English message without translations', () => {
		expect( reasonText( new GpxError( 'not-gpx', 'not GPX' ), {} ) ).toBe(
			'not GPX'
		);
		expect( reasonText( new DownloadError( 500 ), {} ) ).toBe(
			'the file could not be downloaded (HTTP 500)'
		);
		expect( reasonText( 'odd', {} ) ).toBe( 'odd' );
	} );
} );

describe( 'fetchText', () => {
	it( 'returns the text of a successful response', async () => {
		const client = vi.fn( async () => new Response( 'gpx text' ) );

		expect( await fetchText( 'https://example.test/a.gpx', client ) ).toBe(
			'gpx text'
		);
		expect( client ).toHaveBeenCalledWith( 'https://example.test/a.gpx', {
			credentials: 'same-origin',
			signal: expect.any( AbortSignal ),
		} );
	} );

	it( 'gives up on a request that takes longer than the time limit (SR-35)', async () => {
		/** @type {typeof fetch} */
		const client = ( _url, init ) =>
			new Promise( ( _resolve, reject ) => {
				init?.signal?.addEventListener( 'abort', () =>
					reject( init.signal?.reason )
				);
			} );

		expect( FETCH_TIME_LIMIT_MS ).toBe( 30000 );
		await expect(
			fetchText( 'https://example.test/slow.gpx', client, 10 )
		).rejects.toBeInstanceOf( Error );
	} );

	it( 'throws a DownloadError for a failed response', async () => {
		const client = vi.fn( async () => new Response( '', { status: 404 } ) );

		await expect(
			fetchText( 'https://example.test/a.gpx', client )
		).rejects.toMatchObject( { status: 404 } );
	} );
} );

describe( 'mapLimited', () => {
	it( 'runs at most the limit at once and keeps the order (SR-29)', async () => {
		let running = 0;
		let most = 0;
		const results = await mapLimited(
			[ 5, 1, 4, 2, 3, 0, 6, 7 ],
			async (
				/** @type {number} */ item,
				/** @type {number} */ index
			) => {
				running += 1;
				most = Math.max( most, running );
				await new Promise( ( resolve ) => setTimeout( resolve, item ) );
				running -= 1;
				return `${ index }:${ item }`;
			},
			3
		);

		expect( most ).toBe( 3 );
		expect( results ).toEqual( [
			'0:5',
			'1:1',
			'2:4',
			'3:2',
			'4:3',
			'5:0',
			'6:6',
			'7:7',
		] );
		expect( PARALLEL_DOWNLOADS ).toBe( 6 );
		expect( await mapLimited( [], async () => 1 ) ).toEqual( [] );
	} );
} );
