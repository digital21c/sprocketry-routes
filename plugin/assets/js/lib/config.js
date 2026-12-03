/**
 * Reads and re-checks a viewer's configuration from its JSON data block.
 *
 * The server has already validated everything. The browser checks again
 * because stored data is re-validated on read (CLAUDE.md, "Data integrity"),
 * and a damaged page should fail clearly rather than half-work.
 *
 * @module lib/config
 */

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
 */
function record( object, key ) {
	const value = object[ key ];

	return isRecord( value ) ? value : invalid( `${ key } must be an object` );
}

/**
 * Parses and validates a configuration.
 *
 * @param {string} json Contents of the viewer's JSON data block.
 * @return {ViewerConfig} The configuration.
 * @throws {Error} If the JSON is malformed or any field is missing or invalid.
 */
export function readConfig( json ) {
	/** @type {unknown} */
	let raw;

	try {
		raw = JSON.parse( json );
	} catch {
		invalid( 'not valid JSON' );
	}

	if ( ! isRecord( raw ) ) {
		return invalid( 'not an object' );
	}

	const file = record( raw, 'file' );
	const settings = record( raw, 'settings' );
	const rawTiles = record( raw, 'tiles' );
	const rawStrings = record( raw, 'strings' );

	/** @type {Record<string, TileProvider>} */
	const tiles = {};

	for ( const [ key, value ] of Object.entries( rawTiles ) ) {
		const provider = isRecord( value )
			? value
			: invalid( `tile provider ${ key }` );
		const url = string( provider, 'url' );

		if ( ! /^https:\/\/[^\s"'<>]+\{z\}[^\s"'<>]*$/.test( url ) ) {
			invalid( `tile provider ${ key } must use an https URL with {z}` );
		}

		tiles[ key ] = {
			label: string( provider, 'label' ),
			url,
			attribution: string( provider, 'attribution' ),
			maxZoom: integer( provider, 'maxZoom', 1, 22 ),
		};
	}

	/** @type {Record<string, string>} */
	const strings = {};

	for ( const key of Object.keys( rawStrings ) ) {
		strings[ key ] = string( rawStrings, key );
	}

	const fileUrl = string( file, 'url' );

	if ( ! /^(https?:)?\/\//.test( fileUrl ) ) {
		invalid( 'file url must be a web address' );
	}

	const color = string( settings, 'color' );

	if ( ! /^#(?:[0-9a-f]{3}){1,2}$/.test( color ) ) {
		invalid( 'color must be #rgb or #rrggbb' );
	}

	const tilesKey = oneOf( settings, 'tiles', Object.keys( tiles ) );

	return {
		file: { url: fileUrl, title: string( file, 'title' ) },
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
		locale: string( raw, 'locale' ),
		isEditor: flag( raw, 'isEditor' ),
		strings,
	};
}
