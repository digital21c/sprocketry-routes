<?php
/**
 * A validated track ready to be written.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Track values exactly as text, after TrackPayloadReader has checked them.
 *
 * Values stay as their original text so kept points are saved unchanged
 * (upload release design note, section 2A).
 */
final class TrackData {

	/**
	 * Creates the track.
	 *
	 * @param string                                                      $name      Track name (plain text, may be empty).
	 * @param list<list<array{string, string, string|null, string|null}>> $segments  Points as [lat, lon, ele, time] text.
	 * @param list<array{string, string, string}>                         $waypoints Waypoints as [lat, lon, name].
	 */
	public function __construct(
		public readonly string $name,
		public readonly array $segments,
		public readonly array $waypoints
	) {}

	/**
	 * Total number of track points.
	 *
	 * @return int
	 */
	public function point_count(): int {
		return array_sum( array_map( 'count', $this->segments ) );
	}

	/**
	 * Whether any track point has a timestamp.
	 *
	 * @return bool
	 */
	public function has_times(): bool {
		foreach ( $this->segments as $segment ) {
			foreach ( $segment as $point ) {
				if ( null !== $point[3] ) {
					return true;
				}
			}
		}

		return false;
	}
}
