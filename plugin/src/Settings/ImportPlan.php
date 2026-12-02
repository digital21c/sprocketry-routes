<?php
/**
 * What importing GPX Viewer's settings would do.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * The lines to show before importing, and the settings that result.
 */
final class ImportPlan {

	/**
	 * Creates a plan.
	 *
	 * @param list<ImportItem> $items  One line per GPX Viewer setting found.
	 * @param SiteSettings     $result Settings after importing the valid values.
	 */
	public function __construct(
		public readonly array $items,
		public readonly SiteSettings $result
	) {}
}
