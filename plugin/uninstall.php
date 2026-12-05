<?php
/**
 * Uninstall routine, run by WordPress when the plugin is deleted.
 *
 * Removes only the plugin's own options: its settings, the record of a file
 * action that never finished (security review SR-04), the file action
 * lock (SR-21) and the date GPX Viewer's settings were imported (1.0.0).
 * GPX files and the uploads/gpx/ folder are never deleted (product manager
 * decision, docs/decisions.md).
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

// Only WordPress's uninstall process may run this file.
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'sprocketry_routes_settings' );
delete_option( 'sprocketry_routes_unfinished_action' );
delete_option( 'sprocketry_routes_files_lock' );
delete_option( 'sprocketry_routes_gpx_viewer_imported' );
