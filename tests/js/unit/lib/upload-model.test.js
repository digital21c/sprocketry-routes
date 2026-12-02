/**
 * Unit tests for lib/upload-model.js (upload release criteria 3–7).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DEFAULT_TOLERANCES } from '../../../../plugin/assets/js/lib/reduce.js';
import {
	LIMITS,
	analyse,
	change,
	readUpload,
	saveBlockers,
} from '../../../../plugin/assets/js/lib/upload-model.js';
import { gpxTrack } from '../../helpers/gpx.js';

const NOW = Date.UTC( 2026, 11, 2 );
const KENTING = readFileSync(
	resolve(
		'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx'
	),
	'utf8'
);

/**
 * A synthetic ride with the given number of points, winding and climbing,
 * one point per second.
 *
 * @param {number}                count    Points.
 * @param {(i: number) => number} [wiggle] Sideways offset in degrees.
 * @param {(i: number) => number} [ele]    Elevation.
 * @return {string} GPX text.
 */
function ride(
	count,
	wiggle = ( i ) => 0.0003 * Math.sin( i / 40 ),
	ele = ( i ) => 100 + 40 * Math.sin( i / 300 )
) {
	return gpxTrack( [
		Array.from( { length: count }, ( _, i ) => ( {
			lat: 22 + i * 0.00005,
			lon: 120 + wiggle( i ),
			ele: Number( ele( i ).toFixed( 1 ) ),
			time: new Date( Date.UTC( 2026, 3, 23 ) + i * 1000 )
				.toISOString()
				.replace( '.000', '' ),
		} ) ),
	] );
}

/**
 * Reads text that must be a usable track.
 *
 * @param {string} text GPX text.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').Track} Track.
 */
function usable( text ) {
	const result = readUpload( text, text.length );

	if ( ! ( 'track' in result ) ) {
		throw new Error(
			`expected a usable file, got ${ result.problem.code }`
		);
	}

	return result.track;
}

/**
 * Form options with defaults.
 *
 * @param {Partial<import('../../../../plugin/assets/js/lib/upload-model.js').UploadOptions>} overrides Overrides.
 * @return {import('../../../../plugin/assets/js/lib/upload-model.js').UploadOptions} Options.
 */
function options( overrides = {} ) {
	return {
		fileName: 'ride.gpx',
		trackName: 'Ride',
		tolerances: { ...DEFAULT_TOLERANCES },
		exists: false,
		replaceConfirmed: false,
		acknowledged: new Set(),
		...overrides,
	};
}

describe( 'readUpload (criterion 3)', () => {
	it.each( [
		[ 'malformed XML', '<gpx><trk>', 'malformed' ],
		[ 'another format', '<kml/>', 'not-gpx' ],
		[
			'one point',
			gpxTrack( [ [ { lat: 1, lon: 1 } ] ] ),
			'too-few-points',
		],
		[
			'a bad coordinate',
			gpxTrack( [
				[
					{ lat: 1, lon: 1 },
					{ lat: 99, lon: 1 },
				],
			] ),
			'bad-coordinate',
		],
		[
			'no distance',
			gpxTrack( [
				[
					{ lat: 1, lon: 1 },
					{ lat: 1, lon: 1 },
				],
			] ),
			'zero-distance',
		],
	] )( 'refuses %s', ( _label, text, code ) => {
		const result = readUpload( text, text.length );

		expect( 'problem' in result && result.problem.code ).toBe( code );
	} );

	it( 'refuses files over the size and point limits', () => {
		const text = ride( 50 );

		expect( readUpload( text, LIMITS.maxBytes + 1 ) ).toEqual( {
			problem: {
				code: 'too-large',
				detail: String( LIMITS.maxBytes + 1 ),
			},
		} );
		expect(
			readUpload( text, text.length, {
				maxBytes: LIMITS.maxBytes,
				maxPoints: 49,
			} )
		).toEqual( {
			problem: { code: 'too-many-points', detail: '50' },
		} );
	} );

	it( 'keeps the original text of every value', () => {
		expect( usable( KENTING ).segments[ 0 ]?.[ 0 ]?.text?.lat ).toMatch(
			/^\d+\.\d+$/
		);
	} );
} );

describe( 'analyse (criteria 4, 5)', () => {
	it( 'reduces the real Kenting Loop ride with every check passing', () => {
		const track = usable( KENTING );
		const result = analyse(
			track,
			KENTING.length,
			DEFAULT_TOLERANCES,
			'Kenting Loop',
			NOW
		);

		expect( result.verification.ok ).toBe( true );
		expect( result.after.points ).toBeLessThanOrEqual(
			result.before.points
		);
		expect( result.before ).toMatchObject( {
			points: 239,
			bytes: KENTING.length,
		} );
		expect(
			Math.abs( change( result.before.distance, result.after.distance ) )
		).toBeLessThan( LIMITS.distanceWarning );
		expect( result.after.duration ).toBe( result.before.duration );
		expect( result.gpx ).toMatch(
			/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<gpx version="1\.1"/
		);
		expect( result.gpx ).toContain( '<name>Kenting Loop</name>' );
		expect( result.after.bytes ).toBe(
			new TextEncoder().encode( result.gpx ).length
		);
	} );

	it( 'reduces a 5,000-point ride substantially with every check passing', () => {
		const text = ride( 5000 );
		const result = analyse(
			usable( text ),
			text.length,
			DEFAULT_TOLERANCES,
			'Ride',
			NOW
		);

		expect( result.verification.ok ).toBe( true );
		expect( result.after.points ).toBeLessThan( result.before.points / 4 );
		expect( result.after.bytes ).toBeLessThan( result.before.bytes );
		expect( result.warnings ).toEqual( [] );
	} );

	it( 'warns when distance or gain change too much (criterion 7)', () => {
		const zigzag = ride(
			400,
			( i ) => ( i % 2 === 0 ? 0 : 0.0003 ),
			( i ) => ( i % 2 === 0 ? 100 : 130 )
		);
		const result = analyse(
			usable( zigzag ),
			zigzag.length,
			{ lateral: 50, elevation: 50 },
			'Zigzag',
			NOW
		);

		expect( result.warnings.map( ( w ) => w.id ) ).toEqual( [
			'distance',
			'gain',
		] );
		expect( result.warnings[ 0 ]?.change ).toBeLessThan(
			-LIMITS.distanceWarning
		);
	} );

	it( 'passes on data warnings from the original file (criterion 7)', () => {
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
		const result = analyse(
			usable( glitch ),
			glitch.length,
			DEFAULT_TOLERANCES,
			'',
			NOW
		);

		expect( result.warnings ).toEqual( [
			{
				id: 'data-0',
				type: 'data',
				data: expect.objectContaining( { kind: 'elevation' } ),
			},
		] );
	} );
} );

describe( 'change', () => {
	it( 'is a fraction of the original, and 0 when the original is 0', () => {
		expect( change( 200, 190 ) ).toBeCloseTo( -0.05, 10 );
		expect( change( 0, 5 ) ).toBe( 0 );
	} );
} );

describe( 'saveBlockers (criteria 6, 7, 14)', () => {
	const text = ride( 300 );
	const analysis = analyse(
		usable( text ),
		text.length,
		DEFAULT_TOLERANCES,
		'Ride',
		NOW
	);

	it( 'allows saving a clean result', () => {
		expect( saveBlockers( analysis, options() ) ).toEqual( [] );
	} );

	it.each( [
		[
			'an out-of-range tolerance',
			{ tolerances: { lateral: 0.4, elevation: 4 } },
			'tolerance',
		],
		[
			'a too-large elevation tolerance',
			{ tolerances: { lateral: 8, elevation: 51 } },
			'tolerance',
		],
		[ 'a bad file name', { fileName: '../x.gpx' }, 'file-name' ],
		[ 'a bad track name', { trackName: 'a\u0007b' }, 'track-name' ],
		[ 'an unconfirmed replacement', { exists: true }, 'replace' ],
	] )( 'blocks %s', ( _label, overrides, blocker ) => {
		expect( saveBlockers( analysis, options( overrides ) ) ).toEqual( [
			blocker,
		] );
	} );

	it( 'allows a confirmed replacement', () => {
		expect(
			saveBlockers(
				analysis,
				options( { exists: true, replaceConfirmed: true } )
			)
		).toEqual( [] );
	} );

	it( 'blocks failed verification and unacknowledged warnings until acknowledged', () => {
		const failed = {
			...analysis,
			verification: { ...analysis.verification, ok: false },
		};
		const warned = {
			...analysis,
			warnings: [
				{
					id: 'gain',
					type: /** @type {const} */ ( 'gainChange' ),
					change: 0.2,
				},
			],
		};

		expect( saveBlockers( failed, options() ) ).toEqual( [
			'verification',
		] );
		expect( saveBlockers( warned, options() ) ).toEqual( [ 'warnings' ] );
		expect(
			saveBlockers(
				warned,
				options( { acknowledged: new Set( [ 'gain' ] ) } )
			)
		).toEqual( [] );
	} );
} );
