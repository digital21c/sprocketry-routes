/**
 * Unit tests for lib/gpx-write.js, including the fixture shared with the PHP
 * writer so both produce identical files.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import {
	byteLength,
	escapeXml,
	serializeGpx,
	toPayload,
} from '../../../../plugin/assets/js/lib/gpx-write.js';

const FIXTURE = resolve( 'tests/fixtures/writer' );

/**
 * Turns the shared payload fixture into a Track with original text.
 *
 * @param {{segments: Array<Array<[string, string, string|null, string|null]>>, waypoints: Array<[string, string, string]>}} payload Payload.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').Track} Track.
 */
function trackFromPayload( payload ) {
	return {
		name: '',
		emptySegments: 0,
		segments: payload.segments.map( ( segment ) =>
			segment.map( ( [ lat, lon, ele, time ] ) => ( {
				lat: Number( lat ),
				lon: Number( lon ),
				ele: ele === null ? null : Number( ele ),
				time: time === null ? null : Date.parse( time ),
				text: { lat, lon, ele, time },
			} ) )
		),
		waypoints: payload.waypoints.map( ( [ lat, lon, name ] ) => ( {
			lat: Number( lat ),
			lon: Number( lon ),
			name,
			text: { lat, lon },
		} ) ),
	};
}

describe( 'serializeGpx', () => {
	it( 'writes exactly the shared expected file (same as the PHP writer)', () => {
		const payload = JSON.parse(
			readFileSync( `${ FIXTURE }/payload.json`, 'utf8' )
		);

		expect(
			serializeGpx( trackFromPayload( payload ), payload.trackName )
		).toBe( readFileSync( `${ FIXTURE }/expected.gpx`, 'utf8' ) );
	} );

	it( 'round-trips: reading its output gives the same points and names', () => {
		const payload = JSON.parse(
			readFileSync( `${ FIXTURE }/payload.json`, 'utf8' )
		);
		const original = trackFromPayload( payload );
		const reread = parseGpx( serializeGpx( original, payload.trackName ), {
			keepText: true,
		} );

		expect( reread.name ).toBe( payload.trackName );
		expect( toPayload( reread ) ).toEqual( {
			segments: payload.segments,
			waypoints: payload.waypoints,
		} );
	} );

	it( 'falls back to the numbers when no original text was kept', () => {
		const gpx = serializeGpx(
			{
				name: '',
				emptySegments: 0,
				waypoints: [ { lat: 1.5, lon: 2, name: '' } ],
				segments: [
					[
						{
							lat: 1,
							lon: 2,
							ele: 3,
							time: Date.UTC( 2026, 0, 1 ),
						},
						{ lat: 1.1, lon: 2, ele: null, time: null },
					],
				],
			},
			''
		);

		expect( gpx ).toContain( '<wpt lat="1.5" lon="2"></wpt>' );
		expect( gpx ).toContain(
			'<trkpt lat="1" lon="2"><ele>3</ele><time>2026-01-01T00:00:00.000Z</time></trkpt>'
		);
		expect( gpx ).toContain( '<trkpt lat="1.1" lon="2"></trkpt>' );
		expect( gpx ).not.toContain( '<name>' );
	} );
} );

describe( 'helpers', () => {
	it( 'escapes all five XML special characters', () => {
		expect( escapeXml( `<a href="x">'&'</a>` ) ).toBe(
			'&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;'
		);
	} );

	it( 'counts UTF-8 bytes', () => {
		expect( byteLength( 'é' ) ).toBe( 2 );
	} );

	it( 'builds the payload from numbers when no text was kept', () => {
		expect(
			toPayload( {
				name: '',
				emptySegments: 0,
				waypoints: [ { lat: 1, lon: 2, name: 'W' } ],
				segments: [ [ { lat: 1, lon: 2, ele: null, time: null } ] ],
			} )
		).toEqual( {
			segments: [ [ [ '1', '2', null, null ] ] ],
			waypoints: [ [ '1', '2', 'W' ] ],
		} );
	} );
} );
