/**
 * Unit tests for lib/names.js.
 */

import { describe, expect, it } from 'vitest';

import {
	fileNameProblem,
	minimalShortcode,
	suggestFileName,
	trackNameProblem,
} from '../../../../plugin/assets/js/lib/names.js';

describe( 'fileNameProblem', () => {
	it.each( [
		'2026-04-23_Kenting_Loop.gpx',
		'Kenting (day 8) é.GPX',
		'a.gpx',
		`${ 'a'.repeat( 196 ) }.gpx`,
	] )( 'allows %s', ( name ) => {
		expect( fileNameProblem( name ) ).toBeNull();
	} );

	it.each( [
		[ '', 'empty' ],
		[ `${ 'a'.repeat( 197 ) }.gpx`, 'too-long' ],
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

describe( 'minimalShortcode', () => {
	it( 'uses the category name, or the slug when the name would break the shortcode', () => {
		expect(
			minimalShortcode(
				'GPX Cycling Taiwan',
				'gpx-cycling-taiwan',
				'a.gpx'
			)
		).toBe( '[gpx-view category="GPX Cycling Taiwan" gpx-file="a.gpx"]' );
		expect( minimalShortcode( 'Say "hi" [1]', 'say-hi-1', 'a.gpx' ) ).toBe(
			'[gpx-view category="say-hi-1" gpx-file="a.gpx"]'
		);
	} );
} );
