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
 * @property {number}      lat  Latitude in decimal degrees.
 * @property {number}      lon  Longitude in decimal degrees.
 * @property {number|null} ele  Elevation in metres, or null if absent or unreadable.
 * @property {number|null} time Time in milliseconds since 1970, or null if absent or unreadable.
 */

/**
 * A waypoint shown as a marker.
 *
 * @typedef {Object} Waypoint
 * @property {number} lat  Latitude in decimal degrees.
 * @property {number} lon  Longitude in decimal degrees.
 * @property {string} name Name as plain text (may be empty).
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
	 * @param {string}                                                  message Explanation for editors.
	 */
	constructor( code, message ) {
		super( message );
		this.name = 'GpxError';
		/** Machine-readable reason. */
		this.code = code;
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
 * Reads a finite number from text.
 *
 * @param {string} text Text to read.
 * @return {number|null} The number, or null if the text is empty or not a finite number.
 */
function readNumber( text ) {
	if ( text === '' ) {
		return null;
	}

	const value = Number( text );

	return Number.isFinite( value ) ? value : null;
}

/**
 * Reads a GPX timestamp.
 *
 * Only ISO 8601 date-times are accepted, so that odd formats are reported as
 * missing rather than guessed.
 *
 * @param {string} text Text of a <time> element.
 * @return {number|null} Milliseconds since 1970, or null.
 */
function readTime( text ) {
	if (
		! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(
			text
		)
	) {
		return null;
	}

	const time = Date.parse( text );

	return Number.isNaN( time ) ? null : time;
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
			`point ${ index + 1 } has missing or out-of-range coordinates`
		);
	}

	return { lat, lon };
}

/**
 * Reads the points of a segment or route.
 *
 * @param {Element[]} elements Point elements.
 * @param {number}    offset   Index of the first element in the whole file.
 * @return {TrackPoint[]} Points.
 */
function readPoints( elements, offset ) {
	return elements.map( ( element, index ) => ( {
		...readCoordinates( element, offset + index ),
		ele: readNumber( childText( element, 'ele' ) ),
		time: readTime( childText( element, 'time' ) ),
	} ) );
}

/**
 * Parses GPX text.
 *
 * Tracks are used when the file has any track points; otherwise routes are
 * used, one segment per route. Waypoints with valid coordinates become
 * markers.
 *
 * @param {string}    text   Contents of a GPX file.
 * @param {DOMParser} parser XML parser (injectable for tests).
 * @return {Track} The track.
 * @throws {GpxError} If the file is not well-formed GPX, has invalid coordinates or fewer than two points.
 */
export function parseGpx( text, parser = new DOMParser() ) {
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

		segments.push( readPoints( group, offset ) );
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
			waypoints.push( { lat, lon, name: childText( wpt, 'name' ) } );
		}
	}

	return { name, segments, waypoints, emptySegments };
}
