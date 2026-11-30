<?php
/**
 * Translated text used by the viewer.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Rendering;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * All user-visible text, translated on the server so the browser module
 * needs no translation machinery. Placeholders in braces (e.g. {distance})
 * are filled in by the browser.
 */
final class Strings {

	/**
	 * Text for the browser module, keyed by the name the module uses.
	 *
	 * @return array<string, string>
	 */
	public static function for_browser(): array {
		return array(
			'unavailable'      => self::unavailable(),
			'noElevation'      => __( 'No elevation data in this track.', 'sprocketry-routes' ),
			'chartLabel'       => __( 'Elevation chart. Use the left and right arrow keys to move along the route.', 'sprocketry-routes' ),
			'distanceAxis'     => __( 'Distance', 'sprocketry-routes' ),
			'elevationAxis'    => __( 'Elevation', 'sprocketry-routes' ),
			/* translators: Readout shown while hovering the chart. {distance} and {elevation} are filled in, e.g. "23.4 km · 85 m". */
			'readout'          => __( '{distance} · {elevation}', 'sprocketry-routes' ),
			/* translators: Duration, e.g. "5 h 46 min". {hours} and {minutes} are numbers. */
			'duration'         => __( '{hours} h {minutes} min', 'sprocketry-routes' ),
			'notAvailable'     => '—',
			'resetView'        => __( 'Reset map view', 'sprocketry-routes' ),
			'enterFullscreen'  => __( 'Show map full screen', 'sprocketry-routes' ),
			'exitFullscreen'   => __( 'Exit full screen', 'sprocketry-routes' ),
			'toggleChart'      => __( 'Show or hide the elevation chart', 'sprocketry-routes' ),
			'start'            => __( 'Start', 'sprocketry-routes' ),
			'finish'           => __( 'Finish', 'sprocketry-routes' ),
			'waypoint'         => __( 'Waypoint', 'sprocketry-routes' ),
			'position'         => __( 'Position on route', 'sprocketry-routes' ),
			'scrollHint'       => __( 'Use Ctrl + scroll to zoom the map', 'sprocketry-routes' ),
			'scrollHintMac'    => __( 'Use ⌘ + scroll to zoom the map', 'sprocketry-routes' ),
			'touchHint'        => __( 'Use two fingers to move the map', 'sprocketry-routes' ),
			'editorsOnly'      => self::editors_only(),
			/* translators: Shown to editors when the GPX file cannot be read. {reason} is a technical explanation. */
			'invalidFile'      => __( 'The GPX file could not be read: {reason}', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route where the problem is. */
			'warnElevation'    => __( 'Implausible elevation at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route. */
			'warnTimeBackward' => __( 'Timestamps go backwards at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route. */
			'warnTimeFuture'   => __( 'Timestamp in the future at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route, {speed} a speed in km/h. */
			'warnSpeed'        => __( 'Implausible speed of {speed} km/h at {km} km (possible GPS glitch).', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route, {jump} a distance in metres. */
			'warnJump'         => __( 'Jump of {jump} m between consecutive points at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {km} is the distance along the route. */
			'warnDuplicate'    => __( 'Duplicate consecutive points at {km} km.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {count} is a number of segments. */
			'warnEmptySegment' => __( '{count} empty track segment(s) were ignored.', 'sprocketry-routes' ),
			/* translators: Data warning for editors. {count} is a number of points. */
			'warnTimeMissing'  => __( '{count} point(s) have missing or unreadable timestamps.', 'sprocketry-routes' ),
		);
	}

	/**
	 * Message readers see when a map cannot be shown.
	 *
	 * @return string
	 */
	public static function unavailable(): string {
		return __( 'This route map is unavailable.', 'sprocketry-routes' );
	}

	/**
	 * Heading of the notice block shown only to editors.
	 *
	 * @return string
	 */
	public static function editors_only(): string {
		return __( 'Sprocketry Routes: visible to editors only', 'sprocketry-routes' );
	}
}
