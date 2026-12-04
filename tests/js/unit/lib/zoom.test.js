/**
 * Unit and property-based tests for lib/zoom.js (drag to zoom design note,
 * docs/features/drag-to-zoom.md).
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';
import {
	CLICK_PIXELS,
	MIN_SECTION_METRES,
	MIN_ZOOM_ROUTE_METRES,
	canZoom,
	canZoomIn,
	drawRange,
	fitSection,
	innerRange,
	sectionElevations,
	sectionFigures,
	sectionPieces,
	pieceLine,
	viewOf,
	zoomIn,
	zoomOut,
} from '../../../../plugin/assets/js/lib/zoom.js';

/** @typedef {import('../../../../plugin/assets/js/lib/profile.js').ProfilePoint} ProfilePoint */

/**
 * Points along a line north at the given distances, all in one segment unless
 * segment numbers are given.
 *
 * @param {number[]}           distances  Distance of each point, in metres.
 * @param {Array<number|null>} [eles]     Elevation of each point.
 * @param {number[]}           [segments] Segment of each point.
 * @return {ProfilePoint[]} Points.
 */
function points( distances, eles = [], segments = [] ) {
	return distances.map( ( distance, index ) => ( {
		lat: distance / 111000,
		lon: 0,
		ele: eles[ index ] === undefined ? 0 : ( eles[ index ] ?? null ),
		time: null,
		distance,
		segment: segments[ index ] ?? 0,
	} ) );
}

describe( 'limits', () => {
	it( 'are the approved thresholds', () => {
		expect( MIN_SECTION_METRES ).toBe( 500 );
		expect( MIN_ZOOM_ROUTE_METRES ).toBe( 1000 );
		expect( CLICK_PIXELS ).toBe( 10 );
	} );

	it.each( [
		[ 999.9, false ],
		[ 1000, true ],
		[ 43200, true ],
		[ 0, false ],
		[ Number.NaN, false ],
		[ Number.POSITIVE_INFINITY, false ],
	] )( 'a %d m route can zoom: %s (criterion 4)', ( total, expected ) => {
		expect( canZoom( total ) ).toBe( expected );
	} );
} );

describe( 'fitSection', () => {
	it( 'orders the ends and keeps a section inside the route', () => {
		expect( fitSection( 25500, 12000, 43200 ) ).toEqual( {
			from: 12000,
			to: 25500,
		} );
	} );

	it( 'stops a drag past the ends at the route ends (criterion 2)', () => {
		expect( fitSection( -300, 5000, 10000 ) ).toEqual( {
			from: 0,
			to: 5000,
		} );
		expect( fitSection( 6000, 99999, 10000 ) ).toEqual( {
			from: 6000,
			to: 10000,
		} );
	} );

	it( 'widens a short section to 500 m around its middle (criterion 4)', () => {
		expect( fitSection( 5000, 5100, 10000 ) ).toEqual( {
			from: 4800,
			to: 5300,
		} );
	} );

	it( 'keeps a widened section inside the route', () => {
		expect( fitSection( 0, 100, 10000 ) ).toEqual( { from: 0, to: 500 } );
		expect( fitSection( 9950, 10000, 10000 ) ).toEqual( {
			from: 9500,
			to: 10000,
		} );
	} );

	it( 'gives null for the whole route, a route too short to zoom, or bad input', () => {
		expect( fitSection( 0, 10000, 10000 ) ).toBeNull();
		expect( fitSection( -1, 20000, 10000 ) ).toBeNull();
		expect( fitSection( 100, 300, 900 ) ).toBeNull();
		expect( fitSection( Number.NaN, 300, 10000 ) ).toBeNull();
		expect( fitSection( 100, Number.POSITIVE_INFINITY, 10000 ) ).toBeNull();
	} );

	it( 'always gives a section of at least 500 m inside the route', () => {
		// fast-check throws, naming the counterexample, if the property fails.
		expect( () =>
			fc.assert(
				fc.property(
					fc.double( { min: -5000, max: 50000, noNaN: true } ),
					fc.double( { min: -5000, max: 50000, noNaN: true } ),
					fc.double( { min: 1000, max: 50000, noNaN: true } ),
					( a, b, total ) => {
						const section = fitSection( a, b, total );

						// Null (the whole route) is always acceptable.
						return (
							section === null ||
							( section.from >= 0 &&
								section.to <= total &&
								section.to - section.from >=
									MIN_SECTION_METRES - 1e-6 &&
								( section.from > 0 || section.to < total ) )
						);
					}
				)
			)
		).not.toThrow();
	} );
} );

describe( 'viewOf', () => {
	it( 'is the section, or the whole route without one', () => {
		expect( viewOf( null, 8000 ) ).toEqual( { from: 0, to: 8000 } );
		expect( viewOf( { from: 1, to: 2 }, 8000 ) ).toEqual( {
			from: 1,
			to: 2,
		} );
	} );
} );

describe( 'zoomIn (criterion 3)', () => {
	it( 'halves the whole route around the middle when there is no marker', () => {
		expect( zoomIn( null, null, 10000 ) ).toEqual( {
			from: 2500,
			to: 7500,
		} );
	} );

	it( 'halves the stretch around the marker, which stays in place on screen', () => {
		// The marker at 4 km is 40 % of the way across before and after.
		expect( zoomIn( null, 4000, 10000 ) ).toEqual( {
			from: 2000,
			to: 7000,
		} );
		expect( zoomIn( { from: 2000, to: 7000 }, 3000, 10000 ) ).toEqual( {
			from: 2500,
			to: 5000,
		} );
	} );

	it( 'stops at 500 m (criterion 4)', () => {
		expect( zoomIn( { from: 4000, to: 4800 }, 4400, 10000 ) ).toEqual( {
			from: 4150,
			to: 4650,
		} );
		expect( canZoomIn( { from: 4150, to: 4650 }, 10000 ) ).toBe( false );
		expect( canZoomIn( { from: 4000, to: 4800 }, 10000 ) ).toBe( true );
		expect( canZoomIn( null, 10000 ) ).toBe( true );
		expect( canZoomIn( null, 900 ) ).toBe( false );
	} );

	it( 'treats a marker outside the view as the middle', () => {
		expect( zoomIn( { from: 2000, to: 6000 }, 9000, 10000 ) ).toEqual( {
			from: 3000,
			to: 5000,
		} );
	} );

	it( 'gives null on a route too short to zoom', () => {
		expect( zoomIn( null, null, 800 ) ).toBeNull();
	} );
} );

describe( 'zoomOut (criterion 3)', () => {
	it( 'doubles the stretch around its middle', () => {
		expect( zoomOut( { from: 4000, to: 5000 }, 10000 ) ).toEqual( {
			from: 3500,
			to: 5500,
		} );
	} );

	it( 'keeps the doubled stretch inside the route', () => {
		expect( zoomOut( { from: 0, to: 2000 }, 10000 ) ).toEqual( {
			from: 0,
			to: 4000,
		} );
		expect( zoomOut( { from: 9000, to: 10000 }, 10000 ) ).toEqual( {
			from: 8000,
			to: 10000,
		} );
	} );

	it( 'reaches the whole route (null)', () => {
		expect( zoomOut( { from: 2500, to: 7500 }, 10000 ) ).toBeNull();
		expect( zoomOut( { from: 1000, to: 7000 }, 10000 ) ).toBeNull();
		expect( zoomOut( null, 10000 ) ).toBeNull();
	} );
} );

describe( 'innerRange and drawRange', () => {
	const distances = [ 0, 100, 200, 300, 400, 500 ];

	it( 'finds the points inside a section', () => {
		expect( innerRange( distances, { from: 150, to: 400 } ) ).toEqual( {
			first: 2,
			last: 4,
		} );
		expect( innerRange( distances, { from: 100, to: 100 } ) ).toEqual( {
			first: 1,
			last: 1,
		} );
	} );

	it( 'gives null when no point is inside', () => {
		expect( innerRange( distances, { from: 120, to: 180 } ) ).toBeNull();
	} );

	it( 'adds one neighbour each side for drawing up to the edges', () => {
		expect( drawRange( distances, { from: 150, to: 350 } ) ).toEqual( {
			start: 1,
			end: 4,
		} );
		expect( drawRange( distances, { from: 120, to: 180 } ) ).toEqual( {
			start: 1,
			end: 2,
		} );
		expect( drawRange( distances, { from: 0, to: 500 } ) ).toEqual( {
			start: 0,
			end: 5,
		} );
	} );
} );

describe( 'sectionFigures (criterion 9)', () => {
	const route = points(
		[ 0, 1000, 2000, 3000, 4000 ],
		[ 100, 200, 150, 150, 300 ]
	);

	it( 'gives the section length, climbing and descent', () => {
		expect( sectionFigures( route, { from: 0, to: 2000 } ) ).toEqual( {
			distance: 2000,
			gain: 100,
			loss: 50,
		} );
	} );

	it( 'counts part of a rise or fall cut by the section edges', () => {
		const figures = sectionFigures( route, { from: 500, to: 3500 } );

		expect( figures.distance ).toBe( 3000 );
		expect( figures.gain ).toBeCloseTo( 50 + 75, 9 );
		expect( figures.loss ).toBeCloseTo( 50, 9 );
	} );

	it( 'skips points without elevation and the jumps between segments', () => {
		const gappy = points(
			[ 0, 1000, 2000, 2000, 3000 ],
			[ 0, null, 100, 500, 400 ],
			[ 0, 0, 0, 1, 1 ]
		);

		// 0 → 100 over 2 km in segment 0; 500 → 400 in segment 1; no jump from 100 to 500.
		expect( sectionFigures( gappy, { from: 0, to: 3000 } ) ).toEqual( {
			distance: 3000,
			gain: 100,
			loss: 100,
		} );
	} );

	it( 'counts a rise with no length once, in the section where it starts', () => {
		const step = points( [ 0, 1000, 1000, 2000 ], [ 0, 0, 30, 30 ] );

		expect( sectionFigures( step, { from: 0, to: 1000 } ).gain ).toBe( 0 );
		expect( sectionFigures( step, { from: 1000, to: 2000 } ).gain ).toBe(
			30
		);

		const atEnd = points( [ 0, 1000, 1000 ], [ 0, 0, 30 ] );

		expect( sectionFigures( atEnd, { from: 500, to: 1000 } ).gain ).toBe(
			30
		);
	} );

	it( 'adds up to the route totals across consecutive sections', () => {
		fc.assert(
			fc.property(
				fc.array(
					fc.record( {
						step: fc.double( { min: 0, max: 400, noNaN: true } ),
						ele: fc.option(
							fc.double( { min: -100, max: 3000, noNaN: true } )
						),
						split: fc.boolean(),
					} ),
					{ minLength: 2, maxLength: 60 }
				),
				fc.array( fc.double( { min: 0, max: 1, noNaN: true } ), {
					maxLength: 4,
				} ),
				( steps, cuts ) => {
					/** @type {Array<Array<{lat: number, lon: number, ele: number|null, time: null}>>} */
					const segments = [ [] ];
					let lat = 0;

					for ( const { step, ele, split } of steps ) {
						if ( split && ( segments.at( -1 )?.length ?? 0 ) > 0 ) {
							segments.push( [] );
						}

						lat += ( step / 6371008.8 ) * ( 180 / Math.PI );
						segments
							.at( -1 )
							?.push( { lat, lon: 0, ele, time: null } );
					}

					const profile = buildProfile( {
						name: '',
						segments,
						waypoints: [],
						emptySegments: 0,
					} );
					const total = profile.totals.distance;

					// A route of no length has no sections to add up.
					fc.pre( total > 0 );

					const edges = [
						0,
						...cuts
							.map( ( cut ) => cut * total )
							.sort( ( a, b ) => a - b ),
						total,
					];
					let gain = 0;
					let loss = 0;

					for ( let i = 1; i < edges.length; i++ ) {
						const figures = sectionFigures( profile.points, {
							from: edges[ i - 1 ] ?? 0,
							to: edges[ i ] ?? 0,
						} );

						gain += figures.gain;
						loss += figures.loss;
					}

					expect( gain ).toBeCloseTo( profile.totals.gain, 6 );
					expect( loss ).toBeCloseTo( profile.totals.loss, 6 );
				}
			)
		);
	} );
} );

describe( 'sectionElevations', () => {
	const route = points(
		[ 0, 1000, 2000, 3000, 4000 ],
		[ 100, 300, 200, 50, 400 ]
	);

	it( 'covers the points inside and the heights at the edges', () => {
		// 500 m is half-way up from 100 to 300; 2500 m half-way down from 200 to 50.
		expect( sectionElevations( route, { from: 500, to: 2500 } ) ).toEqual( {
			min: 125,
			max: 300,
		} );
	} );

	it( "uses a point's own height when an edge falls on it", () => {
		expect( sectionElevations( route, { from: 1000, to: 1000 } ) ).toEqual(
			{ min: 300, max: 300 }
		);
	} );

	it( 'works for a ride with 200,000 points (SR-09)', () => {
		const count = 200000;
		const big = points(
			Array.from( { length: count }, ( _, i ) => i * 10 ),
			Array.from( { length: count }, ( _, i ) => i % 1000 )
		);

		expect(
			sectionElevations( big, { from: 0, to: ( count - 1 ) * 10 } )
		).toEqual( { min: 0, max: 999 } );
	} );

	it( 'works for a section between two points', () => {
		expect( sectionElevations( route, { from: 1200, to: 1800 } ) ).toEqual(
			{ min: 220, max: 280 }
		);
	} );

	it( 'leaves out edges it cannot work out, and gives null without elevations', () => {
		const gappy = points(
			[ 0, 1000, 2000, 3000 ],
			[ null, 300, 200, null ]
		);

		expect( sectionElevations( gappy, { from: 500, to: 2500 } ) ).toEqual( {
			min: 200,
			max: 300,
		} );
		expect(
			sectionElevations( points( [ 0, 1000 ], [ null, null ] ), {
				from: 0,
				to: 1000,
			} )
		).toBeNull();
	} );

	it( 'does not interpolate across a jump between segments', () => {
		const split = points(
			[ 0, 1000, 1000, 2000 ],
			[ 0, 100, 900, 1000 ],
			[ 0, 0, 1, 1 ]
		);

		expect( sectionElevations( split, { from: 500, to: 1500 } ) ).toEqual( {
			min: 50,
			max: 950,
		} );
	} );
} );

// Security review SR-41: a piece's line, moved out of the Leaflet glue.
describe( 'pieceLine', () => {
	const route = points( [ 0, 1000, 2000, 3000 ] );
	const [ piece ] = sectionPieces( route, { from: 500, to: 2500 } );
	const lats = ( /** @type {Array<{lat: number}>} */ line ) =>
		line.map( ( at ) => Math.round( at.lat * 111000 ) );

	it( 'adds the exact start and end only where asked', () => {
		if ( ! piece ) {
			throw new Error( 'no piece' );
		}

		expect(
			lats( pieceLine( route, piece, [ 1, 2 ], true, true ) )
		).toEqual( [ 500, 1000, 2000, 2500 ] );
		expect( lats( pieceLine( route, piece, [ 1 ], true, false ) ) ).toEqual(
			[ 500, 1000 ]
		);
		expect( lats( pieceLine( route, piece, [ 2 ], false, true ) ) ).toEqual(
			[ 2000, 2500 ]
		);
		expect( pieceLine( route, piece, [], false, false ) ).toEqual( [] );
	} );
} );

describe( 'sectionPieces', () => {
	it( 'gives the points inside with exact start and end positions', () => {
		const route = points( [ 0, 1000, 2000, 3000 ] );
		const [ piece, ...rest ] = sectionPieces( route, {
			from: 500,
			to: 2500,
		} );

		expect( rest ).toEqual( [] );
		expect( piece?.indices ).toEqual( [ 1, 2 ] );
		expect( piece?.start.lat ).toBeCloseTo( 500 / 111000, 12 );
		expect( piece?.end.lat ).toBeCloseTo( 2500 / 111000, 12 );
		expect( piece?.start.lon ).toBe( 0 );
	} );

	it( 'gives one piece per segment, without the jump between them', () => {
		const route = points( [ 0, 1000, 1000, 2000 ], [], [ 0, 0, 1, 1 ] );
		const pieces = sectionPieces( route, { from: 500, to: 1500 } );

		expect( pieces.map( ( piece ) => piece.indices ) ).toEqual( [
			[ 1 ],
			[ 2 ],
		] );
		expect( pieces[ 0 ]?.end.lat ).toBeCloseTo( 1000 / 111000, 12 );
		expect( pieces[ 1 ]?.start.lat ).toBeCloseTo( 1000 / 111000, 12 );
	} );

	it( 'works for a section between two points', () => {
		const pieces = sectionPieces( points( [ 0, 1000 ] ), {
			from: 200,
			to: 700,
		} );

		expect( pieces ).toHaveLength( 1 );
		expect( pieces[ 0 ]?.indices ).toEqual( [] );
		expect( pieces[ 0 ]?.start.lat ).toBeCloseTo( 200 / 111000, 12 );
		expect( pieces[ 0 ]?.end.lat ).toBeCloseTo( 700 / 111000, 12 );
	} );

	it( 'handles a segment of a single point', () => {
		const pieces = sectionPieces(
			points( [ 0, 1000, 1000, 2000 ], [], [ 0, 0, 1, 2 ] ),
			{ from: 500, to: 1500 }
		);

		expect( pieces.map( ( piece ) => piece.indices ) ).toEqual( [
			[ 1 ],
			[ 2 ],
		] );
		expect( pieces[ 1 ]?.start ).toEqual( pieces[ 1 ]?.end );
		expect( pieces[ 1 ]?.start.lat ).toBeCloseTo( 1000 / 111000, 12 );
	} );

	it( 'handles a section that ends exactly on points', () => {
		const pieces = sectionPieces( points( [ 0, 1000, 2000 ] ), {
			from: 0,
			to: 1000,
		} );

		expect( pieces[ 0 ]?.indices ).toEqual( [ 0, 1 ] );
		expect( pieces[ 0 ]?.start.lat ).toBe( 0 );
		expect( pieces[ 0 ]?.end.lat ).toBeCloseTo( 1000 / 111000, 12 );
	} );
} );
