<?php
/**
 * Plugin entry point.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Wires the plugin into WordPress.
 *
 * This is the single place where WordPress hooks are registered (see
 * CLAUDE.md, "Engineering standards"); constructors never add hooks.
 */
final class Plugin {

	/**
	 * Plugin version. Must match the "Version" header in sprocketry-routes.php;
	 * a unit test enforces this.
	 */
	public const VERSION = '0.1.0';

	/**
	 * Text domain for all translatable strings.
	 */
	public const TEXT_DOMAIN = 'sprocketry-routes';

	/**
	 * Creates the plugin; call register() to hook it into WordPress.
	 *
	 * @param string $main_file Absolute path of the main plugin file (sprocketry-routes.php).
	 */
	public function __construct(
		private readonly string $main_file
	) {}

	/**
	 * Registers all WordPress hooks used by the plugin.
	 */
	public function register(): void {
		add_action( 'init', array( $this, 'load_textdomain' ) );
	}

	/**
	 * Loads translations from the plugin's languages folder.
	 *
	 * The plugin is private, so WordPress.org language packs never exist and
	 * translations must be loaded from the plugin itself.
	 */
	public function load_textdomain(): void {
		load_plugin_textdomain(
			self::TEXT_DOMAIN,
			false,
			dirname( plugin_basename( $this->main_file ) ) . '/languages'
		);
	}
}
