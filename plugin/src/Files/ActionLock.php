<?php
/**
 * Lets one file management action run at a time.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Two editors renaming the same file at the same moment could each pass the
 * checks and leave a copy under the old name (security review SR-21). Each
 * action therefore takes a lock first: an option that add_option() creates
 * only if it does not exist yet. A lock older than a minute belongs to an
 * action that died, and is taken over.
 */
final class ActionLock {

	/**
	 * The option holding the lock: the Unix time it was taken.
	 */
	public const OPTION = 'sprocketry_routes_files_lock';

	/**
	 * Seconds after which a lock is treated as left behind.
	 */
	public const EXPIRES = 60;

	/**
	 * Takes the lock.
	 *
	 * @param int $now Unix time.
	 * @return bool Whether this request now holds the lock.
	 */
	public function acquire( int $now ): bool {
		if ( add_option( self::OPTION, $now, '', false ) ) {
			return true;
		}

		$taken = get_option( self::OPTION );

		if ( is_numeric( $taken ) && (int) $taken > $now - self::EXPIRES ) {
			return false;
		}

		delete_option( self::OPTION );

		return add_option( self::OPTION, $now, '', false );
	}

	/**
	 * Gives the lock back.
	 */
	public function release(): void {
		delete_option( self::OPTION );
	}
}
