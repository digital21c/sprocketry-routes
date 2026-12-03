/**
 * Unit and property-based tests for lib/format.js.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
	createFormatter,
	formatBytes,
	formatChange,
	fill,
	fromDistanceUnit,
	usableLocale,
	toDistanceUnit,
	toElevationUnit,
} from '../../../../plugin/assets/js/lib/format.js';

/**
 * Formatter with test defaults.
 *
 * @param {Partial<import('../../../../plugin/assets/js/lib/format.js').FormatOptions>} options Overrides.
 * @return {import('../../../../plugin/assets/js/lib/format.js').Formatter} Formatter.
 */
function formatter( options = {} ) {
	return createFormatter( {
		locale: 'en-AU',
		distanceUnit: 'km',
		elevationUnit: 'm',
		durationText: '{hours} h {minutes} min',
		notAvailable: '—',
		...options,
	} );
}

describe( 'unit conversion', () => {
	it( 'converts with the exact international definitions', () => {
		expect( toDistanceUnit( 1609.344, 'mi' ) ).toBe( 1 );
		expect( toDistanceUnit( 42800, 'km' ) ).toBe( 42.8 );
		expect( toElevationUnit( 0.3048, 'ft' ) ).toBe( 1 );
		expect( toElevationUnit( 338, 'm' ) ).toBe( 338 );
	} );

	it( 'loses less than 0.1 % converting there and back (criterion 31)', () => {
		const metres = fc.double( { min: 0.001, max: 1e7, noNaN: true } );

		fc.assert(
			fc.property(
				metres,
				fc.constantFrom( 'km', 'mi' ),
				fc.constantFrom( 'm', 'ft' ),
				( value, d, e ) => {
					const distance = fromDistanceUnit(
						toDistanceUnit( value, d ),
						d
					);
					// A foot is exactly 0.3048 m.
					const elevation =
						toElevationUnit( value, e ) *
						( e === 'ft' ? 0.3048 : 1 );

					expect( Math.abs( distance - value ) / value ).toBeLessThan(
						0.001
					);
					expect(
						Math.abs( elevation - value ) / value
					).toBeLessThan( 0.001 );
				}
			)
		);
	} );
} );

describe( 'createFormatter', () => {
	it( 'formats Australian English with a decimal point, not a comma', () => {
		const format = formatter();

		expect( format.distance( 42800 ) ).toBe( '42.8 km' );
		expect( format.elevation( 338.4 ) ).toBe( '338 m' );
		expect( format.elevation( 1234 ) ).toBe( '1,234 m' );
	} );

	it( 'follows the site language', () => {
		expect( formatter( { locale: 'de-DE' } ).distance( 42800 ) ).toBe(
			'42,8 km'
		);
	} );

	it( 'falls back to English for an unknown language tag', () => {
		expect(
			formatter( { locale: 'not a locale!' } ).distance( 1500 )
		).toBe( '1.5 km' );
	} );

	it( 'formats miles and feet', () => {
		const format = formatter( { distanceUnit: 'mi', elevationUnit: 'ft' } );

		expect( format.distance( 16093.44 ) ).toBe( '10.0 mi' );
		expect( format.elevation( 100 ) ).toBe( '328 ft' );
		expect( format.axisDistance( 16093.44 ) ).toBe( '10' );
	} );

	it( 'formats axis labels', () => {
		const format = formatter();

		expect( format.axisDistance( 2500 ) ).toBe( '2.5' );
		expect( format.axisElevation( 1200 ) ).toBe( '1,200' );
	} );

	it( 'shows the not-available text for missing values', () => {
		const format = formatter();

		expect( format.elevation( null ) ).toBe( '—' );
		expect( format.duration( null ) ).toBe( '—' );
	} );

	it.each( [
		[ ( 5 * 60 + 46 ) * 60000, '5 h 46 min' ],
		[ 59 * 60000 + 59000, '0 h 59 min' ],
		[ 60 * 60000, '1 h 0 min' ],
		[ 45 * 60000, '0 h 45 min' ],
	] )( 'formats a duration of %i ms as %s', ( ms, text ) => {
		expect( formatter().duration( ms ) ).toBe( text );
	} );
} );

describe( 'fill', () => {
	it( 'replaces known placeholders and leaves others', () => {
		expect( fill( '{a} and {b} and {c}', { a: 1, b: 'two' } ) ).toBe(
			'1 and two and {c}'
		);
	} );

	it( 'does not read inherited properties', () => {
		expect( fill( '{toString}', {} ) ).toBe( '{toString}' );
	} );
} );

describe( 'formatBytes and formatChange', () => {
	it.each( [
		[ 512, '512 B' ],
		[ 1536, '1.5 KB' ],
		[ 1258291, '1.2 MB' ],
	] )( 'formats %i bytes as %s', ( bytes, text ) => {
		expect( formatBytes( bytes, 'en-AU' ) ).toBe( text );
	} );

	it( 'formats signed percentages', () => {
		expect( formatChange( -0.004, 'en-AU' ) ).toBe( '-0.4%' );
		expect( formatChange( 0.1, 'en-AU' ) ).toBe( '+10.0%' );
		expect( formatChange( 0, 'en-AU' ) ).toBe( '0.0%' );
	} );
} );

// Code review CR-07: a real WordPress locale such as pt_PT_ao90 is not a tag
// Intl accepts, and used to stop the map partway through starting.
describe( 'usableLocale', () => {
	it.each( [
		[ 'en-AU', 'en-AU' ],
		[ 'de-DE', 'de-DE' ],
		[ 'pt-PT-ao90', 'en' ],
		[ '', 'en' ],
		[ 'not a tag', 'en' ],
	] )( 'turns %j into %j', ( tag, expected ) => {
		expect( usableLocale( tag ) ).toBe( expected );
	} );
} );
