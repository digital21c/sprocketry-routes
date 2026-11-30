/**
 * Unit and property-based tests for lib/geo.js.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
	EARTH_RADIUS_M,
	distanceMeters,
	isValidLatLon,
} from '../../../../plugin/assets/js/lib/geo.js';

/**
 * Arbitrary valid position for property-based tests.
 */
const latLon = fc.record( {
	lat: fc.double( { min: -90, max: 90, noNaN: true } ),
	lon: fc.double( { min: -180, max: 180, noNaN: true } ),
} );

describe( 'isValidLatLon', () => {
	it.each( [
		[ 'origin', { lat: 0, lon: 0 } ],
		[ 'north pole', { lat: 90, lon: 0 } ],
		[ 'south pole', { lat: -90, lon: 0 } ],
		[ 'date line east', { lat: 0, lon: 180 } ],
		[ 'date line west', { lat: 0, lon: -180 } ],
		[ 'Taipei', { lat: 25.033, lon: 121.565 } ],
	] )( 'accepts %s', ( _label, point ) => {
		expect( isValidLatLon( point ) ).toBe( true );
	} );

	it.each( [
		[ 'latitude just above 90', { lat: 90.000001, lon: 0 } ],
		[ 'latitude just below -90', { lat: -90.000001, lon: 0 } ],
		[ 'longitude just above 180', { lat: 0, lon: 180.000001 } ],
		[ 'longitude just below -180', { lat: 0, lon: -180.000001 } ],
		[ 'NaN latitude', { lat: Number.NaN, lon: 0 } ],
		[ 'infinite longitude', { lat: 0, lon: Number.POSITIVE_INFINITY } ],
	] )( 'rejects %s', ( _label, point ) => {
		expect( isValidLatLon( point ) ).toBe( false );
	} );
} );

describe( 'distanceMeters', () => {
	it( 'measures one degree of latitude as about 111.2 km', () => {
		const metres = distanceMeters( { lat: 0, lon: 0 }, { lat: 1, lon: 0 } );

		expect( metres ).toBeCloseTo( ( Math.PI / 180 ) * EARTH_RADIUS_M, 6 );
	} );

	it( 'measures half the circumference between antipodal points', () => {
		const metres = distanceMeters(
			{ lat: 0, lon: 0 },
			{ lat: 0, lon: 180 }
		);

		expect( metres ).toBeCloseTo( Math.PI * EARTH_RADIUS_M, 3 );
	} );

	it( 'throws a RangeError for an invalid start position', () => {
		expect( () =>
			distanceMeters( { lat: 91, lon: 0 }, { lat: 0, lon: 0 } )
		).toThrow( RangeError );
	} );

	it( 'throws a RangeError for an invalid end position', () => {
		expect( () =>
			distanceMeters( { lat: 0, lon: 0 }, { lat: 0, lon: Number.NaN } )
		).toThrow( RangeError );
	} );

	it( 'is zero from a point to itself', () => {
		fc.assert(
			fc.property( latLon, ( point ) => {
				expect( distanceMeters( point, point ) ).toBe( 0 );
			} )
		);
	} );

	it( 'is accurate to the millimetre between points one metre apart', () => {
		// One metre north of a point near Kenting, Taiwan.
		const start = { lat: 21.95, lon: 120.79 };
		const oneMetreNorth = {
			lat: start.lat + ( 1 / EARTH_RADIUS_M ) * ( 180 / Math.PI ),
			lon: start.lon,
		};

		expect( distanceMeters( start, oneMetreNorth ) ).toBeCloseTo( 1, 3 );
	} );

	it( 'is symmetric and never negative', () => {
		fc.assert(
			fc.property( latLon, latLon, ( a, b ) => {
				const there = distanceMeters( a, b );

				expect( there ).toBeGreaterThanOrEqual( 0 );
				expect( there ).toBeCloseTo( distanceMeters( b, a ), 6 );
			} )
		);
	} );

	it( 'never exceeds half the circumference', () => {
		fc.assert(
			fc.property( latLon, latLon, ( a, b ) => {
				expect( distanceMeters( a, b ) ).toBeLessThanOrEqual(
					Math.PI * EARTH_RADIUS_M + 1e-6
				);
			} )
		);
	} );

	it( 'satisfies the triangle inequality', () => {
		// Haversine loses precision near antipodal points (errors of about
		// 0.1 m on a 20,000 km arc), so a 1 m tolerance is allowed. Points on a
		// cycling track are metres apart, where the formula is far more precise.
		const toleranceMetres = 1;

		fc.assert(
			fc.property( latLon, latLon, latLon, ( a, b, c ) => {
				expect( distanceMeters( a, c ) ).toBeLessThanOrEqual(
					distanceMeters( a, b ) +
						distanceMeters( b, c ) +
						toleranceMetres
				);
			} )
		);
	} );
} );
