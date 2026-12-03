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

	it( 'ignores elevation when the point itself has none', () => {
		expect(
			deviationScore(
				at( 50, 0, null ),
				at( 0, 0, 0 ),
				at( 100, 0, 500 ),
				DEFAULT_TOLERANCES
			)
		).toBeCloseTo( 0, 6 );
	} );

	// Review finding CR-01: the elevation of such a point cannot be
	// interpolated from the chord, so dropping it would lose it.
	it( 'never drops a point with an elevation when a chord end has none', () => {
		expect(
			deviationScore(
				at( 50, 0, 20 ),
				at( 0, 0, null ),
				at( 100, 0, 0 ),
				DEFAULT_TOLERANCES
			)
		).toBe( Infinity );
		expect(
			deviationScore(
				at( 50, 0, 20 ),
				at( 0, 0, 0 ),
				at( 100, 0, null ),
				DEFAULT_TOLERANCES
			)
		).toBe( Infinity );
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

	// Review finding CR-01: a 5 km road over a 120 m hill whose first point
	// has no elevation used to reduce to its two ends, losing the hill, while
	// the verification still passed.
	it( 'keeps the profile when the first point has no elevation', () => {
		const points = Array.from( { length: 501 }, ( _, i ) =>
			at(
				i * 10,
				0,
				i === 0 ? null : 120 * Math.sin( ( Math.PI * i ) / 500 )
			)
		);
		const original = track( [ points ] );
		const { track: reduced, kept } = reduceTrack(
			original,
			DEFAULT_TOLERANCES
		);
		const highest = Math.max(
			...( reduced.segments[ 0 ] ?? [] ).map( ( p ) => p.ele ?? 0 )
		);

		expect( highest ).toBeGreaterThan( 116 );
		expect( verifyReduction( original, kept, DEFAULT_TOLERANCES ).ok ).toBe(
			true
		);
	} );

	it( 'fails the verification when a removed point’s elevation has no chord to follow', () => {
		const original = track( [
			[ at( 0, 0, null ), at( 50, 0, 80 ), at( 100, 0, 0 ) ],
		] );

		expect(
			verifyReduction( original, [ [ 0, 2 ] ], DEFAULT_TOLERANCES )
				.withinTolerance
		).toBe( false );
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

	// Code review CR-16: the tolerances are checked here with a measure of
	// the test's own (great-circle cross-track distance), not with the
	// deviationScore that both reduceSegment and verifyReduction use, so a
	// fault shared by those two is still caught.
	it( 'keeps every removed point within the tolerances, measured independently', () => {
		const R = 6371008.8;
		const rad = ( /** @type {number} */ d ) => ( d * Math.PI ) / 180;
		/**
		 * Great-circle distance in metres and initial bearing in radians.
		 *
		 * @param {{lat: number, lon: number}} p From.
		 * @param {{lat: number, lon: number}} q To.
		 * @return {{d: number, bearing: number}} Distance and bearing.
		 */
		const leg = ( p, q ) => {
			const dLat = rad( q.lat - p.lat );
			const dLon = rad( q.lon - p.lon );
			const h =
				Math.sin( dLat / 2 ) ** 2 +
				Math.cos( rad( p.lat ) ) *
					Math.cos( rad( q.lat ) ) *
					Math.sin( dLon / 2 ) ** 2;
			const d = 2 * R * Math.asin( Math.min( 1, Math.sqrt( h ) ) );
			const bearing = Math.atan2(
				Math.sin( dLon ) * Math.cos( rad( q.lat ) ),
				Math.cos( rad( p.lat ) ) * Math.sin( rad( q.lat ) ) -
					Math.sin( rad( p.lat ) ) *
						Math.cos( rad( q.lat ) ) *
						Math.cos( dLon )
			);

			return { d, bearing };
		};

		fc.assert(
			fc.property( segments, tolerances, ( segs, tol ) => {
				const { kept } = reduceTrack( track( segs ), tol );
				/** @type {string[]} */
				const problems = [];

				segs.forEach( ( segment, s ) => {
					const indexes = kept[ s ] ?? [];

					for ( let i = 1; i < indexes.length; i++ ) {
						const a = segment[ indexes[ i - 1 ] ?? 0 ];
						const b = segment[ indexes[ i ] ?? 0 ];

						for (
							let j = ( indexes[ i - 1 ] ?? 0 ) + 1;
							j < ( indexes[ i ] ?? 0 );
							j++
						) {
							const p = segment[ j ];

							if ( ! a || ! b || ! p ) {
								continue;
							}

							const ab = leg( a, b );
							const ap = leg( a, p );
							// Along-track and cross-track distance from the great-circle
							// distance and the difference in bearing. Over a few kilometres the
							// sphere's curvature changes these by far less than the slack.
							const turn = ap.bearing - ab.bearing;
							const along = ap.d * Math.cos( turn );
							const cross = ap.d * Math.sin( turn );
							const bp = leg( b, p ).d;
							const within = along >= 0 && along <= ab.d;
							const sideways = within
								? Math.abs( cross )
								: Math.min( ap.d, bp );
							let t = ap.d <= bp ? 0 : 1;

							if ( within && ab.d > 0 ) {
								t = along / ab.d;
							}
							// Slack covers the flat projection the code uses (millimetres here).
							const slack = ( /** @type {number} */ value ) =>
								value * 1.001 + 0.01;
							const line =
								a.ele === null || b.ele === null
									? null
									: a.ele + t * ( b.ele - a.ele );

							if ( sideways > slack( tol.lateral ) ) {
								problems.push(
									`point ${ j } is ${ sideways } m aside`
								);
							}

							// Points under a millimetre apart are one place: the
							// profile steps there, and either end keeps the step.
							if (
								p.ele !== null &&
								ab.d >= 0.001 &&
								( line === null ||
									Math.abs( p.ele - line ) >
										slack( tol.elevation ) )
							) {
								problems.push(
									`point ${ j } elevation ${ p.ele } vs ${ line }`
								);
							}
						}
					}
				} );

				expect( problems ).toEqual( [] );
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
