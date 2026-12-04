/**
 * Tests for the Trip overview's pure logic (docs/features/trip-overview.md).
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';
import {
	sharedTrack,
	OVERVIEW_POINTS,
	RIDE_COLOURS,
	analyseRide,
	colourSlot,
	thinSegments,
	tripEnds,
	tripTotals,
} from '../../../../plugin/assets/js/lib/trip.js';
import { gpxTrack } from '../../helpers/gpx.js';

/**
 * A straight ride north from a latitude, one point every 0.01°.
 *
 * @param {number}                     from      Starting latitude.
 * @param {number}                     count     Number of points.
 * @param {(i: number) => number|null} elevation Elevation of point i, or null.
 * @return {import('../../../../plugin/assets/js/lib/gpx.js').Track} The track.
 */
function ride( from, count, elevation = ( i ) => 10 + i ) {
	return parseGpx(
		gpxTrack( [
			Array.from( { length: count }, ( _value, i ) => ( {
				lat: from + i * 0.01,
				lon: 120,
				ele: elevation( i ),
			} ) ),
		] )
	);
}

describe( 'analyseRide', () => {
	it( 'works out the profile, gradients and bands of a ride with elevations', () => {
		const analysis = analyseRide( ride( 22, 5 ) );

		expect( analysis.profile.points ).toHaveLength( 5 );
		expect( analysis.profile.totals.gain ).toBe( 4 );
		expect( analysis.gradients?.perPoint ).toHaveLength( 5 );
		expect( analysis.bands ).not.toBeNull();
	} );

	it( 'has no gradients or bands without elevations', () => {
		const analysis = analyseRide( ride( 22, 5, () => null ) );

		expect( analysis.gradients ).toBeNull();
		expect( analysis.bands ).toBeNull();
	} );
} );

describe( 'colourSlot (criterion 1)', () => {
	it( 'gives eight colours, repeating, like the server', () => {
		expect( RIDE_COLOURS ).toBe( 8 );
		expect( [ 0, 1, 7, 8, 9, 15, 16 ].map( colourSlot ) ).toEqual( [
			1, 2, 8, 1, 2, 8, 1,
		] );
	} );
} );

describe( 'thinSegments (design note, section 4)', () => {
	/**
	 * Points with distinct latitudes.
	 *
	 * @param {number} count Number of points.
	 * @param {number} from  First latitude.
	 * @return {import('../../../../plugin/assets/js/lib/gpx.js').TrackPoint[]} Points.
	 */
	const points = ( count, from = 0 ) =>
		Array.from( { length: count }, ( _value, i ) => ( {
			lat: from + i,
			lon: 0,
			ele: null,
			time: null,
		} ) );

	it( 'keeps short rides whole, dropping segments under two points', () => {
		const segments = [ points( 3 ), points( 1 ), points( 2 ) ];

		expect( thinSegments( segments, 10 ) ).toEqual( [
			segments[ 0 ],
			segments[ 2 ],
		] );
	} );

	it( 'thins long rides to at most the limit, keeping every segment end', () => {
		const segments = [ points( 3000 ), points( 1000, 5000 ) ];
		const thinned = thinSegments( segments, OVERVIEW_POINTS );
		const kept = thinned.reduce(
			( sum, segment ) => sum + segment.length,
			0
		);

		expect( OVERVIEW_POINTS ).toBe( 2000 );
		expect( kept ).toBeLessThanOrEqual( OVERVIEW_POINTS );
		expect( thinned[ 0 ] ).toHaveLength( 1500 );
		expect( thinned[ 1 ] ).toHaveLength( 500 );
		expect( thinned[ 0 ]?.[ 0 ] ).toBe( segments[ 0 ]?.[ 0 ] );
		expect( thinned[ 0 ]?.[ 1499 ] ).toBe( segments[ 0 ]?.[ 2999 ] );
		expect( thinned[ 1 ]?.[ 499 ] ).toBe( segments[ 1 ]?.[ 999 ] );
	} );

	it( 'keeps two points of a tiny segment beside a huge one', () => {
		const thinned = thinSegments( [ points( 10000 ), points( 3 ) ], 100 );

		expect( thinned[ 1 ] ).toHaveLength( 2 );
	} );

	it( 'always keeps each segment’s ends, in order, within the limit plus two per segment', () => {
		expect( () =>
			fc.assert(
				fc.property(
					fc.array( fc.integer( { min: 0, max: 500 } ), {
						minLength: 1,
						maxLength: 5,
					} ),
					fc.integer( { min: 4, max: 300 } ),
					( lengths, max ) => {
						const segments = lengths.map( ( length ) =>
							points( length )
						);
						const drawn = segments.filter( ( s ) => s.length >= 2 );
						const thinned = thinSegments( segments, max );
						const kept = thinned.reduce(
							( sum, segment ) => sum + segment.length,
							0
						);

						return (
							thinned.length === drawn.length &&
							kept <= Math.max( max, 0 ) + 2 * drawn.length &&
							thinned.every(
								( segment, i ) =>
									segment[ 0 ] === drawn[ i ]?.[ 0 ] &&
									segment[ segment.length - 1 ] ===
										drawn[ i ]?.[ drawn[ i ].length - 1 ] &&
									segment.every(
										( point, j ) =>
											j === 0 ||
											point.lat >
												/** @type {{lat: number}} */ (
													segment[ j - 1 ]
												).lat
									)
							)
						);
					}
				)
			)
		).not.toThrow();
	} );
} );

describe( 'tripTotals (criterion 3)', () => {
	it( 'adds up the rides that could be read', () => {
		const first = buildProfile( ride( 22, 5 ) );
		const second = buildProfile( ride( 23, 3 ) );
		const totals = tripTotals( [ first, null, second ] );

		expect( totals.rides ).toBe( 2 );
		expect( totals.distance ).toBeCloseTo(
			first.totals.distance + second.totals.distance,
			6
		);
		expect( totals.gain ).toBe( 6 );
		expect( totals.hasElevation ).toBe( true );
	} );

	it( 'counts no climbing for rides without elevations', () => {
		const flat = buildProfile( ride( 22, 5, () => null ) );

		expect( tripTotals( [ flat ] ) ).toEqual( {
			rides: 1,
			distance: flat.totals.distance,
			gain: 0,
			hasElevation: false,
		} );
		expect( tripTotals( [ null ] ) ).toEqual( {
			rides: 0,
			distance: 0,
			gain: 0,
			hasElevation: false,
		} );
	} );
} );

describe( 'tripEnds', () => {
	it( 'starts at the first readable ride and finishes at the last', () => {
		const first = buildProfile( ride( 22, 5 ) );
		const last = buildProfile( ride( 23, 3 ) );

		expect( tripEnds( [ null, first, null, last, null ] ) ).toEqual( {
			start: { lat: 22, lon: 120 },
			finish: { lat: 23.02, lon: 120 },
		} );
	} );

	it( 'has no ends when no ride could be read', () => {
		expect( tripEnds( [ null ] ) ).toBeNull();
		expect( tripEnds( [] ) ).toBeNull();
	} );
} );

// Security review SR-30: an overview keeps each point once, not twice.
describe( 'sharedTrack', () => {
	it( 'rebuilds the segments from the profile points, keeping everything else', () => {
		const track = parseGpx(
			gpxTrack(
				[
					[
						{ lat: 1, lon: 1, ele: 5 },
						{ lat: 1.001, lon: 1, ele: 6 },
					],
					[
						{ lat: 1.002, lon: 1 },
						{ lat: 1.003, lon: 1, ele: 7 },
						{ lat: 1.004, lon: 1 },
					],
				],
				'<wpt lat="1" lon="1"><name>Cafe</name></wpt>'
			)
		);
		const profile = buildProfile( track );
		const shared = sharedTrack( track, profile );

		expect( shared.segments.map( ( segment ) => segment.length ) ).toEqual(
			[ 2, 3 ]
		);
		expect( shared.segments.flat() ).toEqual(
			track.segments
				.flat()
				.map( ( point ) => expect.objectContaining( point ) )
		);
		// The very same objects as the profile's, so nothing is copied.
		expect(
			shared.segments
				.flat()
				.every( ( point, index ) => point === profile.points[ index ] )
		).toBe( true );
		expect( shared.waypoints ).toBe( track.waypoints );
		expect( shared.name ).toBe( track.name );
		expect( shared.emptySegments ).toBe( track.emptySegments );
	} );
} );
