<?php
/**
 * Validates track data sent by the upload page.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

use Sprocketry\Routes\Gpx\Geo;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Checks the track the browser sends before anything is written.
 *
 * The browser reduces the file and sends the kept values as text (see
 * lib/gpx-write.js, toPayload). The server never trusts that: every value is
 * checked for type, format and range here, and the file is then rebuilt from
 * these values alone (CLAUDE.md, "Data integrity" and "Security").
 *
 * Sending checked values instead of GPX text means the server never parses
 * an uploaded XML document, so XML attacks cannot reach it.
 */
final class TrackPayloadReader {

	/**
	 * Most track points in one upload (approved in the design note).
	 */
	public const MAX_POINTS = 200000;

	/**
	 * Most segments in one upload.
	 */
	public const MAX_SEGMENTS = 10000;

	/**
	 * Most waypoints in one upload.
	 */
	public const MAX_WAYPOINTS = 10000;

	/**
	 * A plain decimal number: the form lib/gpx.js decimalText() writes, with
	 * the same limits of 6 whole and 20 decimal digits.
	 */
	private const DECIMAL = '/^-?\d{1,6}(?:\.\d{1,20})?$/D';

	/**
	 * An ISO 8601 date-time with the same limits as lib/gpx.js readTime(),
	 * which also refuses impossible dates (code review CR-03).
	 */
	private const TIME = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-](?:0\d|1[0-4]):?[0-5]\d)?$/D';

	/**
	 * Reads and checks a payload.
	 *
	 * @param string $name      Track name (already checked by NameRules).
	 * @param mixed  $segments  The "segments" field of the request.
	 * @param mixed  $waypoints The "waypoints" field of the request.
	 * @return TrackData|string The track, or a plain-text message for editors explaining the first problem found.
	 */
	public function read( string $name, mixed $segments, mixed $waypoints ): TrackData|string {
		if ( ! is_array( $segments ) || ! array_is_list( $segments ) || array() === $segments || count( $segments ) > self::MAX_SEGMENTS ) {
			return sprintf(
				/* translators: %s: maximum number of segments. */
				__( 'The track has no segments, or more than %s.', 'sprocketry-routes' ),
				number_format_i18n( self::MAX_SEGMENTS )
			);
		}

		$checked_segments = array();
		$total            = 0;
		$distance         = 0.0;

		foreach ( $segments as $s => $segment ) {
			if ( ! is_array( $segment ) || ! array_is_list( $segment ) || array() === $segment ) {
				/* translators: %d: segment number. */
				return self::at( __( 'Segment %d is empty or not a list of points.', 'sprocketry-routes' ), $s );
			}

			$total += count( $segment );

			if ( $total > self::MAX_POINTS ) {
				return sprintf(
					/* translators: %s: maximum number of points. */
					__( 'The track has more than %s points.', 'sprocketry-routes' ),
					number_format_i18n( self::MAX_POINTS )
				);
			}

			$checked = array();
			$prev    = null;

			foreach ( $segment as $p => $point ) {
				$valid = self::point( $point );

				if ( null === $valid ) {
					/* translators: %d: point number, counting from the start of the track. */
					return self::at( __( 'Point %d has an invalid position, elevation or time.', 'sprocketry-routes' ), $total - count( $segment ) + $p );
				}

				if ( null !== $prev ) {
					$distance += Geo::distance( (float) $prev[0], (float) $prev[1], (float) $valid[0], (float) $valid[1] );
				}

				$checked[] = $valid;
				$prev      = $valid;
			}

			$checked_segments[] = $checked;
		}

		if ( $total < 2 ) {
			return __( 'The track needs at least two points.', 'sprocketry-routes' );
		}

		if ( 0.0 === $distance ) {
			return __( 'The track covers no distance: all its points are in the same place.', 'sprocketry-routes' );
		}

		$checked_waypoints = self::waypoints( $waypoints );

		// The messages name the limit and the waypoint (code review CR-34).
		if ( null === $checked_waypoints ) {
			return sprintf(
				/* translators: %s: maximum number of waypoints. */
				__( 'The waypoints are not a list, or there are more than %s.', 'sprocketry-routes' ),
				number_format_i18n( self::MAX_WAYPOINTS )
			);
		}

		if ( is_int( $checked_waypoints ) ) {
			/* translators: %d: waypoint number, counting from 1. */
			return self::at( __( 'Waypoint %d has an invalid position or name.', 'sprocketry-routes' ), $checked_waypoints );
		}

		return new TrackData( $name, $checked_segments, $checked_waypoints );
	}

	/**
	 * Fills a "%d" message with a 1-based position.
	 *
	 * @param string $message   Message with one %d.
	 * @param int    $zero_based Zero-based position.
	 * @return string Message.
	 */
	private static function at( string $message, int $zero_based ): string {
		return sprintf( $message, $zero_based + 1 );
	}

	/**
	 * Checks one point: [lat, lon, ele|null, time|null], all text.
	 *
	 * @param mixed $point Raw point.
	 * @return array{string, string, string|null, string|null}|null The point, or null if invalid.
	 */
	private static function point( mixed $point ): ?array {
		if ( ! is_array( $point ) || ! array_is_list( $point ) || 4 !== count( $point ) ) {
			return null;
		}

		[ $lat, $lon, $ele, $time ] = $point;

		if ( ! is_string( $lat ) || ! is_string( $lon ) || ! self::coordinate( $lat, 90 ) || ! self::coordinate( $lon, 180 ) ) {
			return null;
		}

		if ( null !== $ele && ! ( is_string( $ele ) && 1 === preg_match( self::DECIMAL, $ele ) ) ) {
			return null;
		}

		if ( null !== $time && ! ( is_string( $time ) && self::time( $time ) ) ) {
			return null;
		}

		return array( $lat, $lon, $ele, $time );
	}

	/**
	 * Whether text is a decimal coordinate within ±limit.
	 *
	 * @param string $value Text.
	 * @param int    $limit 90 for latitude, 180 for longitude.
	 * @return bool
	 */
	private static function coordinate( string $value, int $limit ): bool {
		return 1 === preg_match( self::DECIMAL, $value ) && abs( (float) $value ) <= $limit;
	}

	/**
	 * Whether text is a real ISO 8601 date-time (e.g. no 31 February).
	 *
	 * @param string $text Time text.
	 * @return bool
	 */
	private static function time( string $text ): bool {
		if ( 1 !== preg_match( self::TIME, $text ) ) {
			return false;
		}

		$parsed = date_parse( $text );

		$year  = $parsed['year'] ?? null;
		$month = $parsed['month'] ?? null;
		$day   = $parsed['day'] ?? null;

		return 0 === ( $parsed['error_count'] ?? 1 )
			&& 0 === ( $parsed['warning_count'] ?? 1 )
			&& is_int( $year ) && is_int( $month ) && is_int( $day )
			&& checkdate( $month, $day, $year );
	}

	/**
	 * Checks the waypoints: a list of [lat, lon, name].
	 *
	 * @param mixed $waypoints Raw waypoints.
	 * @return list<array{string, string, string}>|int|null The waypoints; the zero-based position of the first invalid one; or null if they are not a list or too many.
	 */
	private static function waypoints( mixed $waypoints ): array|int|null {
		if ( ! is_array( $waypoints ) || ! array_is_list( $waypoints ) || count( $waypoints ) > self::MAX_WAYPOINTS ) {
			return null;
		}

		$checked = array();

		foreach ( $waypoints as $index => $waypoint ) {
			if ( ! is_array( $waypoint ) || ! array_is_list( $waypoint ) || 3 !== count( $waypoint ) ) {
				return $index;
			}

			[ $lat, $lon, $name ] = $waypoint;

			if ( ! is_string( $lat ) || ! is_string( $lon ) || ! is_string( $name ) || ! self::coordinate( $lat, 90 ) || ! self::coordinate( $lon, 180 ) || null !== NameRules::track_name_problem( $name ) ) {
				return $index;
			}

			$checked[] = array( $lat, $lon, $name );
		}

		return $checked;
	}
}
