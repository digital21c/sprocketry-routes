/**
 * Unit tests for lib/checks.js.
 */

import { describe, expect, it } from 'vitest';

import { LIMITS, checkRoute } from '../../../../plugin/assets/js/lib/checks.js';

const NOW = Date.UTC( 2026, 10, 30 );
const START = Date.UTC( 2026, 3, 23 );

/**
 * A profile point due north of the origin.
 *
 * @param {number} metres  Metres north (also used as route distance).
 * @param {Object} [extra] Overrides.
 * @return {import('../../../../plugin/assets/js/lib/profile.js').ProfilePoint} Point.
 */
function at( metres, extra = {} ) {
	return {
		lat: ( metres / 6371008.8 ) * ( 180 / Math.PI ),
		lon: 0,
		ele: 10,
		time: START + metres * 200, // 18 km/h
		distance: metres,
		segment: 0,
		...extra,
	};
}

describe( 'checkRoute', () => {
	it( 'finds nothing wrong with a clean ride', () => {
		expect( checkRoute( [ at( 0 ), at( 10 ), at( 20 ) ], 0, NOW ) ).toEqual(
			[]
		);
	} );

	it.each( [
		[ 'just below the lowest', LIMITS.minElevation - 1, true ],
		[ 'at the lowest', LIMITS.minElevation, false ],
		[ 'at the highest', LIMITS.maxElevation, false ],
		[ 'just above the highest', LIMITS.maxElevation + 1, true ],
	] )( 'checks elevation %s', ( _label, ele, warns ) => {
		const warnings = checkRoute( [ at( 0 ), at( 10, { ele } ) ], 0, NOW );

		expect( warnings.some( ( w ) => w.kind === 'elevation' ) ).toBe(
			warns
		);
	} );

	it( 'warns when time goes backwards', () => {
		const warnings = checkRoute(
			[ at( 0 ), at( 10, { time: START - 1000 } ) ],
			0,
			NOW
		);

		expect( warnings ).toEqual( [
			{ kind: 'timeBackward', distance: 10 },
		] );
	} );

	it( 'warns about timestamps in the future', () => {
		const warnings = checkRoute(
			[ at( 0 ), at( 10, { time: NOW + 1 } ) ],
			0,
			NOW
		);

		expect( warnings.map( ( w ) => w.kind ) ).toContain( 'timeFuture' );
	} );

	it( 'warns about implausible speeds and reports the speed', () => {
		// 500 m in 10 s is 180 km/h.
		const warnings = checkRoute(
			[ at( 0 ), at( 500, { time: START + 10000 } ) ],
			0,
			NOW
		);
		const speed = warnings.find( ( w ) => w.kind === 'speed' );

		expect( speed?.speed ).toBeCloseTo( 180, 0 );
	} );

	it( 'accepts 150 km/h but not more', () => {
		// 250 m in 6 s is exactly 150 km/h.
		const atLimit = checkRoute(
			[ at( 0 ), at( 250, { time: START + 6000 } ) ],
			0,
			NOW
		);
		const over = checkRoute(
			[ at( 0 ), at( 251, { time: START + 6000 } ) ],
			0,
			NOW
		);

		expect( atLimit.some( ( w ) => w.kind === 'speed' ) ).toBe( false );
		expect( over.some( ( w ) => w.kind === 'speed' ) ).toBe( true );
	} );

	it( 'warns about jumps over 1 km between consecutive points', () => {
		const warnings = checkRoute(
			[ at( 0 ), at( 1001, { time: null } ) ],
			0,
			NOW
		);

		expect( warnings.find( ( w ) => w.kind === 'jump' )?.jump ).toBeCloseTo(
			1001,
			3
		);
		expect(
			checkRoute( [ at( 0 ), at( 999 ) ], 0, NOW ).some(
				( w ) => w.kind === 'jump'
			)
		).toBe( false );
	} );

	it( 'warns about duplicate consecutive points', () => {
		expect( checkRoute( [ at( 0 ), at( 0 ) ], 0, NOW ) ).toEqual( [
			{ kind: 'duplicate', distance: 0 },
		] );
	} );

	it( 'does not compare points across a gap between segments', () => {
		const warnings = checkRoute(
			[ at( 0 ), at( 50000, { segment: 1, time: START + 1000 } ) ],
			0,
			NOW
		);

		expect( warnings ).toEqual( [] );
	} );

	it( 'reports empty segments', () => {
		expect( checkRoute( [ at( 0 ), at( 10 ) ], 2, NOW ) ).toEqual( [
			{ kind: 'emptySegment', count: 2 },
		] );
	} );

	it( 'reports partly missing timestamps but not wholly missing ones', () => {
		const partly = checkRoute(
			[ at( 0 ), at( 10, { time: null } ), at( 20 ) ],
			0,
			NOW
		);
		const wholly = checkRoute(
			[ at( 0, { time: null } ), at( 10, { time: null } ) ],
			0,
			NOW
		);

		expect( partly ).toEqual( [ { kind: 'timeMissing', count: 1 } ] );
		expect( wholly ).toEqual( [] );
	} );

	it( 'reports each kind at most three times', () => {
		const points = Array.from( { length: 10 }, ( _, i ) =>
			at( i * 10, { ele: 9999 } )
		);

		expect(
			checkRoute( points, 0, NOW ).filter(
				( w ) => w.kind === 'elevation'
			)
		).toHaveLength( LIMITS.maxPerKind );
	} );
} );
