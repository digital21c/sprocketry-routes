/**
 * Unit tests for lib/track-marks.js (viewer polish criteria 7, 8, 10).
 */

import { describe, expect, it } from 'vitest';

import {
	bearing,
	directionArrows,
	distanceMarkers,
	markerSpacing,
	metresPerPixel,
	nearestPointIndex,
	positionAt,
} from '../../../../plugin/assets/js/lib/track-marks.js';

/** @typedef {import('../../../../plugin/assets/js/lib/profile.js').ProfilePoint} ProfilePoint */

/**
 * A route of points, each given as [lat, lon, distance, segment].
 *
 * @param {Array<[number, number, number, number?]>} rows Points.
 * @return {ProfilePoint[]} Points.
 */
function route( rows ) {
	return rows.map( ( [ lat, lon, distance, segment = 0 ] ) => ( {
		lat,
		lon,
		ele: null,
		time: null,
		distance,
		segment,
	} ) );
}

/** Due north, one point a kilometre, two segments joined at 2 km. */
const NORTH = route( [
	[ 0, 0, 0 ],
	[ 0.009, 0, 1000 ],
	[ 0.018, 0, 2000 ],
	[ 0.1, 0.1, 2000, 1 ],
	[ 0.1, 0.109, 3000, 1 ],
] );

describe( 'positionAt', () => {
	it( 'interpolates between points of a segment', () => {
		expect( positionAt( NORTH, 500 ) ).toEqual( {
			distance: 500,
			lat: 0.0045,
			lon: 0,
		} );
	} );

	it( 'takes the next segment at a boundary, and nothing outside the route', () => {
		expect( positionAt( NORTH, 2000 ) ).toMatchObject( {
			lat: 0.1,
			lon: 0.1,
		} );
		expect( positionAt( NORTH, -1 ) ).toBeNull();
		expect( positionAt( NORTH, 3000 ) ).toBeNull();
		expect( positionAt( [], 0 ) ).toBeNull();
	} );
} );

describe( 'markerSpacing', () => {
	it.each( [
		[ 1, 1000, 1000 ],
		[ 20, 1000, 2000 ],
		[ 60, 1000, 5000 ],
		[ 60, 1609.344, 5 * 1609.344 ],
		[ 100000, 1000, 500000 ],
	] )(
		'at %d m per pixel with %d m units picks %d m',
		( scale, unit, expected ) => {
			expect( markerSpacing( scale, unit ) ).toBeCloseTo( expected, 6 );
		}
	);
} );

describe( 'distanceMarkers', () => {
	it( 'places a marker at each whole spacing after the start and before the finish (criterion 7)', () => {
		expect(
			distanceMarkers( NORTH, 1000 ).map( ( m ) => m.distance )
		).toEqual( [ 1000, 2000 ] );
		expect( distanceMarkers( NORTH, 5000 ) ).toEqual( [] );
		expect( distanceMarkers( NORTH, 0 ) ).toEqual( [] );
	} );
} );

describe( 'bearing', () => {
	it.each( [
		[ { lat: 0, lon: 0 }, { lat: 1, lon: 0 }, 0 ],
		[ { lat: 0, lon: 0 }, { lat: 0, lon: 1 }, 90 ],
		[ { lat: 1, lon: 0 }, { lat: 0, lon: 0 }, 180 ],
		[ { lat: 0, lon: 1 }, { lat: 0, lon: 0 }, 270 ],
	] )( 'from %o to %o is %d°', ( from, to, expected ) => {
		expect( bearing( from, to ) ).toBeCloseTo( expected, 6 );
	} );
} );

describe( 'directionArrows', () => {
	it( 'points each arrow the way the route goes (criterion 8)', () => {
		const arrows = directionArrows( NORTH, 1000 );

		expect( arrows.map( ( a ) => a.distance ) ).toEqual( [
			500, 1500, 2500,
		] );
		expect( arrows[ 0 ]?.bearing ).toBeCloseTo( 0, 3 );
		expect( arrows[ 2 ]?.bearing ).toBeCloseTo( 90, 1 );
	} );

	it( 'still points the right way at the very end, and places none for no spacing', () => {
		const arrows = directionArrows( NORTH, 5990 );

		expect( arrows ).toHaveLength( 1 );
		expect( directionArrows( NORTH, 0 ) ).toEqual( [] );
		expect(
			directionArrows(
				route( [
					[ 0, 0, 0 ],
					[ 0.001, 0, 100 ],
				] ),
				198
			)[ 0 ]?.bearing
		).toBeCloseTo( 0, 3 );
	} );
} );

describe( 'nearestPointIndex', () => {
	const pixels = [
		{ x: 0, y: 0 },
		{ x: 100, y: 0 },
		{ x: 200, y: 0 },
		{ x: 200, y: 200 },
	];

	it( 'finds the nearer end of the closest piece of track (criterion 10)', () => {
		expect(
			nearestPointIndex( pixels, [ 0, 0, 0, 0 ], { x: 30, y: 10 }, 20 )
		).toBe( 0 );
		expect(
			nearestPointIndex( pixels, [ 0, 0, 0, 0 ], { x: 70, y: -10 }, 20 )
		).toBe( 1 );
		expect(
			nearestPointIndex( pixels, [ 0, 0, 0, 0 ], { x: 205, y: 120 }, 20 )
		).toBe( 3 );
	} );

	it( 'ignores pointers far from the track and the gap between segments', () => {
		expect(
			nearestPointIndex( pixels, [ 0, 0, 0, 0 ], { x: 100, y: 50 }, 20 )
		).toBeNull();
		expect(
			nearestPointIndex( pixels, [ 0, 0, 0, 1 ], { x: 200, y: 100 }, 20 )
		).toBeNull();
		expect(
			nearestPointIndex( pixels, [ 0, 0, 0, 1 ], { x: 205, y: 195 }, 20 )
		).toBe( 3 );
	} );

	it( 'prefers the piece first along the route on a tie', () => {
		const loop = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
			{ x: 100, y: 10 },
			{ x: 0, y: 10 },
		];

		expect(
			nearestPointIndex( loop, [ 0, 0, 0, 0 ], { x: 20, y: 5 }, 20 )
		).toBe( 0 );
	} );
} );

// Security review SR-41: the map's scale, moved out of the Leaflet glue.
describe( 'metresPerPixel', () => {
	it( 'gives the ground distance one map pixel covers', () => {
		// Web Mercator: the equator's 40,075 km over 256 pixels at zoom 0.
		expect( metresPerPixel( 0, 0 ) ).toBeCloseTo( 156543.03, 2 );
		expect( metresPerPixel( 0, 10 ) ).toBeCloseTo( 152.87, 2 );
		// Half as much at 60 degrees, where the parallels are half as long.
		expect( metresPerPixel( 60, 10 ) ).toBeCloseTo( 76.44, 2 );
	} );
} );
