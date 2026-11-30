/**
 * Builders for GPX test documents.
 */

/**
 * A point for a test GPX document.
 *
 * @typedef {Object} TestPoint
 * @property {number|string}      lat    Latitude (a string allows invalid values).
 * @property {number|string}      lon    Longitude.
 * @property {number|string|null} [ele]  Elevation, omitted when null or undefined.
 * @property {string|null}        [time] ISO time, omitted when null or undefined.
 */

/**
 * Renders points as GPX point elements.
 *
 * @param {string}      tag    Element name, e.g. "trkpt".
 * @param {TestPoint[]} points Points.
 * @return {string} XML.
 */
export function pointsXml( tag, points ) {
	return points
		.map(
			( point ) =>
				`<${ tag } lat="${ point.lat }" lon="${ point.lon }">` +
				( point.ele === undefined || point.ele === null
					? ''
					: `<ele>${ point.ele }</ele>` ) +
				( point.time === undefined || point.time === null
					? ''
					: `<time>${ point.time }</time>` ) +
				`</${ tag }>`
		)
		.join( '' );
}

/**
 * Builds a GPX 1.1 document with one track.
 *
 * @param {TestPoint[][]} segments Track segments.
 * @param {string}        [extra]  Extra XML inside <gpx> (waypoints, routes).
 * @param {string}        [name]   Track name.
 * @return {string} GPX text.
 */
export function gpxTrack( segments, extra = '', name = 'Test ride' ) {
	const body = segments
		.map(
			( segment ) => `<trkseg>${ pointsXml( 'trkpt', segment ) }</trkseg>`
		)
		.join( '' );

	return (
		'<?xml version="1.0" encoding="UTF-8"?>' +
		'<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">' +
		extra +
		`<trk><name>${ name }</name>${ body }</trk></gpx>`
	);
}
