<?php
/**
 * Writes GPX 1.1 files.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Gpx;

use Sprocketry\Routes\Upload\TrackData;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Builds a fresh GPX 1.1 file from validated track data.
 *
 * Only the track name, segments, each point's latitude, longitude, elevation
 * and time, and waypoints are written; nothing from the uploaded file passes
 * through otherwise. The output is byte-for-byte the same as the browser's
 * serializeGpx() (lib/gpx-write.js), so the preview shows the real file size;
 * both are tested against tests/fixtures/writer/expected.gpx.
 */
final class GpxWriter {

	/**
	 * Writes a track.
	 *
	 * @param TrackData $track Validated track.
	 * @return string GPX text, UTF-8, ending with a newline.
	 */
	public function write( TrackData $track ): string {
		// Built as one string rather than an array of lines: an array costs
		// about twice the memory, which large saves can't spare (SR-26).
		$gpx  = '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
		$gpx .= '<gpx version="1.1" creator="Sprocketry Routes" xmlns="http://www.topografix.com/GPX/1/1">' . "\n";

		foreach ( $track->waypoints as $waypoint ) {
			$label = '' === $waypoint[2] ? '' : '<name>' . self::escape( $waypoint[2] ) . '</name>';
			$gpx  .= sprintf( '  <wpt lat="%s" lon="%s">%s</wpt>' . "\n", self::escape( $waypoint[0] ), self::escape( $waypoint[1] ), $label );
		}

		$gpx .= "  <trk>\n";

		if ( '' !== $track->name ) {
			$gpx .= '    <name>' . self::escape( $track->name ) . "</name>\n";
		}

		foreach ( $track->segments as $segment ) {
			$gpx .= "    <trkseg>\n";

			foreach ( $segment as $point ) {
				$ele  = null === $point[2] ? '' : '<ele>' . self::escape( $point[2] ) . '</ele>';
				$time = null === $point[3] ? '' : '<time>' . self::escape( $point[3] ) . '</time>';
				$gpx .= sprintf( '      <trkpt lat="%s" lon="%s">%s%s</trkpt>' . "\n", self::escape( $point[0] ), self::escape( $point[1] ), $ele, $time );
			}

			$gpx .= "    </trkseg>\n";
		}

		return $gpx . "  </trk>\n</gpx>\n";
	}

	/**
	 * Escapes text for XML, matching the browser's escapeXml().
	 *
	 * @param string $text Plain text.
	 * @return string Escaped text.
	 */
	private static function escape( string $text ): string {
		return htmlspecialchars( $text, ENT_XML1 | ENT_QUOTES, 'UTF-8' );
	}
}
