/**
 * Unit tests for lib/file-check.js.
 */

import { describe, expect, it } from 'vitest';

import { checkGpxText } from '../../../../plugin/assets/js/lib/file-check.js';
import { gpxTrack } from '../../helpers/gpx.js';

const NOW = Date.UTC( 2026, 11, 2 );

describe( 'checkGpxText', () => {
	it( 'reports nothing for a plausible ride', () => {
		const text = gpxTrack( [
			[
				{
					lat: 21.95,
					lon: 120.79,
					ele: 10,
					time: '2026-04-23T00:00:00Z',
				},
				{
					lat: 21.951,
					lon: 120.79,
					ele: 12,
					time: '2026-04-23T00:00:30Z',
				},
			],
		] );

		expect( checkGpxText( text, NOW ) ).toEqual( {
			error: null,
			warnings: [],
		} );
	} );

	it( 'reports data warnings exactly as a map finds them', () => {
		const text = gpxTrack( [
			[
				{
					lat: 21.95,
					lon: 120.79,
					ele: 10,
					time: '2026-04-23T00:00:00Z',
				},
				{
					lat: 21.96,
					lon: 120.79,
					ele: 20000,
					time: '2026-04-23T00:00:05Z',
				},
			],
		] );

		expect(
			checkGpxText( text, NOW ).warnings.map( ( w ) => w.kind )
		).toEqual( [ 'elevation', 'speed' ] );
	} );

	it.each( [
		[ 'malformed XML', '<gpx><trk>' ],
		[ 'not GPX', '<html></html>' ],
		[ 'a single point', gpxTrack( [ [ { lat: 1, lon: 1 } ] ] ) ],
	] )( 'explains why %s cannot be read', ( _label, text ) => {
		const check = checkGpxText( text, NOW );

		expect( check.error ).toEqual( expect.any( String ) );
		expect( check.error ).not.toBe( '' );
		expect( check.warnings ).toEqual( [] );
	} );
} );
