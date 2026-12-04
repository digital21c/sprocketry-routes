/**
 * Positions along a track: distance markers, direction arrows, and the point
 * nearest the pointer on the map (viewer polish design note, sections 2B
 * and 2C).
 *
 * Pure geometry, so it is unit-tested without a map. The map module
 * converts between screen pixels and positions; this module never touches
 * Leaflet.
 *
 * @module lib/track-marks
 */

/** @typedef {import('./profile.js').ProfilePoint} ProfilePoint */

/**
 * Marker spacings to choose from, in units of the map's distance unit.
 */
const MARKER_STEPS = Object.freeze( [ 1, 2, 5, 10, 20, 50, 100, 200, 500 ] );

/**
 * A position on the track.
 *
 * @typedef {Object} TrackPosition
 * @property {number} distance Metres from the start.
 * @property {number} lat      Latitude.
 * @property {number} lon      Longitude.
 */

/**
 * The position at a distance along the route.
 *
 * Positions are interpolated between neighbouring points of the same
 * segment. A distance that falls exactly on the last point of a segment
 * takes the start of the next segment; the finish itself is outside.
 *
 * @param {ProfilePoint[]} points Route points.
 * @param {number}         metres Distance from the start.
 * @return {TrackPosition|null} The position, or null outside the route.
 */
export function positionAt( points, metres ) {
	// Bisection: the first point further along than the distance asked for.
	let low = 0;
	let high = points.length;

	while ( low < high ) {
		const middle = Math.floor( ( low + high ) / 2 );

		if (
			/** @type {ProfilePoint} */ ( points[ middle ] ).distance <= metres
		) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}

	const b = points[ low ];
	const a = points[ low - 1 ];

	// Between segments the distance does not grow, so a and b are in the same
	// segment whenever b is further along than a.
	if ( ! a || ! b || a.segment !== b.segment || metres < a.distance ) {
		return null;
	}

	const t = ( metres - a.distance ) / ( b.distance - a.distance );

	return {
		distance: metres,
		lat: a.lat + ( b.lat - a.lat ) * t,
		lon: a.lon + ( b.lon - a.lon ) * t,
	};
}

/**
 * The ground distance one map pixel covers at a latitude and zoom level, on
 * the Web Mercator maps every tile provider uses.
 *
 * @param {number} latitude Latitude in degrees.
 * @param {number} zoom     Map zoom level.
 * @return {number} Metres per pixel.
 */
export function metresPerPixel( latitude, zoom ) {
	// The equator's length, spread over 256 pixels at zoom 0.
	return (
		( 40075016.686 * Math.cos( ( latitude * Math.PI ) / 180 ) ) /
		2 ** ( zoom + 8 )
	);
}

/**
 * Chooses the distance between markers so they are at least a given number
 * of pixels apart on screen.
 *
 * @param {number} scale       Ground distance one pixel covers at the current zoom, in metres.
 * @param {number} unitMetres  Metres in the map's distance unit (1000 for km, 1609.344 for miles).
 * @param {number} [minPixels] Smallest gap between markers on screen.
 * @return {number} Spacing in metres: a whole number of distance units.
 */
export function markerSpacing( scale, unitMetres, minPixels = 70 ) {
	const wanted = scale * minPixels;
	const step =
		MARKER_STEPS.find( ( units ) => units * unitMetres >= wanted ) ??
		/** @type {number} */ ( MARKER_STEPS[ MARKER_STEPS.length - 1 ] );

	return step * unitMetres;
}

/**
 * Distance markers at every whole multiple of a spacing, after the start and
 * before the finish.
 *
 * @param {ProfilePoint[]} points  Route points.
 * @param {number}         spacing Metres between markers (from markerSpacing).
 * @return {TrackPosition[]} Marker positions.
 */
export function distanceMarkers( points, spacing ) {
	const total = points[ points.length - 1 ]?.distance ?? 0;
	/** @type {TrackPosition[]} */
	const markers = [];

	if ( spacing <= 0 ) {
		return markers;
	}

	for ( let metres = spacing; metres < total; metres += spacing ) {
		const position = positionAt( points, metres );

		if ( position ) {
			markers.push( position );
		}
	}

	return markers;
}

/**
 * The compass bearing from one position to another.
 *
 * @param {{lat: number, lon: number}} from Start.
 * @param {{lat: number, lon: number}} to   End.
 * @return {number} Degrees clockwise from north, 0–360.
 */
export function bearing( from, to ) {
	const toRadians = Math.PI / 180;
	const phi1 = from.lat * toRadians;
	const phi2 = to.lat * toRadians;
	const deltaLambda = ( to.lon - from.lon ) * toRadians;
	const y = Math.sin( deltaLambda ) * Math.cos( phi2 );
	const x =
		Math.cos( phi1 ) * Math.sin( phi2 ) -
		Math.sin( phi1 ) * Math.cos( phi2 ) * Math.cos( deltaLambda );

	return ( ( Math.atan2( y, x ) * 180 ) / Math.PI + 360 ) % 360;
}

/**
 * Direction arrows: positions half a spacing apart from the markers, each
 * pointing the way the route goes there.
 *
 * @param {ProfilePoint[]} points  Route points.
 * @param {number}         spacing Metres between arrows.
 * @return {Array<TrackPosition & {bearing: number}>} Arrow positions and directions.
 */
export function directionArrows( points, spacing ) {
	const total = points[ points.length - 1 ]?.distance ?? 0;
	/** @type {Array<TrackPosition & {bearing: number}>} */
	const arrows = [];

	if ( spacing <= 0 ) {
		return arrows;
	}

	// Look a short way back and ahead, so the direction follows the road, not one GPS jitter.
	const look = Math.min( 20, spacing / 4 );

	for ( let metres = spacing / 2; metres < total; metres += spacing ) {
		const here = positionAt( points, metres );
		const behind = positionAt( points, Math.max( 0, metres - look ) );
		const ahead = positionAt( points, metres + look ) ?? here;

		if ( here && behind && ahead ) {
			arrows.push( { ...here, bearing: bearing( behind, ahead ) } );
		}
	}

	return arrows;
}

/**
 * Finds the route point nearest a pointer, if the pointer is close to the
 * track.
 *
 * The pointer is compared with every piece of track between neighbouring
 * points of the same segment, so it counts as "near the track" anywhere
 * along a long straight stretch, not only near a recorded point. The nearer
 * end of the closest piece is returned. On a tie, the piece first along the
 * route wins.
 *
 * @param {Array<{x: number, y: number}>} pixels    Screen position of every route point, in route order.
 * @param {number[]}                      segments  Segment index of every route point.
 * @param {{x: number, y: number}}        pointer   Pointer position.
 * @param {number}                        maxPixels Largest distance from the track that counts.
 * @return {number|null} Index of the nearest point, or null if the pointer is not near the track.
 */
export function nearestPointIndex( pixels, segments, pointer, maxPixels ) {
	let best = maxPixels;
	/** @type {number|null} */
	let found = null;

	for ( let index = 0; index < pixels.length; index++ ) {
		const a = /** @type {{x: number, y: number}} */ ( pixels[ index ] );
		const b = pixels[ index + 1 ];
		const joined =
			b !== undefined && segments[ index ] === segments[ index + 1 ];
		const dx = joined ? b.x - a.x : 0;
		const dy = joined ? b.y - a.y : 0;
		const length = dx * dx + dy * dy;
		const t =
			length > 0
				? Math.max(
						0,
						Math.min(
							1,
							( ( pointer.x - a.x ) * dx +
								( pointer.y - a.y ) * dy ) /
								length
						)
					)
				: 0;
		const distance = Math.hypot(
			pointer.x - ( a.x + dx * t ),
			pointer.y - ( a.y + dy * t )
		);

		if ( distance < best ) {
			best = distance;
			found = t > 0.5 ? index + 1 : index;
		}
	}

	return found;
}
