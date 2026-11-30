/**
 * Geodesy helpers: coordinate validation and great-circle distance.
 *
 * Pure functions with no DOM or Leaflet dependencies, so they are fully
 * unit-testable. Distances use the haversine formula on a spherical Earth,
 * which is accurate to about 0.5 % and well within GPS error for cycling
 * tracks.
 *
 * @module lib/geo
 */

/**
 * Mean Earth radius in metres (IUGG value), used by the haversine formula.
 */
export const EARTH_RADIUS_M = 6371008.8;

/**
 * A geographic position in decimal degrees.
 *
 * @typedef {Object} LatLon
 * @property {number} lat Latitude, from -90 to 90.
 * @property {number} lon Longitude, from -180 to 180.
 */

/**
 * Checks that a value is a finite latitude/longitude pair within range.
 *
 * @param {LatLon} point Position to check.
 * @return {boolean} True if both coordinates are finite and in range.
 */
export function isValidLatLon( point ) {
	return (
		Number.isFinite( point.lat ) &&
		Number.isFinite( point.lon ) &&
		Math.abs( point.lat ) <= 90 &&
		Math.abs( point.lon ) <= 180
	);
}

/**
 * Converts degrees to radians.
 *
 * @param {number} degrees Angle in degrees.
 * @return {number} Angle in radians.
 */
function toRadians( degrees ) {
	return ( degrees * Math.PI ) / 180;
}

/**
 * Great-circle distance between two positions, in metres.
 *
 * @param {LatLon} from Start position.
 * @param {LatLon} to   End position.
 * @return {number} Distance in metres, never negative.
 * @throws {RangeError} If either position is not a valid coordinate pair.
 */
export function distanceMeters( from, to ) {
	if ( ! isValidLatLon( from ) || ! isValidLatLon( to ) ) {
		throw new RangeError(
			'distanceMeters: coordinates must be finite, latitude within ±90 and longitude within ±180.'
		);
	}

	const dLat = toRadians( to.lat - from.lat );
	const dLon = toRadians( to.lon - from.lon );
	const h =
		Math.sin( dLat / 2 ) ** 2 +
		Math.cos( toRadians( from.lat ) ) *
			Math.cos( toRadians( to.lat ) ) *
			Math.sin( dLon / 2 ) ** 2;

	// The atan2 form stays numerically stable near antipodal points, where the
	// asin form loses precision. Clamping h guards against rounding just above 1.
	const clamped = Math.min( 1, h );

	return (
		2 *
		EARTH_RADIUS_M *
		Math.atan2( Math.sqrt( clamped ), Math.sqrt( 1 - clamped ) )
	);
}
