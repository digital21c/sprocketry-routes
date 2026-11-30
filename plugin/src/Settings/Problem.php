<?php
/**
 * A problem found while resolving settings.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * A rejected value, reported to editors (never to readers).
 */
final class Problem {

	/**
	 * Creates a problem report.
	 *
	 * @param string $message Translated, human-readable description for editors.
	 */
	public function __construct(
		public readonly string $message
	) {}
}
