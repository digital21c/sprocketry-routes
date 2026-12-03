<?php
/**
 * Result of saving a file.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Upload;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Whether a save worked and, if so, what was written.
 */
final class SaveOutcome {

	/**
	 * The file was written and verified.
	 */
	public const SAVED = 'saved';

	/**
	 * A file of that name exists and replacing it was not confirmed.
	 */
	public const EXISTS = 'exists';

	/**
	 * Writing or verifying failed; nothing changed.
	 */
	public const FAILED = 'failed';

	/**
	 * Creates an outcome. Use the named constructors.
	 *
	 * @param string $status One of the class constants.
	 * @param int    $bytes  Bytes written (saved only).
	 * @param int    $points Track points written (saved only).
	 */
	private function __construct(
		public readonly string $status,
		public readonly int $bytes = 0,
		public readonly int $points = 0
	) {}

	/**
	 * The file was saved.
	 *
	 * @param int $bytes  Bytes written.
	 * @param int $points Track points written.
	 * @return self
	 */
	public static function saved( int $bytes, int $points ): self {
		return new self( self::SAVED, $bytes, $points );
	}

	/**
	 * A file of that name exists and replacing it was not confirmed.
	 *
	 * @return self
	 */
	public static function exists(): self {
		return new self( self::EXISTS );
	}

	/**
	 * Writing failed; nothing was changed.
	 *
	 * @return self
	 */
	public static function failed(): self {
		return new self( self::FAILED );
	}
}
