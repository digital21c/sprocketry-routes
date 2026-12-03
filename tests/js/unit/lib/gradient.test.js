/**
 * Unit tests for lib/gradient.js (viewer polish criteria 1, 5, 6, 6a, 6b).
 */

import { readFileSync } from 'node:fs';

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
	BAND_KEYS,
	FLAT_FROM,
	FLAT_TO,
	MAX_GRADIENT,
	SECTION_METRES,
	adaptiveBands,
	bandRuns,
	computeGradients,
	steepestSection,
} from '../../../../plugin/assets/js/lib/gradient.js';
import { parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';

/** @typedef {import('../../../../plugin/assets/js/lib/profile.js').ProfilePoint} ProfilePoint */
/** @typedef {import('../../../../plugin/assets/js/lib/gradient.js').Section} Section */

/**
 * Route points every `step` metres along a straight line, with elevations from a function.
 *
 * @param {number}                          count     Number of points.
 * @param {number}                          step      Metres between points.
 * @param {(metres: number) => number|null} elevation Elevation at a distance.
 * @param {(index: number) => number}       [segment] Segment of each point.
 * @return {ProfilePoint[]} Points.
 */
function route( count, step, elevation, segment = () => 0 ) {
	return Array.from( { length: count }, ( _, index ) => ( {
		lat: index * 0.0001,
		lon: 0,
		ele: elevation( index * step ),
		time: null,
		distance: index * step,
		segment: segment( index ),
	} ) );
}

/**
 * Sections of 200 m with the given gradients, one after another.
 *
 * @param {number[]} gradients Gradients.
 * @param {number}   [metres]  Length of each section.
 * @return {Section[]} Sections.
 */
function sections( gradients, metres = 200 ) {
	return gradients.map( ( gradient, index ) => ( {
		start: index * metres,
		end: ( index + 1 ) * metres,
		gradient,
	} ) );
}

describe( 'computeGradients', () => {
	it( 'works out rise over horizontal run in 200 m sections (criterion 1)', () => {
		const points = route( 101, 10, ( metres ) => metres * 0.06 );
		const { sections: found, perPoint } = computeGradients( points );

		expect( SECTION_METRES ).toBe( 200 );
		expect( found ).toHaveLength( 5 );
		expect( found[ 0 ] ).toEqual( {
			start: 0,
			end: 200,
			gradient: expect.closeTo( 0.06, 10 ),
		} );
		expect(
			perPoint.every( ( g ) => g !== null && Math.abs( g - 0.06 ) < 1e-9 )
		).toBe( true );
	} );

	it( 'uses each pair of points when they are more than 200 m apart', () => {
		const points = route(
			4,
			250,
			( metres ) => [ 0, 25, 25, 0 ][ metres / 250 ] ?? 0
		);

		expect(
			computeGradients( points ).sections.map( ( s ) => s.gradient )
		).toEqual( [ 0.1, 0, -0.1 ] );
	} );

	it( 'lets a single glitch affect only the sections that meet at it (criterion 6)', () => {
		const points = route( 81, 10, ( metres ) =>
			metres === 400 ? 5000 : 0
		);
		const { sections: found, perPoint } = computeGradients( points );

		expect( found.map( ( s ) => s.gradient ) ).toEqual( [
			0,
			MAX_GRADIENT,
			-MAX_GRADIENT,
			0,
		] );
		expect( perPoint.filter( ( g ) => g !== 0 ) ).toHaveLength( 40 );
	} );

	it( 'caps gradients at ±40 % (criterion 6)', () => {
		expect.hasAssertions();
		expect( MAX_GRADIENT ).toBe( 0.4 );
		fc.assert(
			fc.property(
				fc.array( fc.double( { min: -1000, max: 9000, noNaN: true } ), {
					minLength: 2,
					maxLength: 60,
				} ),
				( elevations ) =>
					computeGradients(
						route(
							elevations.length,
							60,
							( metres ) => elevations[ metres / 60 ] ?? 0
						)
					).sections.every(
						( section ) =>
							Math.abs( section.gradient ) <= MAX_GRADIENT
					)
			)
		);
	} );

	it( 'never spans the gap between track segments, and colours each segment to its end', () => {
		const points = route(
			60,
			10,
			( metres ) =>
				metres < 300 ? metres * 0.05 : 50 - ( metres - 300 ) * 0.05,
			( index ) => ( index < 30 ? 0 : 1 )
		);
		const { sections: found, perPoint } = computeGradients( points );

		expect(
			found.every(
				( section ) => section.start < 290 === section.end <= 290
			)
		).toBe( true );
		expect( perPoint.every( ( g ) => g !== null ) ).toBe( true );
		expect( perPoint[ 29 ] ).toBeCloseTo( 0.05, 10 );
		expect( perPoint[ 30 ] ).toBeCloseTo( -0.05, 10 );
	} );

	it( 'skips points without elevation and gives nothing for a route without any (criterion 5)', () => {
		const gaps = route( 41, 10, ( metres ) =>
			metres % 20 === 0 ? metres * 0.1 : null
		);

		expect( computeGradients( gaps ).sections[ 0 ]?.gradient ).toBeCloseTo(
			0.1,
			10
		);
		expect( computeGradients( route( 5, 10, () => null ) ) ).toEqual( {
			sections: [],
			perPoint: [ null, null, null, null, null ],
		} );
		expect( computeGradients( [] ) ).toEqual( {
			sections: [],
			perPoint: [],
		} );
	} );

	it( 'treats a section of zero length as flat', () => {
		expect(
			computeGradients( route( 3, 0, () => 10 ) ).sections[ 0 ]?.gradient
		).toBe( 0 );
	} );
} );

describe( 'adaptiveBands (criteria 6a, 6b)', () => {
	it( 'keeps flat fixed at −2 to 3 %', () => {
		const { bandOf } = adaptiveBands( sections( [ 0.1, -0.1 ] ) );

		expect( FLAT_FROM ).toBe( -0.02 );
		expect( FLAT_TO ).toBe( 0.03 );
		expect( bandOf( -0.02 ) ).toBe( 'flat' );
		expect( bandOf( 0.0299 ) ).toBe( 'flat' );
		expect( bandOf( -0.0201 ) ).toMatch( /^descent-/ );
		expect( bandOf( 0.03 ) ).toMatch( /^climb-/ );
	} );

	it( 'splits the climbing distance into half, a third and a sixth', () => {
		// Twelve equal climbing sections: 6 gentle, 4 middle, 2 steep.
		const climbs = [
			0.04, 0.04, 0.04, 0.05, 0.05, 0.05, 0.07, 0.07, 0.08, 0.08, 0.12,
			0.15,
		];
		const scale = adaptiveBands( sections( [ ...climbs, 0, 0 ] ) );
		const count = ( /** @type {string} */ band ) =>
			climbs.filter( ( g ) => scale.bandOf( g ) === band ).length;

		expect( [
			count( 'climb-1' ),
			count( 'climb-2' ),
			count( 'climb-3' ),
		] ).toEqual( [ 6, 4, 2 ] );
		expect( scale.ranges ).toEqual( [
			{ key: 'flat', from: -0.02, to: 0.03, metres: 400 },
			{ key: 'climb-1', from: 0.03, to: 0.07, metres: 1200 },
			{ key: 'climb-2', from: 0.07, to: 0.12, metres: 800 },
			{ key: 'climb-3', from: 0.12, to: null, metres: 400 },
		] );
	} );

	it( 'splits the descending distance the same way, mirrored', () => {
		const descents = [ -0.03, -0.03, -0.03, -0.05, -0.05, -0.09 ];
		const scale = adaptiveBands( sections( descents ) );

		expect( descents.map( scale.bandOf ) ).toEqual( [
			'descent-1',
			'descent-1',
			'descent-1',
			'descent-2',
			'descent-2',
			'descent-3',
		] );
		expect(
			scale.ranges.map( ( range ) => [ range.key, range.from, range.to ] )
		).toEqual( [
			[ 'descent-3', -0.09, null ],
			[ 'descent-2', -0.05, -0.09 ],
			[ 'descent-1', -0.02, -0.05 ],
		] );
	} );

	it( 'measures the shares by distance, not by number of sections', () => {
		// One long gentle section is half the distance on its own; by count,
		// it would be only a quarter. The steepest sixth (about 217 m) takes
		// the two steepest 100 m sections.
		const mixed = [
			{ start: 0, end: 1000, gradient: 0.04 },
			{ start: 1000, end: 1100, gradient: 0.1 },
			{ start: 1100, end: 1200, gradient: 0.11 },
			{ start: 1200, end: 1300, gradient: 0.12 },
		];
		const { bandOf } = adaptiveBands( mixed );

		expect( mixed.map( ( s ) => bandOf( s.gradient ) ) ).toEqual( [
			'climb-1',
			'climb-2',
			'climb-3',
			'climb-3',
		] );
	} );

	it( 'places a section that straddles a split by its middle, so the steep band is not starved', () => {
		// Five 400 m climbs: the steepest sixth (333 m) falls mostly within the 8 % section.
		const { bandOf, ranges } = adaptiveBands(
			sections( [ 0.04, 0.05, 0.06, 0.07, 0.08 ], 400 )
		);

		expect( bandOf( 0.08 ) ).toBe( 'climb-3' );
		expect( ranges.map( ( range ) => range.key ) ).toEqual( [
			'climb-1',
			'climb-2',
			'climb-3',
		] );
	} );

	it( 'gives the real Kenting Loop close to a half, a third and a sixth of its climbing and descending', () => {
		const text = readFileSync(
			'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx',
			'utf8'
		);
		const { ranges } = adaptiveBands(
			computeGradients( buildProfile( parseGpx( text ) ).points ).sections
		);

		/**
		 * Each band's share of the climbing or descending distance.
		 *
		 * @param {string} prefix "climb" or "descent".
		 * @return {number[]} Shares of bands 1, 2 and 3.
		 */
		const shares = ( prefix ) => {
			const bands = [ 1, 2, 3 ].map(
				( n ) =>
					ranges.find(
						( range ) => range.key === `${ prefix }-${ n }`
					)?.metres ?? 0
			);
			const total = bands.reduce( ( sum, metres ) => sum + metres, 0 );

			return bands.map( ( metres ) => metres / total );
		};

		// Whole sections can't hit the targets exactly; within 5 points is close.
		for ( const prefix of [ 'climb', 'descent' ] ) {
			const [ gentle, middle, steep ] = shares( prefix );

			expect( Math.abs( ( gentle ?? 0 ) - 1 / 2 ) ).toBeLessThan( 0.05 );
			expect( Math.abs( ( middle ?? 0 ) - 1 / 3 ) ).toBeLessThan( 0.05 );
			expect( Math.abs( ( steep ?? 0 ) - 1 / 6 ) ).toBeLessThan( 0.05 );
		}
	} );

	it( 'never splits sections of equal gradient, and an all-equal ride stays in the gentlest band', () => {
		const { bandOf, ranges } = adaptiveBands(
			sections( [ 0.05, 0.05, 0.05, 0.05 ] )
		);

		expect( bandOf( 0.05 ) ).toBe( 'climb-1' );
		expect( ranges.map( ( range ) => range.key ) ).toEqual( [ 'climb-1' ] );
	} );

	it( 'leaves out bands the ride never uses', () => {
		expect( adaptiveBands( sections( [ 0, 0.01 ] ) ).ranges ).toEqual( [
			{ key: 'flat', from: -0.02, to: 0.03, metres: 400 },
		] );
		expect( adaptiveBands( sections( [ 0.1 ] ) ).ranges ).toEqual( [
			{
				key: 'climb-1',
				from: 0.03,
				to: null,
				metres: 200,
			},
		] );
		expect( adaptiveBands( [] ).ranges ).toEqual( [] );
	} );

	it( 'puts every gradient in exactly one of the seven bands', () => {
		expect( BAND_KEYS ).toEqual( [
			'descent-3',
			'descent-2',
			'descent-1',
			'flat',
			'climb-1',
			'climb-2',
			'climb-3',
		] );
		fc.assert(
			fc.property(
				fc.array( fc.double( { min: -0.4, max: 0.4, noNaN: true } ), {
					maxLength: 40,
				} ),
				fc.double( { min: -0.4, max: 0.4, noNaN: true } ),
				( gradients, probe ) => {
					const scale = adaptiveBands( sections( gradients ) );
					const total = scale.ranges.reduce(
						( sum, range ) => sum + range.metres,
						0
					);

					return (
						BAND_KEYS.includes( scale.bandOf( probe ) ) &&
						Math.abs( total - gradients.length * 200 ) < 1e-6
					);
				}
			)
		);
	} );
} );

describe( 'steepestSection', () => {
	it( 'finds the steepest climb, and nothing on a route that never climbs', () => {
		const points = route(
			4,
			250,
			( metres ) => [ 0, 10, 40, 30 ][ metres / 250 ] ?? 0
		);

		expect( steepestSection( computeGradients( points ) ) ).toEqual( {
			start: 250,
			end: 500,
			gradient: 0.12,
		} );
		expect(
			steepestSection(
				computeGradients( route( 3, 200, ( metres ) => -metres / 10 ) )
			)
		).toBeNull();
	} );
} );

describe( 'bandRuns', () => {
	const { bandOf } = adaptiveBands( sections( [ 0.05, 0.1, -0.05 ] ) );

	it( 'joins points of the same band and shares the boundary point between runs', () => {
		expect(
			bandRuns(
				[ 0, 0, 0.1, 0.1, null, 0.05, 0.05 ],
				[ 0, 1, 2, 3, 4, 5, 6 ],
				bandOf
			)
		).toEqual( [
			{ band: 'flat', indices: [ 0, 1 ] },
			{ band: bandOf( 0.1 ), indices: [ 1, 2, 3 ] },
			{ band: bandOf( 0.05 ), indices: [ 5, 6 ] },
		] );
	} );

	it( 'uses only the points asked for', () => {
		expect( bandRuns( [ 0, 0.2, 0 ], [ 0, 2 ], bandOf ) ).toEqual( [
			{ band: 'flat', indices: [ 0, 2 ] },
		] );
		expect( bandRuns( [ 0 ], [ 3 ], bandOf ) ).toEqual( [] );
	} );
} );
