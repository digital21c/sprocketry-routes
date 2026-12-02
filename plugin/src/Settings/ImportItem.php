<?php
/**
 * One line of a GPX Viewer import plan.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * One GPX Viewer setting and what it would become.
 */
final class ImportItem {

	/**
	 * Creates a line.
	 *
	 * @param string      $label   Name of the Sprocketry Routes setting.
	 * @param string      $old     GPX Viewer's value, shortened for display.
	 * @param string|null $value   The value it becomes, or null if skipped.
	 * @param string|null $problem Why it is skipped, or null if it is imported.
	 */
	public function __construct(
		public readonly string $label,
		public readonly string $old,
		public readonly ?string $value,
		public readonly ?string $problem
	) {}
}
