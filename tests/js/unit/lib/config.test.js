/**
 * Unit tests for lib/config.js.
 */

import { describe, expect, it } from 'vitest';

import {
	MAX_RIDES,
	readConfig,
	readOverviewConfig,
	readSharedStrings,
	sharedStringsIn,
	withThemeOverrides,
} from '../../../../plugin/assets/js/lib/config.js';

/**
 * A valid configuration object, as the server writes it.
 *
 * @return {Record<string, Record<string, unknown> | string | boolean>} Configuration.
 */
export function validConfig() {
	return {
		file: {
			url: 'https://example.test/gpx/taiwan/loop.gpx',
			title: 'loop',
		},
		settings: {
			color: '#00ff00',
			width: 5,
			mapHeight: 400,
			tiles: 'osm',
			distanceUnit: 'km',
			elevationUnit: 'm',
			minElevationSpan: 10,
			chart: true,
			stats: true,
			download: true,
			markers: 'dots',
			scroll: 'modifier',
			gradient: true,
			gradientTrack: false,
			distanceMarkers: true,
			arrows: true,
			unitSwitch: true,
		},
		tiles: {
			osm: {
				label: 'OpenStreetMap',
				url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
				attribution: '&copy; OpenStreetMap',
				maxZoom: 19,
			},
		},
		locale: 'en-AU',
		isEditor: false,
		strings: { unavailable: 'This route map is unavailable.' },
	};
}

/* eslint-disable jsdoc/reject-any-type -- Tests break the configuration on purpose, so its type must be loose. */
/**
 * Applies a change to a fresh valid configuration and serialises it.
 *
 * @param {(config: any) => void} change Mutation.
 * @return {string} JSON.
 */
function changed( change ) {
	const config = validConfig();
	change( config );
	return JSON.stringify( config );
}
/* eslint-enable jsdoc/reject-any-type */

// Security review SR-31: the strings travel once per page, not in every map.
describe( 'readSharedStrings', () => {
	it( "reads the strings from the viewer module's data", () => {
		expect(
			readSharedStrings(
				JSON.stringify( { strings: { chartLabel: 'Chart', bad: 5 } } )
			)
		).toEqual( { chartLabel: 'Chart' } );
	} );

	it.each( [ '', '{not json', '[]', '{"strings": 5}' ] )(
		'gives no strings for %j',
		( json ) => {
			expect( readSharedStrings( json ) ).toEqual( {} );
		}
	);

	it( 'gives the shared strings to a map whose configuration has none', () => {
		const { strings, ...rest } = validConfig();

		expect( strings ).toBeDefined();
		expect(
			readConfig( JSON.stringify( rest ), { chartLabel: 'Chart' } )
				.strings
		).toEqual( { chartLabel: 'Chart' } );
	} );
} );

describe( 'sharedStringsIn', () => {
	it( 'reads the data block WordPress prints, not a post element with its id', () => {
		const doc = document.implementation.createHTMLDocument( 'test' );

		// An author can give an element in post content the same id; it comes
		// first on a page that lists several posts.
		doc.body.innerHTML = `<div id="wp-script-module-data-sprocketry-routes-viewer">{"strings":{"chartLabel":"Planted"}}</div>
			<script type="application/json" id="wp-script-module-data-sprocketry-routes-viewer">{"strings":{"chartLabel":"Chart"}}</script>`;

		expect( sharedStringsIn( doc ) ).toEqual( { chartLabel: 'Chart' } );
	} );

	it( 'gives no strings when the block is missing', () => {
		expect(
			sharedStringsIn( document.implementation.createHTMLDocument( '' ) )
		).toEqual( {} );
	} );
} );

describe( 'readConfig', () => {
	it( 'reads a valid configuration', () => {
		expect( readConfig( JSON.stringify( validConfig() ) ) ).toEqual(
			validConfig()
		);
	} );

	it( 'falls back to English for a locale the browser cannot use (CR-07)', () => {
		expect(
			readConfig(
				changed( ( c ) => {
					c.locale = 'pt-PT-ao90';
				} )
			).locale
		).toBe( 'en' );
	} );

	it( 'reads pins and direct scrolling (settings release criteria 6 and 7)', () => {
		const config = readConfig(
			changed( ( c ) => {
				c.settings.markers = 'pins';
				c.settings.scroll = 'direct';
			} )
		);

		expect( config.settings.markers ).toBe( 'pins' );
		expect( config.settings.scroll ).toBe( 'direct' );
	} );

	it( 'reads an added provider with its key filled in (criterion 9)', () => {
		const config = readConfig(
			changed( ( c ) => {
				c.tiles.thunderforest = {
					label: 'OpenCycleMap',
					url: 'https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey=abc123',
					attribution:
						'Maps &copy; <a href="https://www.thunderforest.com">Thunderforest</a>',
					maxZoom: 22,
				};
				c.settings.tiles = 'thunderforest';
			} )
		);

		expect( config.settings.tiles ).toBe( 'thunderforest' );
		expect( Object.keys( config.tiles ) ).toEqual( [
			'osm',
			'thunderforest',
		] );
	} );

	it( 'accepts protocol-relative file URLs', () => {
		const json = changed(
			( c ) => ( c.file.url = '//example.test/gpx/a.gpx' )
		);

		expect( readConfig( json ).file.url ).toBe(
			'//example.test/gpx/a.gpx'
		);
	} );

	it.each( [
		[ 'malformed JSON', '{', 'not valid JSON' ],
		[ 'an array', '[]', 'not an object' ],
		[
			'missing settings',
			changed( ( c ) => delete c.settings ),
			'settings must be an object',
		],
		[
			'a script file URL',
			changed( ( c ) => ( c.file.url = 'javascript:alert(1)' ) ),
			'file url',
		],
		[
			'a non-hex colour',
			changed( ( c ) => ( c.settings.color = 'red' ) ),
			'color',
		],
		[
			'a width out of range',
			changed( ( c ) => ( c.settings.width = 21 ) ),
			'width',
		],
		[
			'a fractional height',
			changed( ( c ) => ( c.settings.mapHeight = 400.5 ) ),
			'mapHeight',
		],
		[
			'an unknown unit',
			changed( ( c ) => ( c.settings.distanceUnit = 'nm' ) ),
			'distanceUnit',
		],
		[
			'an unknown tile provider',
			changed( ( c ) => ( c.settings.tiles = 'google' ) ),
			'tiles',
		],
		[
			'an unknown marker style',
			changed( ( c ) => ( c.settings.markers = 'flags' ) ),
			'markers',
		],
		[
			'an unknown scroll mode',
			changed( ( c ) => ( c.settings.scroll = 'always' ) ),
			'scroll',
		],
		[
			'a text flag',
			changed( ( c ) => ( c.settings.chart = 'yes' ) ),
			'chart',
		],
		[ 'a missing title', changed( ( c ) => delete c.file.title ), 'title' ],
		[
			'an http tile URL',
			changed(
				( c ) => ( c.tiles.osm.url = 'http://t/{z}/{x}/{y}.png' )
			),
			'https',
		],
		[
			'a tile URL without {x} (code review CR-31)',
			changed( ( c ) => ( c.tiles.osm.url = 'https://t/{z}/{y}.png' ) ),
			'{z}, {x} and {y}',
		],
		[
			'a broken provider',
			changed( ( c ) => ( c.tiles.osm = 'x' ) ),
			'tile provider osm',
		],
		[
			'a non-text string',
			changed( ( c ) => ( c.strings.unavailable = 5 ) ),
			'unavailable',
		],
		[
			'a missing editor flag',
			changed( ( c ) => delete c.isEditor ),
			'isEditor',
		],
	] )( 'rejects %s', ( _label, json, problem ) => {
		expect( () => readConfig( json ) ).toThrow( problem );
	} );
} );

// Code review CR-10: the theme may adjust the track's colour and width
// through the custom properties the server sets on each map.
describe( 'readOverviewConfig (trip overview design note)', () => {
	/**
	 * A valid overview configuration: the viewer's, with rides for the file.
	 *
	 * @param {unknown} rides The rides.
	 * @return {string} JSON.
	 */
	const overview = ( rides ) => {
		const { file, ...shared } = validConfig();

		void file;

		return JSON.stringify( { ...shared, rides } );
	};

	it( 'reads the rides and the shared settings', () => {
		const config = readOverviewConfig(
			overview( [
				{ url: 'https://example.test/gpx/t/a.gpx', title: 'a' },
				{ url: '//example.test/gpx/t/b.gpx', title: 'b <i>' },
			] )
		);

		expect( config.rides ).toEqual( [
			{ url: 'https://example.test/gpx/t/a.gpx', title: 'a' },
			{ url: '//example.test/gpx/t/b.gpx', title: 'b <i>' },
		] );
		expect( config.settings.distanceUnit ).toBe( 'km' );
		expect( config.tiles.osm?.maxZoom ).toBe( 19 );
		expect( config ).not.toHaveProperty( 'file' );
	} );

	it( 'accepts up to the most rides an overview shows', () => {
		const rides = Array.from( { length: MAX_RIDES }, ( _value, i ) => ( {
			url: `https://example.test/${ i }.gpx`,
			title: String( i ),
		} ) );

		expect( MAX_RIDES ).toBe( 100 );
		expect( readOverviewConfig( overview( rides ) ).rides ).toHaveLength(
			100
		);
		expect( () =>
			readOverviewConfig(
				overview( [
					...rides,
					{ url: 'https://x.test/a.gpx', title: 'x' },
				] )
			)
		).toThrow( 'rides must list 1 to 100 rides' );
	} );

	it.each( [
		[ 'no rides', [], 'rides must list 1 to 100 rides' ],
		[ 'rides not a list', { a: 1 }, 'rides must list' ],
		[ 'a ride not an object', [ 'a.gpx' ], 'ride 0' ],
		[
			'a script address',

			[ { url: 'javascript:alert(1)', title: 'x' } ],
			'ride 0 url must be a web address',
		],
		[
			'a title that is not text',
			[ { url: 'https://example.test/a.gpx', title: 3 } ],
			'title must be text',
		],
	] )( 'refuses %s', ( _name, rides, message ) => {
		expect( () => readOverviewConfig( overview( rides ) ) ).toThrow(
			message
		);
	} );

	it( 'refuses broken JSON and invalid shared settings', () => {
		expect( () => readOverviewConfig( '[' ) ).toThrow( 'not valid JSON' );
		expect( () => readOverviewConfig( '[]' ) ).toThrow( 'not an object' );
		expect( () =>
			readOverviewConfig(
				JSON.stringify( {
					...JSON.parse(
						overview( [
							{ url: 'https://e.test/a.gpx', title: 'a' },
						] )
					),
					locale: 3,
				} )
			)
		).toThrow( 'locale must be text' );
	} );
} );

describe( 'withThemeOverrides', () => {
	const settings = readConfig( JSON.stringify( validConfig() ) ).settings;

	it( 'keeps the settings when the properties match them or are absent', () => {
		expect( withThemeOverrides( settings, () => '' ) ).toEqual( settings );
	} );

	it( 'takes a valid colour and width from the theme', () => {
		const values = /** @type {Record<string, string>} */ ( {
			'--spr-routes-track-color': ' #123456 ',
			'--spr-routes-track-width': '7px',
		} );
		const themed = withThemeOverrides(
			settings,
			( name ) => values[ name ] ?? ''
		);

		expect( themed.color ).toBe( '#123456' );
		expect( themed.width ).toBe( 7 );
	} );

	it.each( [
		[ 'red', '0px' ],
		[ 'url(x)', '99px' ],
		[ '#12345', 'wide' ],
	] )( 'ignores %j and %j', ( color, width ) => {
		const values = /** @type {Record<string, string>} */ ( {
			'--spr-routes-track-color': color,
			'--spr-routes-track-width': width,
		} );
		const themed = withThemeOverrides(
			settings,
			( name ) => values[ name ] ?? ''
		);

		expect( themed.color ).toBe( settings.color );
		expect( themed.width ).toBe( settings.width );
	} );
} );
