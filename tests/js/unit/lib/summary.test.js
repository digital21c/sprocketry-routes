/**
 * Unit tests for lib/summary.js (viewer polish criteria 17, 19).
 */

import { describe, expect, it } from 'vitest';

import { createFormatter } from '../../../../plugin/assets/js/lib/format.js';
import { computeGradients } from '../../../../plugin/assets/js/lib/gradient.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';
import { chartSummary } from '../../../../plugin/assets/js/lib/summary.js';
import { STRINGS } from '../../helpers/viewer.js';

/**
 * A formatter for a unit system.
 *
 * @param {'km'|'mi'} distanceUnit Distance unit.
 * @return {import('../../../../plugin/assets/js/lib/format.js').Formatter} Formatter.
 */
function formatter( distanceUnit ) {
	return createFormatter( {
		locale: 'en',
		distanceUnit,
		elevationUnit: distanceUnit === 'km' ? 'm' : 'ft',
		durationText: '{hours} h {minutes} min',
		notAvailable: '—',
	} );
}

/**
 * A profile from points every 500 m with the given elevations.
 *
 * @param {Array<number|null>} elevations Elevations.
 * @return {import('../../../../plugin/assets/js/lib/profile.js').Profile} Profile.
 */
function profile( elevations ) {
	return buildProfile( {
		name: '',
		waypoints: [],
		emptySegments: 0,
		segments: [
			elevations.map( ( ele, index ) => ( {
				lat: index * 0.0045,
				lon: 0,
				ele,
				time: null,
			} ) ),
		],
	} );
}

describe( 'chartSummary', () => {
	it( 'describes distance, ends, extremes, climb and the steepest section (criterion 17)', () => {
		const route = profile( [ 20, 10, 60, 90, 40, 20 ] );

		expect(
			chartSummary(
				route,
				computeGradients( route.points ),
				formatter( 'km' ),
				STRINGS
			)
		).toBe(
			'Elevation profile of 2.5 km. Starts at 20 m and finishes at 20 m. Lowest point 10 m at 0.5 km; highest point 90 m at 1.5 km. Total climb 80 m, total descent 80 m. Steepest section 10% at 0.5 km.'
		);
	} );

	it( 'uses the current units of the map', () => {
		const route = profile( [ 0, 100 ] );

		expect(
			chartSummary(
				route,
				computeGradients( route.points ),
				formatter( 'mi' ),
				STRINGS
			)
		).toContain(
			'Elevation profile of 0.3 mi. Starts at 0 ft and finishes at 328 ft.'
		);
	} );

	it( 'leaves out the steepest section on a route that never climbs', () => {
		const route = profile( [ 50, 40, 30 ] );

		expect(
			chartSummary(
				route,
				computeGradients( route.points ),
				formatter( 'km' ),
				STRINGS
			)
		).not.toContain( 'Steepest' );
	} );

	it( 'says when there is no elevation data (criterion 19)', () => {
		const route = profile( [ null, null, 5 ] );

		expect(
			chartSummary(
				route,
				computeGradients( route.points ),
				formatter( 'km' ),
				STRINGS
			)
		).toBe( 'Route of 1.0 km. This track has no elevation data.' );
	} );

	it( 'falls back to bare figures when a translation is missing', () => {
		const route = profile( [ 0, 50 ] );

		expect(
			chartSummary(
				route,
				computeGradients( route.points ),
				formatter( 'km' ),
				{}
			)
		).toBe( '0.5 km 0 m 50 m 0 m 0.0 km 50 m 0.5 km 50 m 0 m 10% 0.0 km' );
		expect(
			chartSummary(
				profile( [ null, null ] ),
				{ sections: [], perPoint: [] },
				formatter( 'km' ),
				{}
			)
		).toBe( '0.5 km' );
	} );
} );
