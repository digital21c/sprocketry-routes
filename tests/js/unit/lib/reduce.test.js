/**
 * Unit and property-based tests for lib/reduce.js (criteria 8–11 of the
 * upload release design note).
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
	DEFAULT_TOLERANCES,
	deviationScore,
	isValidTolerance,
	reduceSegment,
	reduceTrack,
	verifyReduction,
} from '../../../../plugin/assets/js/lib/reduce.js';

const METRE = 1 / 111195; // About one metre of latitude, in degrees.

/**
 * A point at metres north/east of a base position.
 *
 * @param {number}      north Metres north.
 * @param {number}      east  Metres east.
 * @param {number|null} ele   Elevation.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').TrackPoint} Point.
 */
function at( north, east, ele = null ) {
	return {
		lat: 22 + north * METRE,
		lon: 120 + ( east * METRE ) / Math.cos( ( 22 * Math.PI ) / 180 ),
		ele,
		time: null,
	};
}

/**
 * A track from segments.
 *
 * @param {import('../../../../plugin/assets/js/lib/gpx.js').TrackPoint[][]} segments Segments.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').Track} Track.
 */
function track( segments ) {
	return { name: 'T', segments, waypoints: [], emptySegments: 0 };
}

const point = fc
	.record( {
		north: fc.double( { min: -2000, max: 2000, noNaN: true } ),
		east: fc.double( { min: -2000, max: 2000, noNaN: true } ),
		ele: fc.option( fc.double( { min: -100, max: 3000, noNaN: true } ), {
			nil: null,
		} ),
	} )
	.map( ( p ) => at( p.north, p.east, p.ele ) );
const segments = fc.array( fc.array( point, { minLength: 1, maxLength: 60 } ), {
	minLength: 1,
	maxLength: 3,
} );
const tolerances = fc.record( {
	lateral: fc.double( { min: 0.5, max: 50, noNaN: true } ),
	elevation: fc.double( { min: 0.5, max: 50, noNaN: true } ),
} );

describe( 'isValidTolerance', () => {
	it.each( [
		[ 0.5, true ],
		[ 50, true ],
		[ 8, true ],
		[ 0.4, false ],
		[ 51, false ],
		[ Number.NaN, false ],
		[ Number.POSITIVE_INFINITY, false ],
	] )( 'judges %f as %s (criterion 6)', ( value, valid ) => {
		expect( isValidTolerance( value ) ).toBe( valid );
	} );
} );

describe( 'deviationScore', () => {
	it( 'measures sideways distance from the chord', () => {
		const score = deviationScore(
			at( 50, 10 ),
			at( 0, 0 ),
			at( 100, 0 ),
			DEFAULT_TOLERANCES
		);

		expect( score ).toBeCloseTo( 10 / 8, 2 );
	} );

	it( 'measures elevation difference from the interpolated profile', () => {
		const score = deviationScore(
			at( 50, 0, 20 ),
			at( 0, 0, 0 ),
			at( 100, 0, 0 ),
			DEFAULT_TOLERANCES
		);

		expect( score ).toBeCloseTo( 20 / 4, 6 );
	} );

	it( 'ignores elevation when any of the three points lacks it', () => {
		expect(
			deviationScore(
				at( 50, 0, 20 ),
				at( 0, 0, null ),
				at( 100, 0, 0 ),
				DEFAULT_TOLERANCES
			)
		).toBeCloseTo( 0, 6 );
	} );

	it( 'measures to the nearer end beyond the chord, and handles a zero-length chord', () => {
		expect(
			deviationScore(
				at( 120, 0 ),
				at( 0, 0 ),
				at( 100, 0 ),
				DEFAULT_TOLERANCES
			)
		).toBeCloseTo( 20 / 8, 2 );
		expect(
			deviationScore(
				at( 0, 16 ),
				at( 0, 0 ),
				at( 0, 0 ),
				DEFAULT_TOLERANCES
			)
		).toBeCloseTo( 2, 2 );
	} );
} );

describe( 'reduceSegment', () => {
	it( 'drops points on a straight, level line', () => {
		const line = Array.from( { length: 11 }, ( _, i ) =>
			at( i * 10, 0, 100 )
		);

		expect( reduceSegment( line, DEFAULT_TOLERANCES ) ).toEqual( [
			0, 10,
		] );
	} );

	it( 'keeps a corner and a summit', () => {
		const corner = [
			at( 0, 0 ),
			at( 50, 0 ),
			at( 100, 0 ),
			at( 100, 50 ),
			at( 100, 100 ),
		];
		const summit = [
			at( 0, 0, 0 ),
			at( 50, 0, 15 ),
			at( 100, 0, 30 ),
			at( 150, 0, 15 ),
			at( 200, 0, 0 ),
		];

		expect( reduceSegment( corner, DEFAULT_TOLERANCES ) ).toEqual( [
			0, 2, 4,
		] );
		expect( reduceSegment( summit, DEFAULT_TOLERANCES ) ).toEqual( [
			0, 2, 4,
		] );
	} );

	it( 'keeps segments of one or two points whole', () => {
		expect( reduceSegment( [ at( 0, 0 ) ], DEFAULT_TOLERANCES ) ).toEqual( [
			0,
		] );
		expect(
			reduceSegment( [ at( 0, 0 ), at( 1, 0 ) ], DEFAULT_TOLERANCES )
		).toEqual( [ 0, 1 ] );
	} );

	it( 'reduces a 200,000-point winding ride quickly, without running out of stack', () => {
		// A road winding gently every few hundred metres, with 1 m of GPS jitter.
		const ride = Array.from( { length: 200000 }, ( _, i ) =>
			at(
				i,
				60 * Math.sin( i / 150 ) + ( ( i * 7919 ) % 11 ) / 10,
				100 + 50 * Math.sin( i / 900 )
			)
		);
		const started = performance.now();
		const kept = reduceSegment( ride, DEFAULT_TOLERANCES );

		expect( performance.now() - started ).toBeLessThan( 5000 );
		expect( kept.length ).toBeGreaterThan( 100 );
		expect( kept.length ).toBeLessThan( 20000 );
	} );
} );

describe( 'reduceTrack and verifyReduction', () => {
	it( 'keeps the original point objects and the track’s other data', () => {
		const original = track( [ [ at( 0, 0 ), at( 5, 0 ), at( 10, 0 ) ] ] );
		const { track: reduced, kept } = reduceTrack(
			original,
			DEFAULT_TOLERANCES
		);

		expect( kept ).toEqual( [ [ 0, 2 ] ] );
		expect( reduced.segments[ 0 ]?.[ 1 ] ).toBe(
			original.segments[ 0 ]?.[ 2 ]
		);
		expect( reduced.name ).toBe( 'T' );
	} );

	it( 'reports a missing endpoint, a point out of tolerance and a larger result', () => {
		const original = track( [
			[ at( 0, 0 ), at( 50, 30 ), at( 100, 0 ) ],
		] );

		expect(
			verifyReduction( original, [ [ 1, 2 ] ], DEFAULT_TOLERANCES )
		).toMatchObject( { endpointsKept: false, ok: false } );
		expect(
			verifyReduction( original, [ [ 0, 2 ] ], DEFAULT_TOLERANCES )
		).toMatchObject( { withinTolerance: false, ok: false } );
		expect(
			verifyReduction( original, [ [ 0, 1, 1, 2 ] ], DEFAULT_TOLERANCES )
		).toMatchObject( { endpointsKept: false } );
		expect(
			verifyReduction( original, [], DEFAULT_TOLERANCES ).endpointsKept
		).toBe( false );
		expect(
			verifyReduction( original, [ [ 0, 1, 2 ] ], DEFAULT_TOLERANCES )
		).toEqual( {
			endpointsKept: true,
			withinTolerance: true,
			notLarger: true,
			ok: true,
		} );
	} );

	it( 'always passes its own verification (criteria 8–10)', () => {
		fc.assert(
			fc.property( segments, tolerances, ( segs, tol ) => {
				const original = track( segs );
				const { track: reduced, kept } = reduceTrack( original, tol );

				expect( verifyReduction( original, kept, tol ).ok ).toBe(
					true
				);
				reduced.segments.forEach( ( segment, s ) => {
					const source = segs[ s ] ?? [];

					expect( segment[ 0 ] ).toBe( source[ 0 ] );
					expect( segment[ segment.length - 1 ] ).toBe(
						source[ source.length - 1 ]
					);
					expect(
						segment.every( ( p ) => source.includes( p ) )
					).toBe( true );
				} );
			} )
		);
	} );

	it( 'changes nothing when run on its own result (criterion 11)', () => {
		fc.assert(
			fc.property( segments, tolerances, ( segs, tol ) => {
				const once = reduceTrack( track( segs ), tol ).track;
				const twice = reduceTrack( once, tol ).track;

				expect( twice.segments ).toEqual( once.segments );
			} )
		);
	} );
} );
