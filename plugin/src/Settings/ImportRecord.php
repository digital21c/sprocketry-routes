<?php
/**
 * When GPX Viewer's settings were last imported.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The settings page shows "Imported on <date>" and "Import again" once
 * GPX Viewer's settings have been imported, so an administrator doesn't
 * import twice by mistake and overwrite later changes (product manager,
 * 2026-12-05, for 1.0.0).
 *
 * The time lives in its own small option, not autoloaded, so the settings
 * option's stored format does not change. Like all stored data it is
 * checked again when read: anything that isn't a plausible Unix time is
 * treated as "never imported".
 */
final class ImportRecord {

	/**
	 * The option holding the time of the last import.
	 */
	public const OPTION = 'sprocketry_routes_gpx_viewer_imported';

	/**
	 * Seconds a stored time may lie in the future (a server clock that
	 * was put back a little) before it is no longer believed.
	 */
	public const CLOCK_SLACK = 86400;

	/**
	 * Records an import that was saved.
	 *
	 * @param int $now Unix time of the import.
	 * @return bool Whether the time was stored.
	 */
	public static function record( int $now ): bool {
		return update_option( self::OPTION, $now, false );
	}

	/**
	 * When the settings were last imported.
	 *
	 * @param int $now Current Unix time.
	 * @return int|null Unix time, or null if never imported or the stored value is not plausible.
	 */
	public static function when( int $now ): ?int {
		$stored = get_option( self::OPTION, false );

		if ( is_string( $stored ) && 1 === preg_match( '/^[1-9][0-9]{0,10}\z/', $stored ) ) {
			// Options come back from the database as text; eleven digits can't overflow an int.
			$stored = (int) $stored;
		}

		return is_int( $stored ) && $stored >= 1 && $stored <= $now + self::CLOCK_SLACK ? $stored : null;
	}
}
