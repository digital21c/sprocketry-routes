<?php
/**
 * PSR-4 class autoloader for the plugin.
 *
 * The plugin ships without Composer's runtime autoloader so that no dev-only
 * code is ever deployed. This small loader maps one namespace prefix to one
 * directory, PSR-4 style.
 *
 * @package Sprocketry\Routes
 */

declare(strict_types=1);

namespace Sprocketry\Routes;

// Refuse direct access: this file must only run inside WordPress.
// The guard runs when the file is loaded, outside any test's coverage target.
defined( 'ABSPATH' ) || exit; // @codeCoverageIgnore

/**
 * Loads classes under a namespace prefix from a base directory.
 */
final class Autoloader {

	/**
	 * Characters allowed in the part of a class name after the prefix.
	 *
	 * Anything else (for example "..", "/" or a NUL byte) is rejected so a
	 * crafted class name can never resolve to a file outside the base directory.
	 */
	private const SAFE_CLASS_PATTERN = '/^[A-Za-z_][A-Za-z0-9_]*(?:\\\\[A-Za-z_][A-Za-z0-9_]*)*$/D';

	/**
	 * Creates a loader; use register() to install it.
	 *
	 * @param string $prefix   Namespace prefix including the trailing backslash, e.g. "Sprocketry\Routes\".
	 * @param string $base_dir Directory holding the classes for that prefix, without a trailing slash.
	 */
	private function __construct(
		private readonly string $prefix,
		private readonly string $base_dir
	) {}

	/**
	 * Creates a loader and adds it to PHP's autoload stack.
	 *
	 * @param string $prefix   Namespace prefix including the trailing backslash.
	 * @param string $base_dir Directory holding the classes for that prefix.
	 * @return self The registered loader, so callers (tests) can unregister it.
	 */
	public static function register( string $prefix, string $base_dir ): self {
		$loader = new self( $prefix, rtrim( $base_dir, '/\\' ) );
		spl_autoload_register( array( $loader, 'load' ) );

		return $loader;
	}

	/**
	 * Removes this loader from PHP's autoload stack.
	 */
	public function unregister(): void {
		spl_autoload_unregister( array( $this, 'load' ) );
	}

	/**
	 * Loads the file for a class if it belongs to this loader's namespace.
	 *
	 * Classes outside the prefix, unsafe names and missing files are ignored so
	 * that other autoloaders get their turn.
	 *
	 * @param string $class_name Fully qualified class name requested by PHP.
	 */
	public function load( string $class_name ): void {
		$file = $this->file_for( $class_name );

		if ( null !== $file && is_file( $file ) ) {
			require_once $file;
		}
	}

	/**
	 * Maps a class name to the file that should define it.
	 *
	 * @param string $class_name Fully qualified class name.
	 * @return string|null Absolute file path, or null if the class is not ours or its name is unsafe.
	 */
	public function file_for( string $class_name ): ?string {
		if ( ! str_starts_with( $class_name, $this->prefix ) ) {
			return null;
		}

		$relative = substr( $class_name, strlen( $this->prefix ) );

		if ( 1 !== preg_match( self::SAFE_CLASS_PATTERN, $relative ) ) {
			return null;
		}

		return $this->base_dir . '/' . str_replace( '\\', '/', $relative ) . '.php';
	}
}
