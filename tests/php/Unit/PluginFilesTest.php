<?php
/**
 * Tests for the plugin's procedural entry files: the main plugin file
 * (header and bootstrap) and uninstall.php.
 *
 * @package Sprocketry\Routes\Tests
 */

declare(strict_types=1);

namespace Sprocketry\Routes\Tests\Unit;

use Brain\Monkey\Actions;
use Brain\Monkey\Functions;
use Mockery;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\Attributes\Test;
use Sprocketry\Routes\Autoloader;
use Sprocketry\Routes\Plugin;

/**
 * Verifies the plugin header, the bootstrap and the uninstall routine.
 *
 * Including entry files defines classes and constants for the whole process,
 * so those tests run in separate processes.
 */
#[CoversClass( Plugin::class )]
#[CoversClass( Autoloader::class )]
final class PluginFilesTest extends TestCase {

	private const MAIN_FILE = self::PLUGIN_DIR . '/sprocketry-routes.php';

	private const UNINSTALL_FILE = self::PLUGIN_DIR . '/uninstall.php';

	/**
	 * Reads one header field from the main plugin file, as WordPress would.
	 *
	 * @param string $field Header name, e.g. "Version".
	 * @return string|null The value, or null if the header is absent.
	 */
	private static function header( string $field ): ?string {
		$contents = file_get_contents( self::MAIN_FILE );
		self::assertIsString( $contents );

		$pattern = '/^[ \t\/*#@]*' . preg_quote( $field, '/' ) . ':(.*)$/mi';

		if ( 1 !== preg_match( $pattern, $contents, $matches ) || ! isset( $matches[1] ) ) {
			return null;
		}

		return trim( $matches[1] );
	}

	/**
	 * Required headers carry the agreed values.
	 *
	 * @param string $field    Header name.
	 * @param string $expected Expected value.
	 */
	#[Test]
	#[DataProvider( 'expected_headers' )]
	public function the_main_file_declares_the_agreed_headers( string $field, string $expected ): void {
		self::assertSame( $expected, self::header( $field ) );
	}

	/**
	 * Header values agreed in CLAUDE.md and docs/decisions.md.
	 *
	 * @return array<string, array{string, string}>
	 */
	public static function expected_headers(): array {
		return array(
			'name'               => array( 'Plugin Name', 'Sprocketry Routes' ),
			'never auto-updated' => array( 'Update URI', 'false' ),
			'text domain'        => array( 'Text Domain', 'sprocketry-routes' ),
			'minimum PHP'        => array( 'Requires PHP', '8.3' ),
			'minimum WordPress'  => array( 'Requires at least', '6.8' ),
			'licence'            => array( 'License', 'GPL-2.0-or-later' ),
		);
	}

	/**
	 * The header version and the Plugin::VERSION constant never drift apart.
	 */
	#[Test]
	public function the_header_version_matches_the_plugin_constant(): void {
		self::assertSame( Plugin::VERSION, self::header( 'Version' ) );
	}

	/**
	 * Loading the main file inside WordPress registers the plugin's init hooks.
	 */
	#[Test]
	#[RunInSeparateProcess]
	public function the_main_file_boots_the_plugin(): void {
		Functions\when( 'register_activation_hook' )->justReturn( null );

		// Translation loading and booting both run on init.
		Actions\expectAdded( 'init' )
			->twice()
			->with( Mockery::on( static fn ( mixed $callback ): bool => is_array( $callback ) && ( $callback[0] ?? null ) instanceof Plugin ) );

		require self::MAIN_FILE;
	}

	/**
	 * Uninstalling deletes the plugin's settings and nothing else.
	 */
	#[Test]
	#[RunInSeparateProcess]
	public function uninstall_deletes_only_the_settings_option(): void {
		define( 'WP_UNINSTALL_PLUGIN', 'sprocketry-routes/sprocketry-routes.php' );

		Functions\expect( 'delete_option' )
			->once()
			->with( 'sprocketry_routes_settings' )
			->andReturn( true );

		require self::UNINSTALL_FILE;
	}
}
