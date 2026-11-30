<?php
/**
 * Uninstall routine, run by WordPress when the plugin is deleted.
 *
 * Removes only the plugin's own settings. GPX files and the uploads/gpx/
 * folder are never deleted (product manager decision, docs/decisions.md).
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

// Only WordPress's uninstall process may run this file.
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'sprocketry_routes_settings' );
