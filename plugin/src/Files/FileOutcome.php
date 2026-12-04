<?php
/**
 * What a file management action did.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Files;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The outcome of a rename, move, delete, restore or permanent delete. The
 * message is plain text for editors, escaped where it is shown; the posts,
 * if any, are the ones the editor needs to look at.
 */
final class FileOutcome {

	/**
	 * The action was carried out.
	 */
	public const DONE = 'done';

	/**
	 * The action was refused; nothing changed.
	 */
	public const REFUSED = 'refused';

	/**
	 * The action failed part-way and everything was put back.
	 */
	public const FAILED = 'failed';

	/**
	 * Creates an outcome. Use the named constructors.
	 *
	 * @param string                              $status  One of the class constants.
	 * @param string                              $message Plain text for editors.
	 * @param list<array{id: int, title: string}> $posts   Posts the editor needs to look at.
	 */
	private function __construct(
		public readonly string $status,
		public readonly string $message,
		public readonly array $posts = array()
	) {}

	/**
	 * The action was carried out.
	 *
	 * @param string $message What was done.
	 * @return self
	 */
	public static function done( string $message ): self {
		return new self( self::DONE, $message );
	}

	/**
	 * The action was refused, and nothing changed.
	 *
	 * @param string                              $message Why.
	 * @param list<array{id: int, title: string}> $posts   Posts that are the reason, if any.
	 * @return self
	 */
	public static function refused( string $message, array $posts = array() ): self {
		return new self( self::REFUSED, $message, $posts );
	}

	/**
	 * The action failed. The message says whether everything was put back.
	 *
	 * @param string                              $message What failed.
	 * @param list<array{id: int, title: string}> $posts   Posts that need the editor's attention, if any.
	 * @return self
	 */
	public static function failed( string $message, array $posts = array() ): self {
		return new self( self::FAILED, $message, $posts );
	}

	/**
	 * Whether the action was carried out.
	 *
	 * @return bool
	 */
	public function is_done(): bool {
		return self::DONE === $this->status;
	}
}
