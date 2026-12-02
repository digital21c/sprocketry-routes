<?php
/**
 * A named set of display options.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Settings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * A preset, used by `preset="name"` (settings release design note, section 2D).
 * It sits between the site-wide settings and the shortcode's own attributes.
 */
final class Preset {

	/**
	 * Creates a preset. Values are already validated.
	 *
	 * @param string                         $name        Unique name: lowercase letters, digits and hyphens.
	 * @param string                         $description Optional description for administrators.
	 * @param array<string, string|int|bool> $values      Display options the preset sets; any others use the site-wide value.
	 */
	public function __construct(
		public readonly string $name,
		public readonly string $description,
		public readonly array $values
	) {}
}
