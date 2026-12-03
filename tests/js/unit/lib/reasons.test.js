/**
 * Tests for lib/reasons.js (code review CR-13 and CR-29).
 */

import { describe, expect, it, vi } from 'vitest';

import { GpxError, parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import {
	DownloadError,
	fetchText,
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
		} );
	} );

	it( 'throws a DownloadError for a failed response', async () => {
		const client = vi.fn( async () => new Response( '', { status: 404 } ) );

		await expect(
			fetchText( 'https://example.test/a.gpx', client )
		).rejects.toMatchObject( { status: 404 } );
	} );
} );
