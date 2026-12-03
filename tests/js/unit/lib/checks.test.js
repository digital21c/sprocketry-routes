/**
 * Unit tests for lib/checks.js.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';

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

	it( 'warns about implausible speeds and reports the speed (fewer-warnings 7)', () => {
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

	it( 'does not warn about long gaps between timestamped points (fewer-warnings 1)', () => {
		// 2 km in 400 s is 18 km/h: a straight road in a reduced file.
		expect( checkRoute( [ at( 0 ), at( 2000 ) ], 0, NOW ) ).toEqual( [] );
	} );

	it( 'warns about gaps over 5 km only when a point is untimed (fewer-warnings 2, 3)', () => {
		const untimed = { time: null };
		const gap = (
			/** @type {number} */ metres,
			/** @type {Object} */ first,
			/** @type {Object} */ second
		) =>
			checkRoute(
				[ at( 0, first ), at( metres, second ) ],
				0,
				NOW
			).filter( ( w ) => w.kind === 'jump' );

		expect( gap( 4900, untimed, untimed ) ).toEqual( [] );
		expect( gap( 5100, untimed, untimed )[ 0 ]?.jump ).toBeCloseTo(
			5100,
			3
		);
		expect( gap( 5100, {}, untimed ) ).toHaveLength( 1 );
		expect( gap( 5100, untimed, {} ) ).toHaveLength( 1 );
	} );

	// Code review CR-04 (product manager, 2026-12-03): with no time between
	// them there is no speed, so the 5 km gap rule applies instead.
	it( 'warns about a gap over 5 km between points with the same time', () => {
		const same = { time: NOW - 60000 };
		const jumps = ( /** @type {number} */ metres ) =>
			checkRoute( [ at( 0, same ), at( metres, same ) ], 0, NOW ).filter(
				( w ) => w.kind === 'jump'
			);

		expect( jumps( 4900 ) ).toEqual( [] );
		expect( jumps( 111000 )[ 0 ]?.jump ).toBeCloseTo( 111000, 3 );
	} );

	it( 'does not warn about repeated consecutive points (fewer-warnings 4)', () => {
		expect( checkRoute( [ at( 0 ), at( 0 ), at( 10 ) ], 0, NOW ) ).toEqual(
			[]
		);
	} );

	it( 'still reports a GPS glitch between timestamped points as a speed (fewer-warnings 5)', () => {
		// 3 km in 10 s.
		const warnings = checkRoute(
			[ at( 0 ), at( 3000, { time: START + 10000 } ) ],
			0,
			NOW
		);

		expect( warnings.map( ( w ) => w.kind ) ).toEqual( [ 'speed' ] );
	} );

	it( 'finds nothing to report in the real Kenting Loop file (fewer-warnings 6)', () => {
		const track = parseGpx(
			readFileSync(
				resolve(
					'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx'
				),
				'utf8'
			)
		);

		expect(
			checkRoute( buildProfile( track ).points, track.emptySegments, NOW )
		).toEqual( [] );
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
