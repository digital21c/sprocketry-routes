/**
 * GPX reader: turns GPX 1.0/1.1 text into plain track data.
 *
 * The plugin's own small reader, used instead of the Leaflet GPX add-on
 * (docs/decisions.md). It reads only what the viewer needs, validates as it
 * goes (CLAUDE.md, "Data integrity"), and never interprets file content as
 * HTML: all text is taken with textContent.
 *
 * @module lib/gpx
 */

import { isValidLatLon } from './geo.js';

/**
 * One point of a track or route.
 *
 * @typedef {Object} TrackPoint
 * @property {number}      lat    Latitude in decimal degrees.
 * @property {number}      lon    Longitude in decimal degrees.
 * @property {number|null} ele    Elevation in metres, or null if absent or unreadable.
 * @property {number|null} time   Time in milliseconds since 1970, or null if absent or unreadable.
 * @property {PointText}   [text] The values as written in the file (only when read with keepText).
 */

/**
 * The original text of a point's values, so a saved file keeps them exactly.
 *
 * Numbers are kept as plain decimals. A value the file wrote another way
 * (e.g. "2.5e1") is rewritten as a plain decimal of the same number.
 * Unreadable elevations and times are null, so they are dropped on save.
 *
 * @typedef {Object} PointText
 * @property {string}      lat  Latitude.
 * @property {string}      lon  Longitude.
 * @property {string|null} ele  Elevation, or null.
 * @property {string|null} time ISO 8601 time, or null.
 */

/**
 * Options for reading a file.
 *
 * @typedef {Object} ParseOptions
 * @property {boolean}   [keepText] Keep each value's original text (needed to save a file).
 * @property {DOMParser} [parser]   XML parser (injectable for tests).
 */

/**
 * A waypoint shown as a marker.
 *
 * @typedef {Object} Waypoint
 * @property {number}                     lat    Latitude in decimal degrees.
 * @property {number}                     lon    Longitude in decimal degrees.
 * @property {string}                     name   Name as plain text (may be empty).
 * @property {{lat: string, lon: string}} [text] Coordinates as written (only when read with keepText).
 */

/**
 * Everything the viewer needs from a GPX file.
 *
 * @typedef {Object} Track
 * @property {string}         name          Track name from the file, as plain text (may be empty).
 * @property {TrackPoint[][]} segments      Non-empty segments, in file order.
 * @property {Waypoint[]}     waypoints     Waypoints with valid coordinates.
 * @property {number}         emptySegments Number of segments skipped because they had no points.
 */

/**
 * Why a file could not be read.
 */
export class GpxError extends Error {
	/**
	 * Creates the error.
	 *
	 * @param {'malformed'|'not-gpx'|'bad-coordinate'|'too-few-points'} code    Machine-readable reason.
	 * @param {string}                                                  message Explanation for editors, in English (lib/reasons.js translates it).
	 * @param {number}                                                  [point] The bad point's number, counting from 1, for "bad-coordinate".
	 */
	constructor( code, message, point ) {
		super( message );
		this.name = 'GpxError';
		/** Machine-readable reason. */
		this.code = code;
		/** The bad point's number, counting from 1, if any. */
		this.point = point;
	}
}

/**
 * Direct children of an element with the given local name, in any namespace.
 *
 * GPX 1.0 and 1.1 use different namespaces, and some files use none, so
 * elements are matched by local name only.
 *
 * @param {Element} parent    Parent element.
 * @param {string}  localName Child element name, e.g. "trkseg".
 * @return {Element[]} Matching children in document order.
 */
function children( parent, localName ) {
	return Array.from( parent.children ).filter(
		( child ) => child.localName === localName
	);
}

/**
 * Trimmed text of the first direct child with the given name.
 *
 * @param {Element} parent    Parent element.
 * @param {string}  localName Child element name.
 * @return {string} Text content, or an empty string if there is no such child.
 */
function childText( parent, localName ) {
	return children( parent, localName )[ 0 ]?.textContent?.trim() ?? '';
}

/**
 * A number as GPX writes it: a decimal, optionally with an exponent. Other
 * forms JavaScript would accept, such as "0x1A" or "Infinity", are not
 * numbers in a GPX file (code review finding CR-28). Each digit can match
 * only one way, so a long malformed number is rejected in linear time
 * (security review SR-08).
 */
const NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Reads a finite number from text.
 *
 * @param {string} text Text to read.
 * @return {number|null} The number, or null if the text is empty or not a finite decimal number.
 */
function readNumber( text ) {
	if ( ! NUMBER_PATTERN.test( text ) ) {
		return null;
	}

	const value = Number( text );

	return Number.isFinite( value ) ? value : null;
}

/**
 * An ISO 8601 date-time: date, hours and minutes, optional seconds with up
 * to nine fraction digits, and an optional zone. The same limits as the
 * server's TrackPayloadReader::TIME.
 */
const TIME_PATTERN =
	/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-](\d{2}):?(\d{2}))?$/;

/**
 * Reads a GPX timestamp.
 *
 * Only real ISO 8601 date-times are accepted, so that odd formats are
 * reported as missing rather than guessed. Browsers roll impossible dates
 * over (30 February becomes 1 March); the server refuses them, so they are
 * refused here too (code review finding CR-03). A time without a zone is
 * read as UTC, the time GPX files record, not the reader's local time.
 *
 * @param {string} text Text of a <time> element.
 * @return {number|null} Milliseconds since 1970, or null.
 */
function readTime( text ) {
	const match = TIME_PATTERN.exec( text );

	if ( ! match ) {
		return null;
	}

	const [ year, month, day, hour, minute, second ] = match
		.slice( 1, 7 )
		.map( ( part ) => Number( part ?? 0 ) );
	const offsetHours = Number( match[ 8 ] ?? 0 );
	const offsetMinutes = Number( match[ 9 ] ?? 0 );
	const daysInMonth = new Date(
		Date.UTC( Number( year ), Number( month ), 0 )
	).getUTCDate();

	if (
		Number( month ) < 1 ||
		Number( month ) > 12 ||
		Number( day ) < 1 ||
		Number( day ) > daysInMonth ||
		Number( hour ) > 23 ||
		Number( minute ) > 59 ||
		Number( second ) > 59 ||
		offsetHours > 14 ||
		offsetMinutes > 59
	) {
		return null;
	}

	const time = Date.parse( match[ 7 ] === undefined ? `${ text }Z` : text );

	return Number.isNaN( time ) ? null : time;
}

/** Smallest elevation, in metres, too large for the server to save. */
const MAX_SAVED_ELEVATION = 1e6;

/**
 * A number as plain decimal text: the file's own text when it is already a
 * plain decimal, otherwise the number rewritten without an exponent.
 *
 * @param {string} text  Original text (trimmed).
 * @param {number} value The number it represents.
 * @return {string} Plain decimal text, e.g. "25.0330000".
 */
export function decimalText( text, value ) {
	// The server accepts at most 6 whole and 20 decimal digits (CR-28).
	if ( /^-?\d{1,6}(\.\d{1,20})?$/.test( text ) ) {
		return text;
	}

	const shortest = String( value );

	return /e/i.test( shortest )
		? value.toFixed( 15 ).replace( /\.?0+$/, '' )
		: shortest;
}

/**
 * Reads and validates the coordinates of a point element.
 *
 * @param {Element} element A trkpt, rtept or wpt element.
 * @param {number}  index   Position in the file, for the error message.
 * @return {{lat: number, lon: number}} Coordinates.
 * @throws {GpxError} If the coordinates are missing or out of range.
 */
function readCoordinates( element, index ) {
	const lat = readNumber( element.getAttribute( 'lat' )?.trim() ?? '' );
	const lon = readNumber( element.getAttribute( 'lon' )?.trim() ?? '' );

	if ( lat === null || lon === null || ! isValidLatLon( { lat, lon } ) ) {
		throw new GpxError(
			'bad-coordinate',
			`point ${ index + 1 } has missing or out-of-range coordinates`,
			index + 1
		);
	}

	return { lat, lon };
}

/**
 * Reads the points of a segment or route.
 *
 * @param {Element[]} elements Point elements.
 * @param {number}    offset   Index of the first element in the whole file.
 * @param {boolean}   keepText Whether to keep each value's original text.
 * @return {TrackPoint[]} Points.
 * @throws {GpxError} If a point has missing or out-of-range coordinates.
 */
function readPoints( elements, offset, keepText ) {
	return elements.map( ( element, index ) => {
		const { lat, lon } = readCoordinates( element, offset + index );
		const eleText = childText( element, 'ele' );
		const timeText = childText( element, 'time' );
		const ele = readNumber( eleText );
		const time = readTime( timeText );

		/** @type {TrackPoint} */
		const point = { lat, lon, ele, time };

		if ( keepText ) {
			point.text = {
				lat: decimalText(
					element.getAttribute( 'lat' )?.trim() ?? '',
					lat
				),
				lon: decimalText(
					element.getAttribute( 'lon' )?.trim() ?? '',
					lon
				),
				// The server takes at most 6 whole digits. A larger elevation
				// still raises the implausible-elevation warning, but is
				// dropped on save, as an unreadable time is (SR-32).
				ele:
					ele === null || Math.abs( ele ) >= MAX_SAVED_ELEVATION
						? null
						: decimalText( eleText, ele ),
				time: time === null ? null : timeText,
			};
		}

		return point;
	} );
}

/**
 * Parses GPX text.
 *
 * Tracks are used when the file has any track points; otherwise routes are
 * used, one segment per route. Waypoints with valid coordinates become
 * markers.
 *
 * @param {string}       text      Contents of a GPX file.
 * @param {ParseOptions} [options] Reading options.
 * @return {Track} The track.
 * @throws {GpxError} If the file is not well-formed GPX, has invalid coordinates or fewer than two points.
 */
export function parseGpx( text, options = {} ) {
	const keepText = options.keepText ?? false;
	const parser = options.parser ?? new DOMParser();
	const doc = parser.parseFromString( text, 'application/xml' );

	if ( doc.getElementsByTagName( 'parsererror' ).length > 0 ) {
		throw new GpxError( 'malformed', 'the file is not well-formed XML' );
	}

	const root = doc.documentElement;

	if ( root.localName !== 'gpx' ) {
		throw new GpxError( 'not-gpx', 'the file is not a GPX file' );
	}

	const tracks = children( root, 'trk' );
	const trackSegments = tracks.flatMap( ( trk ) =>
		children( trk, 'trkseg' )
	);
	const hasTrackPoints = trackSegments.some(
		( segment ) => children( segment, 'trkpt' ).length > 0
	);
	const routes = children( root, 'rte' );

	/** @type {Element[][]} */
	const pointGroups = hasTrackPoints
		? trackSegments.map( ( segment ) => children( segment, 'trkpt' ) )
		: routes.map( ( route ) => children( route, 'rtept' ) );

	/** @type {TrackPoint[][]} */
	const segments = [];
	let emptySegments = 0;
	let offset = 0;

	for ( const group of pointGroups ) {
		if ( group.length === 0 ) {
			emptySegments++;
			continue;
		}

		segments.push( readPoints( group, offset, keepText ) );
		offset += group.length;
	}

	if ( offset < 2 ) {
		throw new GpxError(
			'too-few-points',
			'the file has fewer than two track or route points'
		);
	}

	const named = hasTrackPoints ? tracks : routes;
	const metadata = children( root, 'metadata' )[ 0 ];
	const name =
		named
			.map( ( element ) => childText( element, 'name' ) )
			.find( Boolean ) ??
		( metadata ? childText( metadata, 'name' ) : '' );

	/** @type {Waypoint[]} */
	const waypoints = [];

	for ( const wpt of children( root, 'wpt' ) ) {
		const lat = readNumber( wpt.getAttribute( 'lat' )?.trim() ?? '' );
		const lon = readNumber( wpt.getAttribute( 'lon' )?.trim() ?? '' );

		// A broken waypoint is skipped rather than blocking the whole map.
		if ( lat !== null && lon !== null && isValidLatLon( { lat, lon } ) ) {
			/** @type {Waypoint} */
			const waypoint = { lat, lon, name: childText( wpt, 'name' ) };

			if ( keepText ) {
				waypoint.text = {
					lat: decimalText(
						wpt.getAttribute( 'lat' )?.trim() ?? '',
						lat
					),
					lon: decimalText(
						wpt.getAttribute( 'lon' )?.trim() ?? '',
						lon
					),
				};
			}

			waypoints.push( waypoint );
		}
	}

	return { name, segments, waypoints, emptySegments };
}
