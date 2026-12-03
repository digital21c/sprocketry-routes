/**
 * Unit tests for lib/names.js.
 */

import { describe, expect, it } from 'vitest';

import {
	fileNameProblem,
	suggestFileName,
	trackNameProblem,
} from '../../../../plugin/assets/js/lib/names.js';

describe( 'fileNameProblem', () => {
	it.each( [
		'2026-04-23_Kenting_Loop.gpx',
		'Kenting (day 8) é.GPX',
		'a.gpx',
		`${ 'a'.repeat( 196 ) }.gpx`,
		`${ 'é'.repeat( 125 ) }a.gpx`, // 255 bytes (code review CR-20).
	] )( 'allows %s', ( name ) => {
		expect( fileNameProblem( name ) ).toBeNull();
	} );

	it.each( [
		[ '', 'empty' ],
		[ `${ 'a'.repeat( 197 ) }.gpx`, 'too-long' ],
		[ `${ 'é'.repeat( 126 ) }.gpx`, 'too-many-bytes' ],
		[ 'ride.txt', 'extension' ],
		[ '../ride.gpx', 'characters' ],
		[ 'sub/ride.gpx', 'characters' ],
		[ '.hidden.gpx', 'characters' ],
		[ '<script>.gpx', 'characters' ],
		[ 'ride\u0000.gpx', 'characters' ],
		[ 'ride.php.gpx', 'script' ],
		[ 'ride.PHTML.gpx', 'script' ],
		[ 'ride.php7.gpx', 'script' ],
	] )( 'rejects %j as %s', ( name, problem ) => {
		expect( fileNameProblem( name ) ).toBe( problem );
	} );
} );

describe( 'suggestFileName', () => {
	it.each( [
		[ 'Morning Ride.gpx', 'Morning Ride.gpx' ],
		[ 'activity_123.GPX', 'activity_123.gpx' ],
		[ 'my/route?.gpx', 'my-route-.gpx' ],
		[ '...hidden.gpx', 'hidden.gpx' ],
		[ '.gpx', 'track.gpx' ],
		[ `${ 'x'.repeat( 300 ) }.gpx`, `${ 'x'.repeat( 196 ) }.gpx` ],
		[ `${ '台'.repeat( 100 ) }.gpx`, `${ '台'.repeat( 83 ) }.gpx` ],
	] )( 'turns %s into %s', ( original, suggested ) => {
		expect( suggestFileName( original ) ).toBe( suggested );
		expect( fileNameProblem( suggestFileName( original ) ) ).toBeNull();
	} );
} );

describe( 'trackNameProblem', () => {
	it( 'allows empty and ordinary names, including markup characters', () => {
		expect( trackNameProblem( '' ) ).toBeNull();
		expect( trackNameProblem( 'Kenting <Loop> & "friends"' ) ).toBeNull();
	} );

	it( 'rejects long names and control characters', () => {
		expect( trackNameProblem( 'x'.repeat( 201 ) ) ).toBe( 'too-long' );
		expect( trackNameProblem( 'tab\there' ) ).toBe( 'characters' );
	} );
} );
