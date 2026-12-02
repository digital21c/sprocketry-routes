<?php
/**
 * Great-circle distance.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Gpx;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The same haversine formula as the browser's lib/geo.js, used by the server
 * to check that an uploaded track covers some distance.
 */
final class Geo {

	/**
	 * Mean Earth radius in metres (IUGG value), as in lib/geo.js.
	 */
	public const EARTH_RADIUS_M = 6371008.8;

	/**
	 * Great-circle distance between two positions, in metres.
	 *
	 * @param float $lat1 Latitude of the first position.
	 * @param float $lon1 Longitude of the first position.
	 * @param float $lat2 Latitude of the second position.
	 * @param float $lon2 Longitude of the second position.
	 * @return float Distance in metres.
	 */
	public static function distance( float $lat1, float $lon1, float $lat2, float $lon2 ): float {
		$d_lat = deg2rad( $lat2 - $lat1 );
		$d_lon = deg2rad( $lon2 - $lon1 );
		$h     = sin( $d_lat / 2 ) ** 2 + cos( deg2rad( $lat1 ) ) * cos( deg2rad( $lat2 ) ) * sin( $d_lon / 2 ) ** 2;
		$h     = min( 1.0, $h );

		return 2 * self::EARTH_RADIUS_M * atan2( sqrt( $h ), sqrt( 1 - $h ) );
	}
}
