/**
 * GPX writer and upload payload.
 *
 * serializeGpx() produces exactly the GPX 1.1 text the server writes
 * (plugin/src/Gpx/GpxWriter.php), so the preview can show the saved file's
 * size. Both sides are tested against the same expected file
 * (tests/fixtures/writer/). Only the track name, segments, each point's
 * latitude, longitude, elevation and time, and waypoints are written: nothing
 * else from the original file passes through.
 *
 * Values are written from their original text (see lib/gpx.js, keepText), so
 * kept points are saved exactly as they were.
 *
 * @module lib/gpx-write
 */

/** @typedef {import('./gpx.js').Track} Track */
/** @typedef {import('./gpx.js').TrackPoint} TrackPoint */

/**
 * Escapes text for XML, as PHP's htmlspecialchars( ENT_XML1 | ENT_QUOTES ) does.
 *
 * @param {string} text Plain text.
 * @return {string} Escaped text.
 */
export function escapeXml( text ) {
	return text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /"/g, '&quot;' )
		.replace( /'/g, '&apos;' );
}

/**
 * Original text of a point's values, falling back to the numbers.
 *
 * @param {TrackPoint} point Point.
 * @return {{lat: string, lon: string, ele: string|null, time: string|null}} Values as text.
 */
function pointText( point ) {
	return (
		point.text ?? {
			lat: String( point.lat ),
			lon: String( point.lon ),
			ele: point.ele === null ? null : String( point.ele ),
			time:
				point.time === null
					? null
					: new Date( point.time ).toISOString(),
		}
	);
}

/**
 * Writes a track as GPX 1.1 text.
 *
 * @param {Track}  track Track (values are taken from their original text when present).
 * @param {string} name  Track name to write.
 * @return {string} GPX text.
 */
export function serializeGpx( track, name ) {
	const lines = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<gpx version="1.1" creator="Sprocketry Routes" xmlns="http://www.topografix.com/GPX/1/1">',
	];

	for ( const waypoint of track.waypoints ) {
		const lat = waypoint.text?.lat ?? String( waypoint.lat );
		const lon = waypoint.text?.lon ?? String( waypoint.lon );
		const label =
			waypoint.name === ''
				? ''
				: `<name>${ escapeXml( waypoint.name ) }</name>`;

		lines.push(
			`  <wpt lat="${ escapeXml( lat ) }" lon="${ escapeXml(
				lon
			) }">${ label }</wpt>`
		);
	}

	lines.push( '  <trk>' );

	if ( name !== '' ) {
		lines.push( `    <name>${ escapeXml( name ) }</name>` );
	}

	for ( const segment of track.segments ) {
		lines.push( '    <trkseg>' );

		for ( const point of segment ) {
			const text = pointText( point );
			const ele =
				text.ele === null
					? ''
					: `<ele>${ escapeXml( text.ele ) }</ele>`;
			const time =
				text.time === null
					? ''
					: `<time>${ escapeXml( text.time ) }</time>`;

			lines.push(
				`      <trkpt lat="${ escapeXml( text.lat ) }" lon="${ escapeXml(
					text.lon
				) }">${ ele }${ time }</trkpt>`
			);
		}

		lines.push( '    </trkseg>' );
	}

	lines.push( '  </trk>', '</gpx>', '' );

	return lines.join( '\n' );
}

/**
 * Size of text in bytes when saved as UTF-8.
 *
 * @param {string} text Text.
 * @return {number} Bytes.
 */
export function byteLength( text ) {
	return new TextEncoder().encode( text ).length;
}

/**
 * The track data sent to the server to save.
 *
 * @typedef {Object} TrackPayload
 * @property {Array<Array<[string, string, string|null, string|null]>>} segments  Points as [lat, lon, ele, time] text.
 * @property {Array<[string, string, string]>}                          waypoints Waypoints as [lat, lon, name].
 */

/**
 * Builds the track part of a save request.
 *
 * @param {Track} track Track to save.
 * @return {TrackPayload} Payload.
 */
export function toPayload( track ) {
	return {
		segments: track.segments.map( ( segment ) =>
			segment.map( ( point ) => {
				const text = pointText( point );

				return [ text.lat, text.lon, text.ele, text.time ];
			} )
		),
		waypoints: track.waypoints.map( ( waypoint ) => [
			waypoint.text?.lat ?? String( waypoint.lat ),
			waypoint.text?.lon ?? String( waypoint.lon ),
			waypoint.name,
		] ),
	};
}
