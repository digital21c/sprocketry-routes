/**
 * Compatibility test on a real ride from the blog: the figures must match
 * what GPX Viewer shows today for the same file, so existing posts read the
 * same after the switch (single-map viewer design note, decision Q3).
 *
 * GPX Viewer showed, for 2026-04-23_Kenting_Loop.gpx: 42.8 km, minimum 8 m,
 * maximum 120 m, gain 338 m, loss 337 m, duration 5:46 h.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { createFormatter } from '../../../../plugin/assets/js/lib/format.js';
import { parseGpx } from '../../../../plugin/assets/js/lib/gpx.js';
import { buildProfile } from '../../../../plugin/assets/js/lib/profile.js';

// Tests run from the project root (vitest.config.js).
const FILE = resolve(
	'tests/fixtures/uploads/gpx/gpx-cycling-taiwan/2026-04-23_Kenting_Loop.gpx'
);

describe( 'Kenting Loop (real ride from the blog)', () => {
	const track = parseGpx( readFileSync( FILE, 'utf8' ) );
	const { totals } = buildProfile( track );
	const format = createFormatter( {
		locale: 'en-AU',
		distanceUnit: 'km',
		elevationUnit: 'm',
		durationText: '{hours} h {minutes} min',
		notAvailable: '—',
	} );

	it( 'shows the same figures as GPX Viewer', () => {
		expect( track.name ).toBe( 'Kenting Loop' );
		expect( format.distance( totals.distance ) ).toBe( '42.8 km' );
		expect( format.elevation( totals.minElevation ) ).toBe( '8 m' );
		expect( format.elevation( totals.maxElevation ) ).toBe( '120 m' );
		expect( format.elevation( totals.gain ) ).toBe( '338 m' );
		expect( format.elevation( totals.loss ) ).toBe( '337 m' );
		expect( format.duration( totals.duration ) ).toBe( '5 h 46 min' );
	} );
} );
