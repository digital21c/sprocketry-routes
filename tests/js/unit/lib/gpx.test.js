/**
 * Unit tests for lib/gpx.js.
 */

import { describe, expect, it } from 'vitest';

import {
	GpxError,
	decimalText,
	parseGpx,
} from '../../../../plugin/assets/js/lib/gpx.js';
import { gpxTrack, pointsXml } from '../../helpers/gpx.js';

const A = { lat: 21.95, lon: 120.79, ele: 10, time: '2026-04-23T00:00:00Z' };
const B = { lat: 21.96, lon: 120.8, ele: 20, time: '2026-04-23T00:01:00Z' };
const C = { lat: 21.97, lon: 120.81, ele: 15, time: '2026-04-23T00:02:00Z' };

/**
 * Parses text and returns the thrown GpxError's code.
 *
 * @param {string} text GPX text.
 * @return {string} Error code.
 */
function errorCode( text ) {
	try {
		parseGpx( text );
	} catch ( error ) {
		expect( error ).toBeInstanceOf( GpxError );
		return /** @type {GpxError} */ ( error ).code;
	}

	throw new Error( 'expected parseGpx to throw' );
}

describe( 'parseGpx', () => {
	it( 'reads track points with elevation and time', () => {
		const track = parseGpx( gpxTrack( [ [ A, B ] ] ) );

		expect( track.name ).toBe( 'Test ride' );
		expect( track.segments ).toEqual( [
			[
				{
					lat: 21.95,
					lon: 120.79,
					ele: 10,
					time: Date.UTC( 2026, 3, 23, 0, 0 ),
				},
				{
					lat: 21.96,
					lon: 120.8,
					ele: 20,
					time: Date.UTC( 2026, 3, 23, 0, 1 ),
				},
			],
		] );
		expect( track.waypoints ).toEqual( [] );
		expect( track.emptySegments ).toBe( 0 );
	} );

	it( 'keeps segments separate and counts empty ones', () => {
		const track = parseGpx( gpxTrack( [ [ A, B ], [], [ C ] ] ) );

		expect( track.segments ).toHaveLength( 2 );
		expect( track.segments[ 1 ] ).toHaveLength( 1 );
		expect( track.emptySegments ).toBe( 1 );
	} );

	it( 'reads GPX 1.0 and files without a namespace', () => {
		const points = pointsXml( 'trkpt', [ A, B ] );

		for ( const open of [
			'<gpx version="1.0" xmlns="http://www.topografix.com/GPX/1/0">',
			'<gpx>',
		] ) {
			const track = parseGpx(
				`${ open }<trk><trkseg>${ points }</trkseg></trk></gpx>`
			);

			expect( track.segments[ 0 ] ).toHaveLength( 2 );
		}
	} );

	it( 'falls back to routes when there are no track points', () => {
		const text =
			'<gpx><rte><name>Planned</name>' +
			pointsXml( 'rtept', [ A, B ] ) +
			'</rte><rte>' +
			pointsXml( 'rtept', [ C, A ] ) +
			'</rte></gpx>';

		const track = parseGpx( text );

		expect( track.name ).toBe( 'Planned' );
		expect( track.segments ).toHaveLength( 2 );
	} );

	it( 'prefers tracks over routes when a file has both', () => {
		const route = `<rte>${ pointsXml( 'rtept', [ C, C, C ] ) }</rte>`;
		const track = parseGpx( gpxTrack( [ [ A, B ] ], route ) );

		expect( track.segments ).toEqual( [
			[
				expect.objectContaining( { lat: 21.95 } ),
				expect.objectContaining( { lat: 21.96 } ),
			],
		] );
	} );

	it( 'takes the name from metadata when the track has none', () => {
		const text =
			'<gpx><metadata><name>From metadata</name></metadata>' +
			`<trk><trkseg>${ pointsXml( 'trkpt', [ A, B ] ) }</trkseg></trk></gpx>`;

		expect( parseGpx( text ).name ).toBe( 'From metadata' );
	} );

	it( 'returns an empty name when the file has none', () => {
		const text = `<gpx><trk><trkseg>${ pointsXml( 'trkpt', [ A, B ] ) }</trkseg></trk></gpx>`;

		expect( parseGpx( text ).name ).toBe( '' );
	} );

	it( 'reads names as plain text, never markup', () => {
		const text = gpxTrack(
			[ [ A, B ] ],
			'<wpt lat="21.95" lon="120.79"><name>&lt;img src=x onerror=alert(1)&gt;</name></wpt>',
			'&lt;script&gt;alert(1)&lt;/script&gt;'
		);

		const track = parseGpx( text );

		expect( track.name ).toBe( '<script>alert(1)</script>' );
		expect( track.waypoints[ 0 ]?.name ).toBe(
			'<img src=x onerror=alert(1)>'
		);
	} );

	it( 'reads waypoints and skips broken ones', () => {
		const waypoints =
			'<wpt lat="21.95" lon="120.79"><name>Café</name></wpt>' +
			'<wpt lat="95" lon="120"><name>Off the map</name></wpt>' +
			'<wpt lon="120"><name>No latitude</name></wpt>' +
			'<wpt lat="22" lon="121"></wpt>';

		const track = parseGpx( gpxTrack( [ [ A, B ] ], waypoints ) );

		expect( track.waypoints ).toEqual( [
			{ lat: 21.95, lon: 120.79, name: 'Café' },
			{ lat: 22, lon: 121, name: '' },
		] );
	} );

	it( 'reads decimal and exponent forms, but not hexadecimal elevations (CR-28)', () => {
		const track = parseGpx(
			gpxTrack( [
				[
					{ ...A, ele: '+12.5' },
					{ ...B, ele: '2.5e1' },
					{ ...C, ele: '0x10' },
				],
			] )
		);

		expect( track.segments[ 0 ]?.map( ( point ) => point.ele ) ).toEqual( [
			12.5,
			25,
			null,
		] );
	} );

	it( 'keeps an elevation too large for the server for the warning, but not for saving (SR-32)', () => {
		const track = parseGpx(
			gpxTrack( [
				[
					{ ...A, ele: '1000000' },
					{ ...B, ele: '-1e6' },
					{ ...C, ele: '999999.5' },
				],
			] ),
			{ keepText: true }
		);
		const points = track.segments[ 0 ] ?? [];

		expect( points.map( ( point ) => point.ele ) ).toEqual( [
			1000000, -1000000, 999999.5,
		] );
		expect( points.map( ( point ) => point.text?.ele ) ).toEqual( [
			null,
			null,
			'999999.5',
		] );
	} );

	it( 'reads a very long malformed number quickly (SR-08)', () => {
		const started = performance.now();
		const track = parseGpx(
			gpxTrack( [
				[
					{ ...A, ele: '1'.repeat( 200000 ) + 'x' },
					{ ...B, ele: '1.' + '5'.repeat( 200000 ) + 'e' },
				],
			] )
		);

		expect( track.segments[ 0 ]?.map( ( point ) => point.ele ) ).toEqual( [
			null,
			null,
		] );
		expect( performance.now() - started ).toBeLessThan( 1000 );
	} );

	it( 'treats missing or unreadable elevation as null', () => {
		const track = parseGpx(
			gpxTrack( [
				[
					{ ...A, ele: null },
					{ ...B, ele: 'high' },
					{ ...C, ele: '' },
				],
			] )
		);

		expect( track.segments[ 0 ]?.map( ( point ) => point.ele ) ).toEqual( [
			null,
			null,
			null,
		] );
	} );

	it.each( [
		[ 'missing', null ],
		[ 'not a date', 'yesterday' ],
		[ 'date only', '2026-04-23' ],
		[ 'impossible date', '2026-13-45T00:00:00Z' ],
		// Code review CR-03: browsers roll these over; the server refuses them.
		[ '30 February', '2024-02-30T12:00:00Z' ],
		[ '29 February in a common year', '2023-02-29T00:00:00Z' ],
		[ 'hour 24', '2024-01-01T24:00:00Z' ],
		[ 'second 60', '2024-01-01T12:00:60Z' ],
		[ 'offset beyond 23 hours', '2024-01-01T12:00:00+25:00' ],
		// Security review SR-23: the same offset limit as the server.
		[ 'offset beyond 14 hours', '2024-01-01T12:00:00+15:00' ],
		[ 'fraction longer than 9 digits', '2024-01-01T12:00:00.1234567890Z' ],
	] )( 'treats a %s timestamp as null', ( _label, time ) => {
		const track = parseGpx( gpxTrack( [ [ { ...A, time }, B ] ] ) );

		expect( track.segments[ 0 ]?.[ 0 ]?.time ).toBeNull();
	} );

	it.each( [
		[
			'with offset',
			'2026-04-23T08:00:00+08:00',
			Date.UTC( 2026, 3, 23, 0, 0 ),
		],
		[
			'with fraction',
			'2026-04-23T00:00:00.500Z',
			Date.UTC( 2026, 3, 23, 0, 0, 0, 500 ),
		],
		[
			'29 February in a leap year',
			'2024-02-29T23:59:59Z',
			Date.UTC( 2024, 1, 29, 23, 59, 59 ),
		],
		// Code review CR-03: a time without a zone is UTC, as GPX intends, not the reader's local time.
		[
			'without a zone, as UTC',
			'2026-04-23T00:00:00',
			Date.UTC( 2026, 3, 23, 0, 0 ),
		],
		[
			'without seconds',
			'2026-04-23T00:00Z',
			Date.UTC( 2026, 3, 23, 0, 0 ),
		],
	] )( 'reads a timestamp %s', ( _label, time, expected ) => {
		const track = parseGpx( gpxTrack( [ [ { ...A, time }, B ] ] ) );

		expect( track.segments[ 0 ]?.[ 0 ]?.time ).toBe( expected );
	} );

	it.each( [
		[ 'malformed XML', '<gpx><trk>', 'malformed' ],
		[ 'not XML at all', 'hello', 'malformed' ],
		[ 'another XML format', '<kml><Document/></kml>', 'not-gpx' ],
		[ 'no points', '<gpx><trk><trkseg/></trk></gpx>', 'too-few-points' ],
		[ 'a single point', gpxTrack( [ [ A ] ] ), 'too-few-points' ],
		[
			'latitude out of range',
			gpxTrack( [ [ A, { ...B, lat: 91 } ] ] ),
			'bad-coordinate',
		],
		[
			'longitude out of range',
			gpxTrack( [ [ A, { ...B, lon: -181 } ] ] ),
			'bad-coordinate',
		],
		[
			'non-numeric coordinate',
			gpxTrack( [ [ A, { ...B, lat: 'north' } ] ] ),
			'bad-coordinate',
		],
		[
			'empty coordinate',
			gpxTrack( [ [ A, { ...B, lon: '' } ] ] ),
			'bad-coordinate',
		],
		// Code review CR-28: only decimal numbers, as GPX defines them.
		[
			'a hexadecimal coordinate',
			gpxTrack( [ [ A, { ...B, lat: '0x1A' } ] ] ),
			'bad-coordinate',
		],
		[
			'a binary coordinate',
			gpxTrack( [ [ A, { ...B, lon: '0b101' } ] ] ),
			'bad-coordinate',
		],
		[
			'an infinite coordinate',
			gpxTrack( [ [ A, { ...B, lon: 'Infinity' } ] ] ),
			'bad-coordinate',
		],
	] )( 'rejects %s', ( _label, text, code ) => {
		expect( errorCode( text ) ).toBe( code );
	} );

	it( 'names the bad point in the error message', () => {
		expect( () =>
			parseGpx(
				gpxTrack( [
					[ A, B ],
					[ C, { ...A, lat: 100 } ],
				] )
			)
		).toThrow( 'point 4 has missing or out-of-range coordinates' );
	} );

	it( 'does not expand external entities', () => {
		const text =
			'<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY ext SYSTEM "file:///etc/passwd">]>' +
			gpxTrack( [ [ A, B ] ], '', '&ext;' ).replace(
				'<?xml version="1.0" encoding="UTF-8"?>',
				''
			);

		/**
		 * Parses the document, treating a rejection as an empty name.
		 *
		 * @return {string} Track name.
		 */
		const parsedName = () => {
			try {
				return parseGpx( text ).name;
			} catch {
				return '';
			}
		};
		const name = parsedName();

		expect( name ).not.toContain( 'root:' );
	} );
} );

describe( 'decimalText', () => {
	it.each( [
		[ 'a plain decimal, kept exactly', '25.0330000', '25.0330000' ],
		[ 'an exponent, rewritten', '2.5e1', '25' ],
		[ 'a leading plus, rewritten', '+5', '5' ],
		[ 'a bare fraction, rewritten', '.5', '0.5' ],
		// Code review CR-28: the server accepts at most 20 decimal places.
		[
			'more decimals than the server accepts, rewritten',
			'25.033000000000000000000001',
			'25.033',
		],
	] )( 'writes %s', ( _label, text, expected ) => {
		expect( decimalText( text, Number( text ) ) ).toBe( expected );
	} );
} );
