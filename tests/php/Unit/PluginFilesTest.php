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
	 * The standard empty index.php, the only code allowed without an access guard.
	 */
	private const EMPTY_INDEX = "<?php\n/**\n * Silence is golden: blocks directory listings if the web server allows them.\n *\n * @package Sprocketry\\Routes\n */\n\ndeclare(strict_types=1);\n";

	/**
	 * Every plugin folder has an empty index.php, and every PHP file declares
	 * strict types and refuses direct access (code review CR-22).
	 */
	#[Test]
	public function every_folder_has_an_index_and_every_php_file_its_guards(): void {
		$folders = array( self::PLUGIN_DIR );
		$files   = new \RecursiveIteratorIterator(
			new \RecursiveDirectoryIterator( self::PLUGIN_DIR, \FilesystemIterator::SKIP_DOTS ),
			\RecursiveIteratorIterator::SELF_FIRST
		);

		foreach ( $files as $path => $info ) {
			self::assertInstanceOf( \SplFileInfo::class, $info );
			self::assertIsString( $path );

			if ( $info->isDir() ) {
				$folders[] = $path;
				continue;
			}

			if ( 'php' !== $info->getExtension() ) {
				continue;
			}

			$code = (string) file_get_contents( $path );
			self::assertStringContainsString( 'declare(strict_types=1);', $code, $path );

			if ( 'index.php' !== $info->getFilename() ) {
				self::assertMatchesRegularExpression( "/defined\\( '(ABSPATH|WP_UNINSTALL_PLUGIN)' \\) \\|\\| exit;/", $code, $path );
			} else {
				// Exempt from the guard, so it must be the standard empty file (SR-48).
				self::assertSame( self::EMPTY_INDEX, $code, $path );
			}
		}

		// Code review CR-22: CLAUDE.md asks for an empty index.php in every plugin folder.
		foreach ( $folders as $folder ) {
			self::assertFileExists( $folder . '/index.php', 'Missing index.php in ' . $folder );
		}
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
	 * Uninstalling deletes the plugin's settings and its record of an
	 * unfinished file action (SR-04), and nothing else.
	 */
	#[Test]
	#[RunInSeparateProcess]
	public function uninstall_deletes_only_the_plugin_options(): void {
		define( 'WP_UNINSTALL_PLUGIN', 'sprocketry-routes/sprocketry-routes.php' );
		$deleted = array();

		Functions\when( 'delete_option' )->alias(
			static function ( string $name ) use ( &$deleted ): bool {
				$deleted[] = $name;
				return true;
			}
		);

		require self::UNINSTALL_FILE;

		self::assertSame( array( 'sprocketry_routes_settings', 'sprocketry_routes_unfinished_action', 'sprocketry_routes_files_lock', 'sprocketry_routes_gpx_viewer_imported' ), $deleted );
	}
}
