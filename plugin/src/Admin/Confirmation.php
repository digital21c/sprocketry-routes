<?php
/**
 * A change that needs confirming because posts or presets use what it removes.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * What the administrator is asked to confirm (settings release criteria 13 and 16).
 */
final class Confirmation {

	/**
	 * Creates a confirmation request.
	 *
	 * @param string                              $message What will happen, in a sentence.
	 * @param list<array{id: int, title: string}> $posts   Posts whose maps will change.
	 * @param list<string>                        $presets Presets that will lose a value.
	 */
	public function __construct(
		public readonly string $message,
		public readonly array $posts,
		public readonly array $presets
	) {}
}
