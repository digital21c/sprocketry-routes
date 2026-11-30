/**
 * Unit and property-based tests for lib/profile.js.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { distanceMeters } from '../../../../plugin/assets/js/lib/geo.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';

/**
 * Builds a track from segments.
 *
 * @param {import('../../../../plugin/assets/js/lib/gpx.js').TrackPoint[][]} segments Segments.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').Track} Track.
 */
function track( segments ) {
	return { name: '', segments, waypoints: [], emptySegments: 0 };
}

/**
 * A point due north of the start by the given number of metres.
 *
 * @param {number}      metres Distance north.
 * @param {number|null} ele    Elevation.
 * @param {number|null} time   Time in ms.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').TrackPoint} Point.
 */
function north( metres, ele = null, time = null ) {
	return {
		lat: ( metres / 6371008.8 ) * ( 180 / Math.PI ),
		lon: 0,
		ele,
		time,
	};
}

const point = fc.record( {
	lat: fc.double( { min: -60, max: 60, noNaN: true } ),
	lon: fc.double( { min: -170, max: 170, noNaN: true } ),
	ele: fc.option( fc.double( { min: -400, max: 8800, noNaN: true } ), {
		nil: null,
	} ),
	time: fc.constant( null ),
} );
const segments = fc.array( fc.array( point, { minLength: 1, maxLength: 30 } ), {
	minLength: 1,
	maxLength: 4,
} );

describe( 'buildProfile', () => {
	it( 'accumulates distance along each point', () => {
		const profile = buildProfile(
			track( [ [ north( 0 ), north( 100 ), north( 300 ) ] ] )
		);

		expect(
			profile.points.map( ( p ) => Math.round( p.distance ) )
		).toEqual( [ 0, 100, 300 ] );
		expect( profile.totals.distance ).toBeCloseTo( 300, 6 );
	} );

	it( 'does not count the gap between segments (decision Q4)', () => {
		const profile = buildProfile(
			track( [
				[ north( 0 ), north( 100 ) ],
				[ north( 50000 ), north( 50200 ) ],
			] )
		);

		expect( profile.totals.distance ).toBeCloseTo( 300, 6 );
		expect( profile.points.map( ( p ) => p.segment ) ).toEqual( [
			0, 0, 1, 1,
		] );
		expect( profile.points[ 2 ]?.distance ).toBeCloseTo( 100, 6 );
	} );

	it( 'sums every rise and fall without smoothing (decision Q3)', () => {
		const profile = buildProfile(
			track( [
				[
					north( 0, 10 ),
					north( 10, 12 ),
					north( 20, 11 ),
					north( 30, 15 ),
					north( 40, 9 ),
				],
			] )
		);

		expect( profile.totals.gain ).toBe( 6 );
		expect( profile.totals.loss ).toBe( 7 );
		expect( profile.totals.minElevation ).toBe( 9 );
		expect( profile.totals.maxElevation ).toBe( 15 );
		expect( profile.totals.hasElevation ).toBe( true );
	} );

	it( 'compares with the last point that had an elevation', () => {
		const profile = buildProfile(
			track( [ [ north( 0, 10 ), north( 10, null ), north( 20, 30 ) ] ] )
		);

		expect( profile.totals.gain ).toBe( 20 );
	} );

	it( 'does not count climbs across a gap between segments', () => {
		const profile = buildProfile(
			track( [
				[ north( 0, 10 ), north( 10, 10 ) ],
				[ north( 9000, 500 ), north( 9010, 500 ) ],
			] )
		);

		expect( profile.totals.gain ).toBe( 0 );
		expect( profile.totals.loss ).toBe( 0 );
	} );

	it( 'reports no elevation data when fewer than two points have it', () => {
		const none = buildProfile( track( [ [ north( 0 ), north( 10 ) ] ] ) );
		const one = buildProfile( track( [ [ north( 0, 5 ), north( 10 ) ] ] ) );

		expect( none.totals ).toMatchObject( {
			hasElevation: false,
			minElevation: null,
			maxElevation: null,
		} );
		expect( one.totals ).toMatchObject( {
			hasElevation: false,
			minElevation: 5,
			maxElevation: 5,
		} );
	} );

	it( 'measures duration from the first to the last valid timestamp', () => {
		const profile = buildProfile(
			track( [
				[
					north( 0, null, null ),
					north( 10, null, 1000 ),
					north( 20, null, null ),
					north( 30, null, 61000 ),
				],
			] )
		);

		expect( profile.totals.duration ).toBe( 60000 );
	} );

	it.each( [
		[ 'no timestamps', [ null, null ] ],
		[ 'one timestamp', [ 5000, null ] ],
		[ 'no time passes', [ 5000, 5000 ] ],
		[ 'time runs backwards', [ 9000, 5000 ] ],
	] )( 'has no duration with %s', ( _label, times ) => {
		const profile = buildProfile(
			track( [ times.map( ( time, i ) => north( i * 10, null, time ) ) ] )
		);

		expect( profile.totals.duration ).toBeNull();
	} );

	it( 'distance never decreases and totals the segment distances (criterion 29)', () => {
		fc.assert(
			fc.property( segments, ( segs ) => {
				const profile = buildProfile( track( segs ) );
				let expected = 0;

				for ( const seg of segs ) {
					seg.forEach( ( p, i ) => {
						const previous = seg[ i - 1 ];
						expected += previous
							? distanceMeters( previous, p )
							: 0;
					} );
				}

				profile.points.forEach( ( p, i ) => {
					expect( p.distance ).toBeGreaterThanOrEqual(
						profile.points[ i - 1 ]?.distance ?? 0
					);
				} );
				expect( profile.totals.distance ).toBeCloseTo( expected, 3 );
			} )
		);
	} );

	it( 'gain minus loss equals each segment’s last minus first elevation (criterion 30)', () => {
		fc.assert(
			fc.property( segments, ( segs ) => {
				const profile = buildProfile( track( segs ) );
				let expected = 0;

				for ( const seg of segs ) {
					const elevations = seg
						.map( ( p ) => p.ele )
						.filter( ( ele ) => ele !== null );
					const first = elevations[ 0 ];
					const last = elevations[ elevations.length - 1 ];

					expected +=
						first !== undefined && last !== undefined
							? last - first
							: 0;
				}

				expect( profile.totals.gain - profile.totals.loss ).toBeCloseTo(
					expected,
					6
				);
				expect( profile.totals.gain ).toBeGreaterThanOrEqual( 0 );
				expect( profile.totals.loss ).toBeGreaterThanOrEqual( 0 );
			} )
		);
	} );
} );
