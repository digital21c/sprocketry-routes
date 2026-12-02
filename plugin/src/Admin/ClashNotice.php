<?php
/**
 * Warns when GPX Viewer is active alongside Sprocketry Routes.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Admin;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Both plugins register [gpx-view], so only one should be active (CLAUDE.md,
 * "Plugin identity"). Shown on every admin page to users who can manage
 * plugins (upload release design note, part D).
 */
final class ClashNotice {

	/**
	 * GPX Viewer's plugin file, relative to the plugins folder.
	 */
	public const GPX_VIEWER = 'gpx-viewer/gpx-viewer.php';

	/**
	 * Prints the notice if GPX Viewer is active. Hooked to admin_notices.
	 */
	public function render(): void {
		if ( ! current_user_can( 'activate_plugins' ) ) {
			return;
		}

		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		if ( ! is_plugin_active( self::GPX_VIEWER ) ) {
			return;
		}

		printf(
			'<div class="notice notice-warning"><p>%s</p></div>',
			esc_html__( 'GPX Viewer and Sprocketry Routes both handle the [gpx-view] shortcode. Deactivate GPX Viewer, and don\'t delete it, because deleting it removes the whole GPX folder.', 'sprocketry-routes' )
		);
	}
}
