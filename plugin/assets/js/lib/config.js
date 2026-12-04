/**
 * Reads and re-checks a viewer's configuration from its JSON data block.
 *
 * The server has already validated everything. The browser checks again
 * because stored data is re-validated on read (CLAUDE.md, "Data integrity"),
 * and a damaged page should fail clearly rather than half-work.
 *
 * @module lib/config
 */

import { usableLocale } from './format.js';

/**
 * A map tile provider.
 *
 * @typedef {Object} TileProvider
 * @property {string} label       Name shown in the layer switcher.
 * @property {string} url         Tile URL template.
 * @property {string} attribution Credit: plain text and links, checked by the server when saved.
 * @property {number} maxZoom     Highest zoom level.
 */

/**
 * Display settings for one viewer.
 *
 * @typedef {Object} ViewerSettings
 * @property {string}              color            Track colour, #rgb or #rrggbb.
 * @property {number}              width            Track line width in pixels.
 * @property {number}              mapHeight        Map height in pixels.
 * @property {string}              tiles            Key of the initial tile provider.
 * @property {'km'|'mi'}           distanceUnit     Distance unit.
 * @property {'m'|'ft'}            elevationUnit    Elevation unit.
 * @property {number}              minElevationSpan Smallest elevation range shown on the chart.
 * @property {boolean}             chart            Show the chart.
 * @property {boolean}             stats            Show the statistics.
 * @property {boolean}             download         Show the download link.
 * @property {'dots'|'pins'}       markers          Marker style.
 * @property {'modifier'|'direct'} scroll           Wheel and touch behaviour over the map.
 * @property {boolean}             gradient         Colour the chart by gradient.
 * @property {boolean}             gradientTrack    Colour the map track by gradient.
 * @property {boolean}             distanceMarkers  Show distance markers on the track.
 * @property {boolean}             arrows           Show direction arrows on the track.
 * @property {boolean}             unitSwitch       Show the km / mi button.
 */

/**
 * Everything a viewer needs from the server.
 *
 * @typedef {Object} ViewerConfig
 * @property {{url: string, title: string}} file     The GPX file.
 * @property {ViewerSettings}               settings Display settings.
 * @property {Record<string, TileProvider>} tiles    Tile providers by key.
 * @property {string}                       locale   BCP 47 language tag.
 * @property {boolean}                      isEditor Whether to show editor notices.
 * @property {Record<string, string>}       strings  Translated text.
 */

/**
 * Everything a Trip overview map needs from the server: the same as a
 * viewer, with its rides in place of one file (trip overview design note).
 *
 * @typedef {Object} OverviewConfig
 * @property {Array<{url: string, title: string}>} rides    The rides, in order.
 * @property {ViewerSettings}                      settings Display settings.
 * @property {Record<string, TileProvider>}        tiles    Tile providers by key.
 * @property {string}                              locale   BCP 47 language tag.
 * @property {boolean}                             isEditor Whether to show editor notices.
 * @property {Record<string, string>}              strings  Translated text.
 */

/**
 * The built-in track colour: the server's Schema default, and the
 * stylesheet's --spr-routes-track-color (tests/js/unit/compat/server-limits.test.js
 * keeps the three equal; security review SR-39).
 */
export const DEFAULT_TRACK_COLOUR = '#8b008b';

/** Most rides a Trip overview map shows; the server's MapInspector::MAX_RIDES. */
export const MAX_RIDES = 100;

/**
 * Whether a value is a plain object.
 *
 * @param {unknown} value Value to test.
 * @return {value is Record<string, unknown>} True for non-null, non-array objects.
 */
function isRecord( value ) {
	return (
		typeof value === 'object' && value !== null && ! Array.isArray( value )
	);
}

/**
 * Throws a configuration error.
 *
 * @param {string} problem What is wrong.
 * @return {never} Never returns.
 * @throws {Error} Always.
 */
function invalid( problem ) {
	throw new Error( `Invalid viewer configuration: ${ problem }.` );
}

/**
 * Reads a string field.
 *
 * @param {Record<string, unknown>} object Source object.
 * @param {string}                  key    Field name.
 * @return {string} The value.
 * @throws {Error} If the field is not text.
 */
function string( object, key ) {
	const value = object[ key ];

	return typeof value === 'string'
		? value
		: invalid( `${ key } must be text` );
}

/**
 * Reads a whole-number field within a range.
 *
 * @param {Record<string, unknown>} object Source object.
 * @param {string}                  key    Field name.
 * @param {number}                  min    Smallest allowed value.
 * @param {number}                  max    Largest allowed value.
 * @return {number} The value.
 * @throws {Error} If the field is not a whole number in the range.
 */
function integer( object, key, min, max ) {
	const value = object[ key ];

	return Number.isInteger( value ) &&
		/** @type {number} */ ( value ) >= min &&
		/** @type {number} */ ( value ) <= max
		? /** @type {number} */ ( value )
		: invalid(
				`${ key } must be a whole number from ${ min } to ${ max }`
			);
}

/**
 * Reads a boolean field.
 *
 * @param {Record<string, unknown>} object Source object.
 * @param {string}                  key    Field name.
 * @return {boolean} The value.
 * @throws {Error} If the field is not true or false.
 */
function flag( object, key ) {
	const value = object[ key ];

	return typeof value === 'boolean'
		? value
		: invalid( `${ key } must be true or false` );
}

/**
 * Reads a field that must be one of a list.
 *
 * @template {string} T
 * @param {Record<string, unknown>} object  Source object.
 * @param {string}                  key     Field name.
 * @param {readonly T[]}            choices Allowed values.
 * @return {T} The value.
 * @throws {Error} If the field is not one of the choices.
 */
function oneOf( object, key, choices ) {
	const value = object[ key ];

	return choices.includes( /** @type {T} */ ( value ) )
		? /** @type {T} */ ( value )
		: invalid( `${ key } must be one of ${ choices.join( ', ' ) }` );
}

/**
 * Reads a nested object field.
 *
 * @param {Record<string, unknown>} object Source object.
 * @param {string}                  key    Field name.
 * @return {Record<string, unknown>} The nested object.
 * @throws {Error} If the field is not an object.
 */
function record( object, key ) {
	const value = object[ key ];

	return isRecord( value ) ? value : invalid( `${ key } must be an object` );
}

/**
 * Reads and checks the tile providers.
 *
 * Shared with the GPX Files page, whose preview map uses the same providers
 * (code review CR-27).
 *
 * @param {Record<string, unknown>} rawTiles Providers by key, as sent by the server.
 * @return {Record<string, TileProvider>} The providers.
 * @throws {Error} If any provider is invalid.
 */
export function readTileProviders( rawTiles ) {
	/** @type {Record<string, TileProvider>} */
	const tiles = {};

	for ( const [ key, value ] of Object.entries( rawTiles ) ) {
		const provider = isRecord( value )
			? value
			: invalid( `tile provider ${ key }` );
		const url = string( provider, 'url' );

		// The same rule as the server's: https, and {z}, {x} and {y} (CR-31).
		if (
			! /^https:\/\/[^\s"'<>]+$/.test( url ) ||
			! [ '{z}', '{x}', '{y}' ].every( ( part ) => url.includes( part ) )
		) {
			invalid(
				`tile provider ${ key } must use an https URL with {z}, {x} and {y}`
			);
		}

		tiles[ key ] = {
			label: string( provider, 'label' ),
			url,
			attribution: string( provider, 'attribution' ),
			maxZoom: integer( provider, 'maxZoom', 1, 22 ),
		};
	}

	return tiles;
}

/**
 * Parses a configuration's JSON into an object.
 *
 * @param {string} json Contents of a JSON data block.
 * @return {Record<string, unknown>} The object.
 * @throws {Error} If the JSON is malformed or not an object.
 */
function parseObject( json ) {
	/** @type {unknown} */
	let raw;

	try {
		raw = JSON.parse( json );
	} catch {
		invalid( 'not valid JSON' );
	}

	return isRecord( raw ) ? raw : invalid( 'not an object' );
}

/**
 * Reads a GPX file's web address.
 *
 * @param {Record<string, unknown>} object Source object.
 * @param {string}                  what   What the address is of, for the error message.
 * @return {string} The address.
 * @throws {Error} If it is not a web address.
 */
function fileUrl( object, what ) {
	const url = string( object, 'url' );

	return /^(https?:)?\/\//.test( url )
		? url
		: invalid( `${ what } url must be a web address` );
}

/**
 * Reads the translated strings every map on a page shares: the viewer
 * module's data, which WordPress prints once per page (security review
 * SR-31). Anything unreadable gives no strings, so maps fall back to their
 * built-in wording rather than fail.
 *
 * @param {string} json Contents of the module's data block.
 * @return {Record<string, string>} The strings that are text.
 */
export function readSharedStrings( json ) {
	/** @type {unknown} */
	let raw = null;

	try {
		raw = JSON.parse( json );
	} catch {
		return {};
	}

	/** @type {Record<string, string>} */
	const strings = {};
	const found = isRecord( raw ) ? raw.strings : null;

	if ( isRecord( found ) ) {
		for ( const [ key, value ] of Object.entries( found ) ) {
			if ( typeof value === 'string' ) {
				strings[ key ] = value;
			}
		}
	}

	return strings;
}

/**
 * The viewer module's translated strings, from the data block WordPress
 * prints once per page (security review SR-31). Only a JSON script element
 * with the block's id counts, so an element with the same id in a post's
 * content can't stand in for it.
 *
 * @param {Document} doc The page.
 * @return {Record<string, string>} The strings, or none if the block is missing or broken.
 */
export function sharedStringsIn( doc ) {
	return readSharedStrings(
		doc.querySelector(
			'script[type="application/json"]#wp-script-module-data-sprocketry-routes-viewer'
		)?.textContent ?? ''
	);
}

/**
 * Reads the parts every viewer and Trip overview map share.
 *
 * @param {Record<string, unknown>} raw    The parsed configuration.
 * @param {Record<string, string>}  shared The page's shared strings, used when the configuration has none.
 * @return {Omit<ViewerConfig, 'file'>} The shared parts.
 * @throws {Error} If any of them is missing or invalid.
 */
function readShared( raw, shared ) {
	const settings = record( raw, 'settings' );
	const tiles = readTileProviders( record( raw, 'tiles' ) );

	/** @type {Record<string, string>} */
	let strings = shared;

	if ( raw.strings !== undefined ) {
		const rawStrings = record( raw, 'strings' );

		strings = {};

		for ( const key of Object.keys( rawStrings ) ) {
			strings[ key ] = string( rawStrings, key );
		}
	}

	const color = string( settings, 'color' );

	if ( ! /^#(?:[0-9a-f]{3}){1,2}$/.test( color ) ) {
		invalid( 'color must be #rgb or #rrggbb' );
	}

	const tilesKey = oneOf( settings, 'tiles', Object.keys( tiles ) );

	return {
		settings: {
			color,
			width: integer( settings, 'width', 1, 20 ),
			mapHeight: integer( settings, 'mapHeight', 150, 1200 ),
			tiles: tilesKey,
			distanceUnit: oneOf(
				settings,
				'distanceUnit',
				/** @type {const} */ ( [ 'km', 'mi' ] )
			),
			elevationUnit: oneOf(
				settings,
				'elevationUnit',
				/** @type {const} */ ( [ 'm', 'ft' ] )
			),
			minElevationSpan: integer( settings, 'minElevationSpan', 1, 1000 ),
			chart: flag( settings, 'chart' ),
			stats: flag( settings, 'stats' ),
			download: flag( settings, 'download' ),
			markers: oneOf(
				settings,
				'markers',
				/** @type {const} */ ( [ 'dots', 'pins' ] )
			),
			scroll: oneOf(
				settings,
				'scroll',
				/** @type {const} */ ( [ 'modifier', 'direct' ] )
			),
			gradient: flag( settings, 'gradient' ),
			gradientTrack: flag( settings, 'gradientTrack' ),
			distanceMarkers: flag( settings, 'distanceMarkers' ),
			arrows: flag( settings, 'arrows' ),
			unitSwitch: flag( settings, 'unitSwitch' ),
		},
		tiles,
		locale: usableLocale( string( raw, 'locale' ) ),
		isEditor: flag( raw, 'isEditor' ),
		strings,
	};
}

/**
 * Parses and validates a viewer's configuration.
 *
 * @param {string}                 json      Contents of the viewer's JSON data block.
 * @param {Record<string, string>} [strings] The page's shared strings (readSharedStrings).
 * @return {ViewerConfig} The configuration.
 * @throws {Error} If the JSON is malformed or any field is missing or invalid.
 */
export function readConfig( json, strings = {} ) {
	const raw = parseObject( json );
	const file = record( raw, 'file' );
	const shared = readShared( raw, strings );

	return {
		file: { url: fileUrl( file, 'file' ), title: string( file, 'title' ) },
		...shared,
	};
}

/**
 * Parses and validates a Trip overview map's configuration.
 *
 * @param {string}                 json      Contents of the overview's JSON data block.
 * @param {Record<string, string>} [strings] The page's shared strings (readSharedStrings).
 * @return {OverviewConfig} The configuration.
 * @throws {Error} If the JSON is malformed, there are no rides or too many, or any field is missing or invalid.
 */
export function readOverviewConfig( json, strings = {} ) {
	const raw = parseObject( json );
	const rides = raw.rides;

	if (
		! Array.isArray( rides ) ||
		rides.length < 1 ||
		rides.length > MAX_RIDES
	) {
		invalid( `rides must list 1 to ${ MAX_RIDES } rides` );
	}

	const shared = readShared( raw, strings );

	return {
		rides: /** @type {unknown[]} */ ( rides ).map( ( value, index ) => {
			const ride = isRecord( value )
				? value
				: invalid( `ride ${ index }` );

			return {
				url: fileUrl( ride, `ride ${ index }` ),
				title: string( ride, 'title' ),
			};
		} ),
		...shared,
	};
}

/**
 * Applies the theme's adjustments to the track's colour and width.
 *
 * The server writes both as custom properties on each map, from the
 * settings (CLAUDE.md, "Settings"), so a theme can change them with its own
 * CSS. A value the theme sets is used only if it is valid; anything else
 * leaves the setting as it is (code review CR-10).
 *
 * @param {ViewerSettings}           settings Settings from the server.
 * @param {(name: string) => string} read     Reads a custom property of the map, e.g. from getComputedStyle().
 * @return {ViewerSettings} The settings with any valid adjustments.
 */
export function withThemeOverrides( settings, read ) {
	const color = read( '--spr-routes-track-color' ).trim().toLowerCase();
	const width = /^(\d{1,2})px$/.exec(
		read( '--spr-routes-track-width' ).trim()
	);
	const pixels = Number( width?.[ 1 ] );

	return {
		...settings,
		color: /^#(?:[0-9a-f]{3}){1,2}$/.test( color ) ? color : settings.color,
		width: pixels >= 1 && pixels <= 20 ? pixels : settings.width,
	};
}
