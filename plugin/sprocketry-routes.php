<?php
/**
 * Plugin Name:       Sprocketry Routes
 * Description:       Displays GPX cycling routes on maps with an elevation profile, statistics and a download link.
 * Version:           0.10.1
 * Requires at least: 6.8
 * Requires PHP:      8.3
 * Author:            Sprocketry
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       sprocketry-routes
 * Domain Path:       /languages
 * Update URI:        false
 *
 * Plugin bootstrap. Kept deliberately minimal: it registers the autoloader and
 * hands control to the Plugin class, which registers every WordPress hook.
 *
 * "Update URI: false" stops WordPress from ever offering an update for this
 * private plugin from WordPress.org (see docs/decisions.md).
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

// Refuse direct access: this file must only run inside WordPress.
defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/src/Autoloader.php';

Autoloader::register( __NAMESPACE__ . '\\', __DIR__ . '/src' );

( new Plugin( __FILE__ ) )->register();
