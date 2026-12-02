<?php
/**
 * PHPUnit bootstrap for unit tests.
 *
 * WordPress itself is not loaded; tests mock WordPress functions with Brain
 * Monkey. ABSPATH is defined so plugin files pass their direct-access guard.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

// Plugin files exit unless ABSPATH is defined, exactly as outside WordPress.
if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', sys_get_temp_dir() . '/sprocketry-routes-tests/' );
}

require_once dirname( __DIR__, 2 ) . '/vendor/autoload.php';
require_once __DIR__ . '/Stubs/WP_Term.php';
require_once __DIR__ . '/Stubs/WP_Post.php';
require_once __DIR__ . '/Stubs/WP_REST.php';
