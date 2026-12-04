<?php
/**
 * Front-end scripts and styles.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

use Sprocketry\Routes\Rendering\Strings;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Registers the viewer's assets once, and enqueues them only when a page
 * actually contains a viewer (CLAUDE.md, "Loading").
 *
 * Registration happens on init rather than wp_enqueue_scripts because block
 * themes render post content, and so the shortcode, before wp_enqueue_scripts
 * runs. Assets enqueued during rendering are printed in the footer.
 */
final class Assets {

	/**
	 * Handle of the vendored Leaflet script and style.
	 */
	public const LEAFLET_HANDLE = 'sprocketry-routes-leaflet';

	/**
	 * Handle of the viewer style sheet.
	 */
	public const STYLE_HANDLE = 'sprocketry-routes';

	/**
	 * Script module of the viewer.
	 */
	public const MODULE_ID = 'sprocketry-routes-viewer';

	/**
	 * Handle of the admin style sheet.
	 */
	public const ADMIN_STYLE = 'sprocketry-routes-admin';

	/**
	 * Script module of the GPX Files page.
	 */
	public const ADMIN_MODULE = 'sprocketry-routes-admin';

	/**
	 * Script module of the settings page.
	 */
	public const SETTINGS_MODULE = 'sprocketry-routes-settings';

	/**
	 * Script module of the shortcode check page.
	 */
	public const CHECK_MODULE = 'sprocketry-routes-check';

	/**
	 * Version of the vendored Leaflet files (see vendor.json).
	 */
	public const LEAFLET_VERSION = '1.9.4';

	/**
	 * Creates the asset registry.
	 *
	 * @param string $main_file Absolute path of the main plugin file.
	 */
	public function __construct(
		private readonly string $main_file
	) {}

	/**
	 * Registers styles, the Leaflet script and the viewer module.
	 */
	public function register(): void {
		$url = plugin_dir_url( $this->main_file );

		wp_register_style(
			self::LEAFLET_HANDLE,
			$url . 'assets/vendor/leaflet/dist/leaflet.css',
			array(),
			self::LEAFLET_VERSION
		);
		wp_register_style(
			self::STYLE_HANDLE,
			$url . 'assets/css/sprocketry-routes.css',
			array( self::LEAFLET_HANDLE ),
			Plugin::VERSION
		);
		wp_register_script(
			self::LEAFLET_HANDLE,
			$url . 'assets/vendor/leaflet/dist/leaflet.js',
			array(),
			self::LEAFLET_VERSION,
			array( 'in_footer' => true )
		);
		wp_register_script_module(
			self::MODULE_ID,
			$url . 'assets/js/viewer/index.js',
			array(),
			Plugin::VERSION
		);
		wp_register_style(
			self::ADMIN_STYLE,
			$url . 'assets/css/admin.css',
			array( self::STYLE_HANDLE ),
			Plugin::VERSION
		);
		wp_register_script_module(
			self::ADMIN_MODULE,
			$url . 'assets/js/admin/index.js',
			array(),
			Plugin::VERSION
		);
		wp_register_script_module(
			self::SETTINGS_MODULE,
			$url . 'assets/js/admin/settings-index.js',
			array(),
			Plugin::VERSION
		);
		wp_register_script_module(
			self::CHECK_MODULE,
			$url . 'assets/js/admin/check-index.js',
			array(),
			Plugin::VERSION
		);
	}

	/**
	 * Enqueues everything a viewer needs. Safe to call once per viewer.
	 */
	public function enqueue_viewer(): void {
		wp_enqueue_style( self::STYLE_HANDLE );
		wp_enqueue_script( self::LEAFLET_HANDLE );
		wp_enqueue_script_module( self::MODULE_ID );
	}

	/**
	 * Enqueues everything the GPX Files admin page needs.
	 */
	public function enqueue_admin(): void {
		wp_enqueue_style( self::ADMIN_STYLE );
		wp_enqueue_script( self::LEAFLET_HANDLE );
		wp_enqueue_script_module( self::ADMIN_MODULE );
	}

	/**
	 * Enqueues what the settings page needs: the admin styles and the colour picker helper.
	 */
	public function enqueue_settings(): void {
		wp_enqueue_style( self::ADMIN_STYLE );
		wp_enqueue_script_module( self::SETTINGS_MODULE );
	}

	/**
	 * Enqueues what the shortcode check page needs: the admin styles and the file checker.
	 */
	public function enqueue_check(): void {
		wp_enqueue_style( self::ADMIN_STYLE );
		wp_enqueue_script_module( self::CHECK_MODULE );
	}

	/**
	 * The viewer module's data: the translated browser strings. WordPress
	 * prints it once per page, as a JSON block, only where the module is
	 * used, so maps no longer each repeat about 3.5 KB of the same text
	 * (security review SR-31). Hooked to script_module_data_{MODULE_ID}.
	 *
	 * @param mixed $data Data other code has added, normally an array.
	 * @return array<mixed> The data with the strings.
	 */
	public function viewer_data( mixed $data ): array {
		return array( 'strings' => Strings::for_browser() ) + ( is_array( $data ) ? $data : array() );
	}
}
